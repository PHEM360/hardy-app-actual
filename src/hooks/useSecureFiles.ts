import { useCallback, useEffect, useMemo, useState } from "react";
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type DocumentData,
  type QueryDocumentSnapshot,
} from "firebase/firestore";
import {
  deleteObject,
  getBytes,
  ref,
  uploadBytes,
} from "firebase/storage";
import { db, storage } from "@/lib/firebase";
import {
  decryptSecureFileBytes,
  decryptSecureFileMeta,
  encryptSecureFile,
  encryptSecureFileMetaWithItemKey,
  wrapCredentialKey,
  type PlainSecureFileMeta,
  type VaultCipher,
  type VaultPublicKey,
} from "@/lib/passwordVaultCrypto";
import type { ShareConfig, ShareMode } from "@/lib/documentSharing";
import type { Household } from "@/hooks/useHouseholds";

export const MAX_SECURE_FILE_BYTES = 25 * 1024 * 1024; // 25 MB

export interface EncryptedSecureFileDoc {
  id: string;
  ownerId: string;
  encrypted: boolean;
  metaCipher?: VaultCipher;
  fileIv?: string;
  storagePath?: string;
  wrappedKeys?: Record<string, string>;
  shareMode: ShareMode;
  sharedHouseholdId: string | null;
  sharedWithUids: string[];
  createdAtMs: number;
  updatedAtMs: number;
}

export interface VaultSecureFile extends PlainSecureFileMeta {
  id: string;
  ownerId: string;
  fileIv: string;
  storagePath: string;
  itemKey: Uint8Array;
  wrappedKeys: Record<string, string>;
  shareMode: ShareMode;
  sharedHouseholdId: string | null;
  sharedWithUids: string[];
  createdAtMs: number;
  updatedAtMs: number;
}

function tsToMs(val: unknown): number {
  if (!val) return 0;
  if (typeof val === "number") return val;
  if (typeof (val as { toMillis?: () => number }).toMillis === "function") {
    return (val as { toMillis: () => number }).toMillis();
  }
  return 0;
}

function toEncryptedFileDoc(snap: QueryDocumentSnapshot<DocumentData>): EncryptedSecureFileDoc {
  const data = snap.data();
  const mode: ShareMode =
    data.shareMode === "household" || data.shareMode === "selected" ? data.shareMode : "private";
  return {
    id: snap.id,
    ownerId: String(data.ownerId || ""),
    encrypted: data.encrypted === true,
    metaCipher: data.metaCipher,
    fileIv: typeof data.fileIv === "string" ? data.fileIv : undefined,
    storagePath: typeof data.storagePath === "string" ? data.storagePath : undefined,
    wrappedKeys: data.wrappedKeys || {},
    shareMode: mode,
    sharedHouseholdId: typeof data.sharedHouseholdId === "string" ? data.sharedHouseholdId : null,
    sharedWithUids: Array.isArray(data.sharedWithUids) ? data.sharedWithUids : [],
    createdAtMs: tsToMs(data.createdAt),
    updatedAtMs: tsToMs(data.updatedAt),
  };
}

/**
 * Resolve all target recipient UIDs for a ShareConfig (excluding ownerId).
 */
export function resolveShareRecipientUids(
  share: ShareConfig,
  ownerId: string,
  households: Pick<Household, "id" | "memberIds">[],
): string[] {
  if (share.shareMode === "household" && share.sharedHouseholdId) {
    const hh = households.find((h) => h.id === share.sharedHouseholdId);
    if (!hh) return [];
    return Array.from(new Set(hh.memberIds.filter((uid) => uid && uid !== ownerId)));
  }
  if (share.shareMode === "selected") {
    return Array.from(new Set(share.sharedWithUids.filter((uid) => uid && uid !== ownerId)));
  }
  return [];
}

/**
 * Fetch RSA-OAEP public keys for the owner + desired recipients.
 * Returns ready public keys and a list of recipient UIDs who haven't
 * initialized their Secure Files vault yet.
 */
export async function fetchVaultPublicKeys(
  ownerId: string,
  recipientUids: string[],
): Promise<{
  publicKeys: Record<string, JsonWebKey>;
  missingVaultUids: string[];
}> {
  const uniqueUids = Array.from(new Set([ownerId, ...recipientUids].filter(Boolean)));
  const results = await Promise.all(
    uniqueUids.map(async (uid) => {
      const snap = await getDoc(doc(db, "vaultPublicKeys", uid));
      if (!snap.exists()) return { uid, key: null as JsonWebKey | null };
      return { uid, key: (snap.data() as VaultPublicKey).publicKey ?? null };
    }),
  );

  const publicKeys: Record<string, JsonWebKey> = {};
  const missingVaultUids: string[] = [];
  for (const entry of results) {
    if (entry.key) {
      publicKeys[entry.uid] = entry.key;
    } else if (entry.uid !== ownerId) {
      missingVaultUids.push(entry.uid);
    }
  }

  if (!publicKeys[ownerId]) {
    throw new Error("Your Secure Files encryption key is missing. Lock and unlock your vault to restore it.");
  }

  return { publicKeys, missingVaultUids };
}

export function useSecureFiles(
  dataUid: string | null | undefined,
  privateKey: CryptoKey | null,
  households: Household[],
) {
  const [ownDocs, setOwnDocs] = useState<EncryptedSecureFileDoc[]>([]);
  const [selectedDocs, setSelectedDocs] = useState<EncryptedSecureFileDoc[]>([]);
  const [hhDocsMap, setHhDocsMap] = useState<Record<string, EncryptedSecureFileDoc[]>>({});
  const [files, setFiles] = useState<VaultSecureFile[]>([]);
  const [loading, setLoading] = useState(false);

  const householdIdsKey = useMemo(
    () => households.map((h) => h.id).sort().join(","),
    [households],
  );

  useEffect(() => {
    if (!dataUid || !privateKey) {
      setOwnDocs([]);
      setSelectedDocs([]);
      setHhDocsMap({});
      setFiles([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    const unsubs: (() => void)[] = [];

    unsubs.push(
      onSnapshot(
        query(collection(db, "secureFiles"), where("ownerId", "==", dataUid)),
        (snap) => {
          setOwnDocs(snap.docs.map(toEncryptedFileDoc));
          setLoading(false);
        },
        () => {
          setOwnDocs([]);
          setLoading(false);
        },
      ),
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, "secureFiles"), where("sharedWithUids", "array-contains", dataUid)),
        (snap) => {
          setSelectedDocs(snap.docs.map(toEncryptedFileDoc).filter((d) => d.ownerId !== dataUid));
        },
        () => setSelectedDocs([]),
      ),
    );

    const hhIds = householdIdsKey ? householdIdsKey.split(",") : [];
    for (const hid of hhIds) {
      unsubs.push(
        onSnapshot(
          query(collection(db, "secureFiles"), where("sharedHouseholdId", "==", hid)),
          (snap) => {
            setHhDocsMap((prev) => ({
              ...prev,
              [hid]: snap.docs.map(toEncryptedFileDoc).filter((d) => d.ownerId !== dataUid),
            }));
          },
          () => {
            setHhDocsMap((prev) => ({ ...prev, [hid]: [] }));
          },
        ),
      );
    }

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [dataUid, privateKey, householdIdsKey]);

  const rawDocs = useMemo(() => {
    const map = new Map<string, EncryptedSecureFileDoc>();
    for (const d of ownDocs) map.set(d.id, d);
    for (const d of selectedDocs) if (!map.has(d.id)) map.set(d.id, d);
    for (const list of Object.values(hhDocsMap)) {
      for (const d of list) if (!map.has(d.id)) map.set(d.id, d);
    }
    return Array.from(map.values());
  }, [ownDocs, selectedDocs, hhDocsMap]);

  useEffect(() => {
    if (!privateKey || !dataUid) {
      setFiles([]);
      return;
    }
    let cancelled = false;
    void (async () => {
      const decrypted = await Promise.all(
        rawDocs.map(async (item) => {
          if (!item.encrypted || !item.metaCipher || !item.fileIv || !item.storagePath) return null;
          const wrapped = item.wrappedKeys?.[dataUid];
          if (!wrapped) return null;
          try {
            const { meta, itemKey } = await decryptSecureFileMeta(item.metaCipher, wrapped, privateKey);
            return {
              ...meta,
              id: item.id,
              ownerId: item.ownerId,
              fileIv: item.fileIv,
              storagePath: item.storagePath,
              itemKey,
              wrappedKeys: item.wrappedKeys || {},
              shareMode: item.shareMode,
              sharedHouseholdId: item.sharedHouseholdId,
              sharedWithUids: item.sharedWithUids,
              createdAtMs: item.createdAtMs,
              updatedAtMs: item.updatedAtMs,
            } satisfies VaultSecureFile;
          } catch {
            return null;
          }
        }),
      );
      if (!cancelled) {
        const list = (decrypted.filter(Boolean) as VaultSecureFile[]).sort(
          (a, b) => (b.updatedAtMs || b.createdAtMs) - (a.updatedAtMs || a.createdAtMs),
        );
        setFiles(list);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [dataUid, privateKey, rawDocs]);

  // Background sync: when owner unlocks their vault, wrap keys for any household
  // or selected member who has set up their Secure Files vault since sharing.
  useEffect(() => {
    if (!dataUid || !privateKey || files.length === 0) return;
    let cancelled = false;
    void (async () => {
      for (const file of files) {
        if (cancelled || file.ownerId !== dataUid) continue;
        const share: ShareConfig = {
          shareMode: file.shareMode,
          sharedHouseholdId: file.sharedHouseholdId,
          sharedWithUids: file.sharedWithUids,
        };
        const expectedRecipients = resolveShareRecipientUids(share, dataUid, households);
        const missingKeys = expectedRecipients.filter((uid) => !file.wrappedKeys[uid]);
        if (missingKeys.length === 0) continue;

        const nextWrapped = { ...file.wrappedKeys };
        let addedAny = false;
        for (const uid of missingKeys) {
          if (cancelled) return;
          const snap = await getDoc(doc(db, "vaultPublicKeys", uid));
          if (!snap.exists()) continue;
          const pubKey = (snap.data() as VaultPublicKey).publicKey;
          if (!pubKey) continue;
          nextWrapped[uid] = await wrapCredentialKey(file.itemKey, pubKey);
          addedAny = true;
        }
        if (addedAny && !cancelled) {
          await updateDoc(doc(db, "secureFiles", file.id), {
            wrappedKeys: nextWrapped,
            updatedAt: serverTimestamp(),
          });
        }
      }
    })().catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [dataUid, privateKey, files, households]);

  const uploadSecureFile = useCallback(
    async ({
      file,
      name,
      category,
      notes,
      share,
    }: {
      file: File;
      name: string;
      category?: string;
      notes?: string;
      share: ShareConfig;
    }): Promise<{ missingVaultUids: string[] }> => {
      if (!dataUid) throw new Error("Sign in to upload secure files");
      if (file.size > MAX_SECURE_FILE_BYTES) {
        throw new Error("File is too large. Maximum encrypted file size is 25 MB.");
      }

      const recipientUids = resolveShareRecipientUids(share, dataUid, households);
      const { publicKeys, missingVaultUids } = await fetchVaultPublicKeys(dataUid, recipientUids);

      const rawBytes = new Uint8Array(await file.arrayBuffer());
      const meta: PlainSecureFileMeta = {
        name: name.trim() || file.name,
        fileName: file.name,
        mimeType: file.type || "application/octet-stream",
        size: file.size,
        category: category || "Other",
        notes: notes?.trim() || "",
      };

      const bundle = await encryptSecureFile(rawBytes, meta, publicKeys);
      const docRef = doc(collection(db, "secureFiles"));
      const storagePath = `secureVault/${dataUid}/${docRef.id}`;

      await uploadBytes(ref(storage, storagePath), bundle.encryptedBytes, {
        contentType: "application/octet-stream",
        customMetadata: { encrypted: "aes-256-gcm" },
      });

      const sharedWithUids = share.shareMode === "selected" ? recipientUids : [];
      const sharedHouseholdId = share.shareMode === "household" ? share.sharedHouseholdId : null;

      try {
        await setDoc(docRef, {
          ownerId: dataUid,
          encrypted: true,
          metaCipher: bundle.metaCipher,
          fileIv: bundle.fileIv,
          storagePath,
          wrappedKeys: bundle.wrappedKeys,
          shareMode: share.shareMode,
          sharedHouseholdId,
          sharedWithUids,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        // Avoid orphaned ciphertext blobs if Firestore write fails
        await deleteObject(ref(storage, storagePath)).catch(() => {});
        throw err;
      }

      return { missingVaultUids };
    },
    [dataUid, households],
  );

  const decryptFileBlob = useCallback(async (item: VaultSecureFile): Promise<Blob> => {
    const encryptedBuffer = await getBytes(ref(storage, item.storagePath));
    const plainBytes = await decryptSecureFileBytes(encryptedBuffer, item.fileIv, item.itemKey);
    return new Blob([plainBytes], { type: item.mimeType || "application/octet-stream" });
  }, []);

  const updateSecureFile = useCallback(
    async (
      item: VaultSecureFile,
      {
        name,
        category,
        notes,
        share,
      }: {
        name: string;
        category?: string;
        notes?: string;
        share: ShareConfig;
      },
    ): Promise<{ missingVaultUids: string[]; rekeyed: boolean }> => {
      if (!dataUid || item.ownerId !== dataUid) {
        throw new Error("Only the owner can update or share this file");
      }

      const recipientUids = resolveShareRecipientUids(share, dataUid, households);
      const { publicKeys, missingVaultUids } = await fetchVaultPublicKeys(dataUid, recipientUids);
      const allowedSet = new Set([dataUid, ...recipientUids]);
      const previousRecipients = Object.keys(item.wrappedKeys).filter((uid) => uid !== dataUid);
      const revokedAny = previousRecipients.some((uid) => !allowedSet.has(uid));

      const nextMeta: PlainSecureFileMeta = {
        name: name.trim() || item.fileName,
        fileName: item.fileName,
        mimeType: item.mimeType,
        size: item.size,
        category: category || item.category || "Other",
        notes: notes?.trim() || "",
      };

      const sharedWithUids = share.shareMode === "selected" ? recipientUids : [];
      const sharedHouseholdId = share.shareMode === "household" ? share.sharedHouseholdId : null;

      if (revokedAny) {
        // Rotate the 256-bit file key and re-encrypt both the blob and metadata
        // so removed recipients cannot decrypt future fetches even with a cached key.
        const encryptedBuffer = await getBytes(ref(storage, item.storagePath));
        const plainBytes = await decryptSecureFileBytes(encryptedBuffer, item.fileIv, item.itemKey);
        const bundle = await encryptSecureFile(plainBytes, nextMeta, publicKeys);

        await uploadBytes(ref(storage, item.storagePath), bundle.encryptedBytes, {
          contentType: "application/octet-stream",
          customMetadata: { encrypted: "aes-256-gcm" },
        });

        await updateDoc(doc(db, "secureFiles", item.id), {
          metaCipher: bundle.metaCipher,
          fileIv: bundle.fileIv,
          wrappedKeys: bundle.wrappedKeys,
          shareMode: share.shareMode,
          sharedHouseholdId,
          sharedWithUids,
          updatedAt: serverTimestamp(),
        });
        return { missingVaultUids, rekeyed: true };
      }

      const nextMetaCipher = await encryptSecureFileMetaWithItemKey(nextMeta, item.itemKey);
      const nextWrapped: Record<string, string> = {};
      if (item.wrappedKeys[dataUid]) {
        nextWrapped[dataUid] = item.wrappedKeys[dataUid];
      } else {
        nextWrapped[dataUid] = await wrapCredentialKey(item.itemKey, publicKeys[dataUid]);
      }

      for (const uid of recipientUids) {
        if (item.wrappedKeys[uid]) {
          nextWrapped[uid] = item.wrappedKeys[uid];
        } else if (publicKeys[uid]) {
          nextWrapped[uid] = await wrapCredentialKey(item.itemKey, publicKeys[uid]);
        }
      }

      await updateDoc(doc(db, "secureFiles", item.id), {
        metaCipher: nextMetaCipher,
        wrappedKeys: nextWrapped,
        shareMode: share.shareMode,
        sharedHouseholdId,
        sharedWithUids,
        updatedAt: serverTimestamp(),
      });

      return { missingVaultUids, rekeyed: false };
    },
    [dataUid, households],
  );

  const deleteSecureFile = useCallback(
    async (item: VaultSecureFile) => {
      if (!dataUid || item.ownerId !== dataUid) {
        throw new Error("Only the owner can delete this file");
      }
      await deleteDoc(doc(db, "secureFiles", item.id));
      await deleteObject(ref(storage, item.storagePath)).catch(() => {});
    },
    [dataUid],
  );

  return {
    files,
    loading,
    uploadSecureFile,
    decryptFileBlob,
    updateSecureFile,
    deleteSecureFile,
  };
}
