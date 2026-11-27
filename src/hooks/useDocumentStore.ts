import { useCallback, useEffect, useMemo, useState } from "react";
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  query,
  serverTimestamp,
  updateDoc,
  where,
  type Unsubscribe,
} from "firebase/firestore";
import { getDownloadURL, ref as storageRef, uploadBytes } from "firebase/storage";
import { auth, db, storage } from "@/lib/firebase";
import { useAuth } from "@/auth/AuthContext";
import { useUserProfile } from "@/hooks/useUserProfile";
import { useActiveHousehold } from "@/hooks/useActiveHousehold";
import type { HouseholdDocCategory, HouseholdDocument, HouseholdNote } from "@/types/app";
import type { Camera } from "@/hooks/useCameras";
import {
  extractTimeMs,
  normalizeSharePayload,
  type DocumentComment,
  type ShareConfig,
  type SharedCameraItem,
  type SharedDocumentItem,
  type SharedNoteItem,
  type ShareMode,
} from "@/lib/documentSharing";

export type DocumentStoreRecord = SharedDocumentItem & { storeKey: string };
export type NoteStoreRecord = SharedNoteItem & { storeKey: string };
export type CameraStoreRecord = SharedCameraItem & { storeKey: string };

function stripUndefined<T extends Record<string, unknown>>(obj: T): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) out[k] = v;
  }
  return out;
}

function makeStoreKey(source: "store" | "legacy-household", id: string, legacyHouseholdId?: string): string {
  return source === "store" ? `store:${id}` : `legacy:${legacyHouseholdId ?? ""}:${id}`;
}

function parseShareMode(raw: unknown, fallback: ShareMode): ShareMode {
  if (raw === "private" || raw === "household" || raw === "selected") return raw;
  return fallback;
}

function useCurrentActor() {
  const { user, dataUid } = useAuth();
  const { profile } = useUserProfile();
  const uid = auth.currentUser?.uid || dataUid || user?.uid || null;
  const queryUid = dataUid || user?.uid || null;
  const displayName =
    profile?.displayName ||
    [profile?.firstName, profile?.surname].filter(Boolean).join(" ").trim() ||
    user?.displayName ||
    user?.email?.split("@")[0] ||
    "Me";
  return { uid, queryUid, displayName };
}

export async function uploadStoreFile(
  file: File,
): Promise<{ url: string; name: string; type: string; size: number }> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error("You must be signed in to upload files");
  const ext = (file.name.split(".").pop() || "bin").replace(/[^a-zA-Z0-9]/g, "") || "bin";
  const path = `documents/${uid}/store/${Date.now()}_${Math.random().toString(36).slice(2, 8)}.${ext}`;
  const ref = storageRef(storage, path);
  await uploadBytes(ref, file);
  const url = await getDownloadURL(ref);
  return { url, name: file.name, type: file.type, size: file.size };
}

// ─── Documents Store ──────────────────────────────────────────────────────────

export interface DocumentInput {
  name: string;
  category: HouseholdDocCategory;
  notes?: string;
  fileUrl?: string;
  fileName?: string;
  fileType?: string;
  fileSize?: number;
  fileUrls?: string[];
  fileNames?: string[];
  fileTypes?: string[];
  share: ShareConfig;
}

export function useUserDocumentStore() {
  const { uid, queryUid, displayName } = useCurrentActor();
  const { availableHouseholds } = useActiveHousehold();
  const householdIdsKey = useMemo(
    () => availableHouseholds.map((h) => h.id).sort().join("|"),
    [availableHouseholds],
  );
  const householdIds = useMemo(
    () => (householdIdsKey ? householdIdsKey.split("|") : []),
    [householdIdsKey],
  );

  const [documents, setDocuments] = useState<DocumentStoreRecord[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!queryUid) {
      setDocuments([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    const buckets = new Map<string, Map<string, DocumentStoreRecord>>();
    const settled = new Set<string>();
    const unsubs: Unsubscribe[] = [];

    const expectedKeys = [
      "own",
      "selected",
      ...householdIds.map((hid) => `hh:${hid}`),
      ...householdIds.map((hid) => `legacy:${hid}`),
    ];

    const emit = () => {
      const merged = new Map<string, DocumentStoreRecord>();
      for (const bucket of buckets.values()) {
        for (const [key, item] of bucket.entries()) {
          merged.set(key, item);
        }
      }
      const list = Array.from(merged.values()).sort(
        (a, b) =>
          extractTimeMs(b.updatedAt ?? b.createdAt) - extractTimeMs(a.updatedAt ?? a.createdAt),
      );
      setDocuments(list);
      if (settled.size >= expectedKeys.length) {
        setLoading(false);
      }
    };

    const subscribeStoreQuery = (bucketKey: string, q: ReturnType<typeof query>) => {
      buckets.set(bucketKey, new Map());
      unsubs.push(
        onSnapshot(
          q,
          (snap) => {
            const next = new Map<string, DocumentStoreRecord>();
            for (const d of snap.docs) {
              const raw = d.data() as Partial<SharedDocumentItem>;
              const storeKey = makeStoreKey("store", d.id);
              next.set(storeKey, {
                id: d.id,
                storeKey,
                source: "store",
                name: raw.name ?? "Untitled document",
                category: (raw.category as HouseholdDocCategory) ?? "other",
                notes: raw.notes,
                fileUrl: raw.fileUrl,
                fileName: raw.fileName,
                fileType: raw.fileType,
                fileSize: raw.fileSize,
                fileUrls: raw.fileUrls,
                fileNames: raw.fileNames,
                fileTypes: raw.fileTypes,
                ownerId: raw.ownerId ?? "",
                ownerName: raw.ownerName,
                shareMode: parseShareMode(raw.shareMode, "private"),
                sharedHouseholdId: raw.sharedHouseholdId ?? null,
                sharedWithUids: Array.isArray(raw.sharedWithUids) ? raw.sharedWithUids : [],
                acknowledgedBy: raw.acknowledgedBy ?? {},
                comments: Array.isArray(raw.comments) ? raw.comments : [],
                createdAt: raw.createdAt,
                updatedAt: raw.updatedAt,
              });
            }
            buckets.set(bucketKey, next);
            settled.add(bucketKey);
            emit();
          },
          () => {
            buckets.set(bucketKey, new Map());
            settled.add(bucketKey);
            emit();
          },
        ),
      );
    };

    const col = collection(db, "userDocuments");
    subscribeStoreQuery("own", query(col, where("ownerId", "==", queryUid)));
    subscribeStoreQuery("selected", query(col, where("sharedWithUids", "array-contains", queryUid)));
    for (const hid of householdIds) {
      subscribeStoreQuery(`hh:${hid}`, query(col, where("sharedHouseholdId", "==", hid)));
      const legacyKey = `legacy:${hid}`;
      buckets.set(legacyKey, new Map());
      unsubs.push(
        onSnapshot(
          collection(db, "household", hid, "documents"),
          (snap) => {
            const next = new Map<string, DocumentStoreRecord>();
            for (const d of snap.docs) {
              const raw = d.data() as Partial<HouseholdDocument>;
              const storeKey = makeStoreKey("legacy-household", d.id, hid);
              next.set(storeKey, {
                id: d.id,
                storeKey,
                source: "legacy-household",
                legacyHouseholdId: hid,
                name: raw.name ?? "Untitled document",
                category: (raw.category as HouseholdDocCategory) ?? "other",
                notes: raw.notes,
                fileUrl: raw.fileUrl,
                fileName: raw.fileName,
                fileType: raw.fileType,
                fileSize: raw.fileSize,
                fileUrls: raw.fileUrls,
                fileNames: raw.fileNames,
                fileTypes: raw.fileTypes,
                ownerId: raw.ownerId ?? "",
                ownerName: raw.ownerName,
                shareMode: "household",
                sharedHouseholdId: hid,
                sharedWithUids: [],
                acknowledgedBy: raw.acknowledgedBy ?? {},
                comments: Array.isArray(raw.comments) ? raw.comments : [],
                createdAt: raw.createdAt,
                updatedAt: raw.updatedAt,
              });
            }
            buckets.set(legacyKey, next);
            settled.add(legacyKey);
            emit();
          },
          () => {
            buckets.set(legacyKey, new Map());
            settled.add(legacyKey);
            emit();
          },
        ),
      );
    }

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [queryUid, householdIds]);

  const addDocument = useCallback(
    async (input: DocumentInput) => {
      if (!uid) throw new Error("You must be signed in to add a document");
      const share = normalizeSharePayload(
        input.share.shareMode,
        input.share.sharedHouseholdId,
        input.share.sharedWithUids,
        uid,
      );
      const { share: _ignored, ...rest } = input;
      await addDoc(
        collection(db, "userDocuments"),
        stripUndefined({
          ...rest,
          ownerId: uid,
          ownerName: displayName,
          ...share,
          acknowledgedBy: {},
          comments: [],
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }),
      );
    },
    [uid, displayName],
  );

  const updateDocument = useCallback(
    async (existing: DocumentStoreRecord, input: Partial<DocumentInput>) => {
      if (!uid) throw new Error("You must be signed in to edit a document");
      const share = input.share
        ? normalizeSharePayload(
            input.share.shareMode,
            input.share.sharedHouseholdId,
            input.share.sharedWithUids,
            existing.ownerId || uid,
          )
        : normalizeSharePayload(
            existing.shareMode,
            existing.sharedHouseholdId,
            existing.sharedWithUids,
            existing.ownerId || uid,
          );
      const { share: _ignored, ...rest } = input;

      if (existing.source === "legacy-household" && existing.legacyHouseholdId) {
        const staysInSameLegacyHousehold =
          share.shareMode === "household" && share.sharedHouseholdId === existing.legacyHouseholdId;
        if (staysInSameLegacyHousehold) {
          await updateDoc(
            doc(db, "household", existing.legacyHouseholdId, "documents", existing.id),
            stripUndefined({
              ...rest,
              updatedAt: serverTimestamp(),
            }),
          );
          return;
        }
        // Migrate legacy household document into top-level userDocuments with new sharing rules
        await addDoc(
          collection(db, "userDocuments"),
          stripUndefined({
            name: rest.name ?? existing.name,
            category: rest.category ?? existing.category,
            notes: rest.notes !== undefined ? rest.notes : existing.notes,
            fileUrl: rest.fileUrl ?? existing.fileUrl,
            fileName: rest.fileName ?? existing.fileName,
            fileType: rest.fileType ?? existing.fileType,
            fileSize: rest.fileSize ?? existing.fileSize,
            fileUrls: rest.fileUrls ?? existing.fileUrls,
            fileNames: rest.fileNames ?? existing.fileNames,
            fileTypes: rest.fileTypes ?? existing.fileTypes,
            ownerId: uid,
            ownerName: displayName,
            ...share,
            acknowledgedBy: existing.acknowledgedBy ?? {},
            comments: existing.comments ?? [],
            createdAt: existing.createdAt ?? serverTimestamp(),
            updatedAt: serverTimestamp(),
          }),
        );
        await deleteDoc(doc(db, "household", existing.legacyHouseholdId, "documents", existing.id));
        return;
      }

      await updateDoc(
        doc(db, "userDocuments", existing.id),
        stripUndefined({
          ...rest,
          ...share,
          updatedAt: serverTimestamp(),
        }),
      );
    },
    [uid, displayName],
  );

  const deleteDocument = useCallback(async (existing: DocumentStoreRecord) => {
    if (existing.source === "legacy-household" && existing.legacyHouseholdId) {
      await deleteDoc(doc(db, "household", existing.legacyHouseholdId, "documents", existing.id));
      return;
    }
    await deleteDoc(doc(db, "userDocuments", existing.id));
  }, []);

  const toggleAcknowledge = useCallback(
    async (existing: DocumentStoreRecord, acknowledged: boolean) => {
      if (!uid) throw new Error("You must be signed in to acknowledge documents");
      const nextAck: Record<string, string> = { ...(existing.acknowledgedBy ?? {}) };
      if (acknowledged) {
        nextAck[uid] = new Date().toISOString();
      } else {
        delete nextAck[uid];
      }
      const ref =
        existing.source === "legacy-household" && existing.legacyHouseholdId
          ? doc(db, "household", existing.legacyHouseholdId, "documents", existing.id)
          : doc(db, "userDocuments", existing.id);
      await updateDoc(ref, {
        acknowledgedBy: nextAck,
        updatedAt: serverTimestamp(),
      });
    },
    [uid],
  );

  const addComment = useCallback(
    async (existing: DocumentStoreRecord, text: string, parentId?: string | null) => {
      const clean = text.trim();
      if (!clean || !uid) return;
      const comment: DocumentComment = {
        id: `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
        authorId: uid,
        authorName: displayName,
        text: clean,
        createdAt: new Date().toISOString(),
        parentId: parentId ?? null,
      };
      const nextComments = [...(existing.comments ?? []), comment];
      const ref =
        existing.source === "legacy-household" && existing.legacyHouseholdId
          ? doc(db, "household", existing.legacyHouseholdId, "documents", existing.id)
          : doc(db, "userDocuments", existing.id);
      await updateDoc(ref, {
        comments: nextComments,
        updatedAt: serverTimestamp(),
      });
    },
    [uid, displayName],
  );

  const deleteComment = useCallback(
    async (existing: DocumentStoreRecord, commentId: string) => {
      if (!uid) return;
      const nextComments = (existing.comments ?? []).filter(
        (c) => c.id !== commentId && c.parentId !== commentId,
      );
      const ref =
        existing.source === "legacy-household" && existing.legacyHouseholdId
          ? doc(db, "household", existing.legacyHouseholdId, "documents", existing.id)
          : doc(db, "userDocuments", existing.id);
      await updateDoc(ref, {
        comments: nextComments,
        updatedAt: serverTimestamp(),
      });
    },
    [uid],
  );

  return {
    documents,
    loading,
    currentUid: uid,
    addDocument,
    updateDocument,
    deleteDocument,
    toggleAcknowledge,
    addComment,
    deleteComment,
  };
}

// ─── Notes Store ──────────────────────────────────────────────────────────────

export interface NoteInput {
  title: string;
  body: string;
  noteType: string;
  pinned?: boolean;
  share: ShareConfig;
}

export function useUserNotesStore(disabled = false) {
  const { uid, queryUid, displayName } = useCurrentActor();
  const { availableHouseholds } = useActiveHousehold();
  const householdIdsKey = useMemo(
    () => availableHouseholds.map((h) => h.id).sort().join("|"),
    [availableHouseholds],
  );
  const householdIds = useMemo(
    () => (householdIdsKey ? householdIdsKey.split("|") : []),
    [householdIdsKey],
  );

  const [notes, setNotes] = useState<NoteStoreRecord[]>([]);
  const [loading, setLoading] = useState(!disabled);

  useEffect(() => {
    if (disabled || !queryUid) {
      setNotes([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    const buckets = new Map<string, Map<string, NoteStoreRecord>>();
    const settled = new Set<string>();
    const unsubs: Unsubscribe[] = [];

    const expectedKeys = [
      "own",
      "selected",
      ...householdIds.map((hid) => `hh:${hid}`),
      ...householdIds.map((hid) => `legacy:${hid}`),
    ];

    const emit = () => {
      const merged = new Map<string, NoteStoreRecord>();
      for (const bucket of buckets.values()) {
        for (const [key, item] of bucket.entries()) {
          merged.set(key, item);
        }
      }
      const list = Array.from(merged.values()).sort((a, b) => {
        if (Boolean(a.pinned) !== Boolean(b.pinned)) return a.pinned ? -1 : 1;
        return (
          extractTimeMs(b.updatedAt ?? b.createdAt) - extractTimeMs(a.updatedAt ?? a.createdAt)
        );
      });
      setNotes(list);
      if (settled.size >= expectedKeys.length) {
        setLoading(false);
      }
    };

    const subscribeStoreQuery = (bucketKey: string, q: ReturnType<typeof query>) => {
      buckets.set(bucketKey, new Map());
      unsubs.push(
        onSnapshot(
          q,
          (snap) => {
            const next = new Map<string, NoteStoreRecord>();
            for (const d of snap.docs) {
              const raw = d.data() as Partial<SharedNoteItem>;
              const storeKey = makeStoreKey("store", d.id);
              next.set(storeKey, {
                id: d.id,
                storeKey,
                source: "store",
                title: raw.title ?? "Untitled note",
                body: raw.body ?? "",
                noteType: raw.noteType ?? "",
                pinned: Boolean(raw.pinned),
                ownerId: raw.ownerId ?? "",
                ownerName: raw.ownerName,
                shareMode: parseShareMode(raw.shareMode, "private"),
                sharedHouseholdId: raw.sharedHouseholdId ?? null,
                sharedWithUids: Array.isArray(raw.sharedWithUids) ? raw.sharedWithUids : [],
                createdAt: raw.createdAt,
                updatedAt: raw.updatedAt,
                createdBy: raw.createdBy,
                updatedBy: raw.updatedBy,
              });
            }
            buckets.set(bucketKey, next);
            settled.add(bucketKey);
            emit();
          },
          () => {
            buckets.set(bucketKey, new Map());
            settled.add(bucketKey);
            emit();
          },
        ),
      );
    };

    const col = collection(db, "userDocumentNotes");
    subscribeStoreQuery("own", query(col, where("ownerId", "==", queryUid)));
    subscribeStoreQuery("selected", query(col, where("sharedWithUids", "array-contains", queryUid)));
    for (const hid of householdIds) {
      subscribeStoreQuery(`hh:${hid}`, query(col, where("sharedHouseholdId", "==", hid)));
      const legacyKey = `legacy:${hid}`;
      buckets.set(legacyKey, new Map());
      unsubs.push(
        onSnapshot(
          collection(db, "household", hid, "notes"),
          (snap) => {
            const next = new Map<string, NoteStoreRecord>();
            for (const d of snap.docs) {
              const raw = d.data() as Partial<HouseholdNote>;
              const storeKey = makeStoreKey("legacy-household", d.id, hid);
              next.set(storeKey, {
                id: d.id,
                storeKey,
                source: "legacy-household",
                legacyHouseholdId: hid,
                title: raw.title ?? "Untitled note",
                body: raw.body ?? "",
                noteType: raw.noteType ?? "",
                pinned: Boolean(raw.pinned),
                ownerId: raw.ownerId ?? "",
                ownerName: raw.ownerName,
                shareMode: "household",
                sharedHouseholdId: hid,
                sharedWithUids: [],
                createdAt: raw.createdAt,
                updatedAt: raw.updatedAt,
                createdBy: raw.createdBy,
                updatedBy: raw.updatedBy,
              });
            }
            buckets.set(legacyKey, next);
            settled.add(legacyKey);
            emit();
          },
          () => {
            buckets.set(legacyKey, new Map());
            settled.add(legacyKey);
            emit();
          },
        ),
      );
    }

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [disabled, queryUid, householdIds]);

  const addNote = useCallback(
    async (input: NoteInput) => {
      if (!uid) throw new Error("You must be signed in to add a note");
      const share = normalizeSharePayload(
        input.share.shareMode,
        input.share.sharedHouseholdId,
        input.share.sharedWithUids,
        uid,
      );
      await addDoc(
        collection(db, "userDocumentNotes"),
        stripUndefined({
          title: input.title,
          body: input.body,
          noteType: input.noteType,
          pinned: Boolean(input.pinned),
          ownerId: uid,
          ownerName: displayName,
          ...share,
          createdBy: uid,
          updatedBy: uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }),
      );
    },
    [uid, displayName],
  );

  const updateNote = useCallback(
    async (existing: NoteStoreRecord, input: NoteInput) => {
      if (!uid) throw new Error("You must be signed in to edit a note");
      const share = normalizeSharePayload(
        input.share.shareMode,
        input.share.sharedHouseholdId,
        input.share.sharedWithUids,
        existing.ownerId || uid,
      );

      if (existing.source === "legacy-household" && existing.legacyHouseholdId) {
        const staysInSameLegacyHousehold =
          share.shareMode === "household" && share.sharedHouseholdId === existing.legacyHouseholdId;
        if (staysInSameLegacyHousehold) {
          await updateDoc(
            doc(db, "household", existing.legacyHouseholdId, "notes", existing.id),
            stripUndefined({
              title: input.title,
              body: input.body,
              noteType: input.noteType,
              pinned: Boolean(input.pinned),
              updatedBy: uid,
              updatedAt: serverTimestamp(),
            }),
          );
          return;
        }
        await addDoc(
          collection(db, "userDocumentNotes"),
          stripUndefined({
            title: input.title,
            body: input.body,
            noteType: input.noteType,
            pinned: Boolean(input.pinned),
            ownerId: uid,
            ownerName: displayName,
            ...share,
            createdBy: existing.createdBy ?? uid,
            updatedBy: uid,
            createdAt: existing.createdAt ?? serverTimestamp(),
            updatedAt: serverTimestamp(),
          }),
        );
        await deleteDoc(doc(db, "household", existing.legacyHouseholdId, "notes", existing.id));
        return;
      }

      await updateDoc(
        doc(db, "userDocumentNotes", existing.id),
        stripUndefined({
          title: input.title,
          body: input.body,
          noteType: input.noteType,
          pinned: Boolean(input.pinned),
          ...share,
          updatedBy: uid,
          updatedAt: serverTimestamp(),
        }),
      );
    },
    [uid, displayName],
  );

  const deleteNote = useCallback(async (existing: NoteStoreRecord) => {
    if (existing.source === "legacy-household" && existing.legacyHouseholdId) {
      await deleteDoc(doc(db, "household", existing.legacyHouseholdId, "notes", existing.id));
      return;
    }
    await deleteDoc(doc(db, "userDocumentNotes", existing.id));
  }, []);

  return { notes, loading, currentUid: uid, addNote, updateNote, deleteNote };
}

// ─── Cameras Store ────────────────────────────────────────────────────────────

export interface CameraInput extends Omit<Camera, "id" | "createdAt"> {
  share: ShareConfig;
}

export function useSharedCameras() {
  const { uid, queryUid, displayName } = useCurrentActor();
  const { availableHouseholds } = useActiveHousehold();
  const householdIdsKey = useMemo(
    () => availableHouseholds.map((h) => h.id).sort().join("|"),
    [availableHouseholds],
  );
  const householdIds = useMemo(
    () => (householdIdsKey ? householdIdsKey.split("|") : []),
    [householdIdsKey],
  );

  const [cameras, setCameras] = useState<CameraStoreRecord[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!queryUid) {
      setCameras([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    const buckets = new Map<string, Map<string, CameraStoreRecord>>();
    const settled = new Set<string>();
    const unsubs: Unsubscribe[] = [];

    const expectedKeys = [
      "own",
      "selected",
      ...householdIds.map((hid) => `hh:${hid}`),
      ...householdIds.map((hid) => `legacy:${hid}`),
    ];

    const emit = () => {
      const merged = new Map<string, CameraStoreRecord>();
      for (const bucket of buckets.values()) {
        for (const [key, item] of bucket.entries()) {
          merged.set(key, item);
        }
      }
      const list = Array.from(merged.values()).sort((a, b) =>
        (a.name ?? "").localeCompare(b.name ?? ""),
      );
      setCameras(list);
      if (settled.size >= expectedKeys.length) {
        setLoading(false);
      }
    };

    const subscribeStoreQuery = (bucketKey: string, q: ReturnType<typeof query>) => {
      buckets.set(bucketKey, new Map());
      unsubs.push(
        onSnapshot(
          q,
          (snap) => {
            const next = new Map<string, CameraStoreRecord>();
            for (const d of snap.docs) {
              const raw = d.data() as Partial<SharedCameraItem>;
              const storeKey = makeStoreKey("store", d.id);
              next.set(storeKey, {
                id: d.id,
                storeKey,
                source: "store",
                name: raw.name ?? "Camera",
                location: raw.location,
                streamUrl: raw.streamUrl ?? "",
                streamType: raw.streamType ?? "mjpeg",
                snapshotRefreshSecs: raw.snapshotRefreshSecs,
                username: raw.username,
                password: raw.password,
                notes: raw.notes,
                ownerId: raw.ownerId ?? "",
                ownerName: raw.ownerName,
                shareMode: parseShareMode(raw.shareMode, "private"),
                sharedHouseholdId: raw.sharedHouseholdId ?? null,
                sharedWithUids: Array.isArray(raw.sharedWithUids) ? raw.sharedWithUids : [],
                createdAt: raw.createdAt,
              });
            }
            buckets.set(bucketKey, next);
            settled.add(bucketKey);
            emit();
          },
          () => {
            buckets.set(bucketKey, new Map());
            settled.add(bucketKey);
            emit();
          },
        ),
      );
    };

    const col = collection(db, "userCameras");
    subscribeStoreQuery("own", query(col, where("ownerId", "==", queryUid)));
    subscribeStoreQuery("selected", query(col, where("sharedWithUids", "array-contains", queryUid)));
    for (const hid of householdIds) {
      subscribeStoreQuery(`hh:${hid}`, query(col, where("sharedHouseholdId", "==", hid)));
      const legacyKey = `legacy:${hid}`;
      buckets.set(legacyKey, new Map());
      unsubs.push(
        onSnapshot(
          collection(db, "cameras", hid, "list"),
          (snap) => {
            const next = new Map<string, CameraStoreRecord>();
            for (const d of snap.docs) {
              const raw = d.data() as Partial<Camera>;
              const storeKey = makeStoreKey("legacy-household", d.id, hid);
              next.set(storeKey, {
                id: d.id,
                storeKey,
                source: "legacy-household",
                legacyHouseholdId: hid,
                name: raw.name ?? "Camera",
                location: raw.location,
                streamUrl: raw.streamUrl ?? "",
                streamType: raw.streamType ?? "mjpeg",
                snapshotRefreshSecs: raw.snapshotRefreshSecs,
                username: raw.username,
                password: raw.password,
                notes: raw.notes,
                ownerId: "",
                shareMode: "household",
                sharedHouseholdId: hid,
                sharedWithUids: [],
                createdAt: raw.createdAt,
              });
            }
            buckets.set(legacyKey, next);
            settled.add(legacyKey);
            emit();
          },
          () => {
            buckets.set(legacyKey, new Map());
            settled.add(legacyKey);
            emit();
          },
        ),
      );
    }

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [queryUid, householdIds]);

  const addCamera = useCallback(
    async (input: CameraInput) => {
      if (!uid) throw new Error("You must be signed in to add a camera");
      const share = normalizeSharePayload(
        input.share.shareMode,
        input.share.sharedHouseholdId,
        input.share.sharedWithUids,
        uid,
      );
      const { share: _ignored, ...rest } = input;
      await addDoc(
        collection(db, "userCameras"),
        stripUndefined({
          ...rest,
          ownerId: uid,
          ownerName: displayName,
          ...share,
          createdAt: new Date().toISOString(),
          updatedAt: serverTimestamp(),
        }),
      );
    },
    [uid, displayName],
  );

  const updateCamera = useCallback(
    async (existing: CameraStoreRecord, input: CameraInput) => {
      if (!uid) throw new Error("You must be signed in to update a camera");
      const share = normalizeSharePayload(
        input.share.shareMode,
        input.share.sharedHouseholdId,
        input.share.sharedWithUids,
        existing.ownerId || uid,
      );
      const { share: _ignored, ...rest } = input;

      if (existing.source === "legacy-household" && existing.legacyHouseholdId) {
        const staysInSameLegacyHousehold =
          share.shareMode === "household" && share.sharedHouseholdId === existing.legacyHouseholdId;
        if (staysInSameLegacyHousehold) {
          await updateDoc(
            doc(db, "cameras", existing.legacyHouseholdId, "list", existing.id),
            stripUndefined({ ...rest }),
          );
          return;
        }
        await addDoc(
          collection(db, "userCameras"),
          stripUndefined({
            ...rest,
            ownerId: uid,
            ownerName: displayName,
            ...share,
            createdAt: existing.createdAt ?? new Date().toISOString(),
            updatedAt: serverTimestamp(),
          }),
        );
        await deleteDoc(doc(db, "cameras", existing.legacyHouseholdId, "list", existing.id));
        return;
      }

      await updateDoc(
        doc(db, "userCameras", existing.id),
        stripUndefined({
          ...rest,
          ...share,
          updatedAt: serverTimestamp(),
        }),
      );
    },
    [uid, displayName],
  );

  const deleteCamera = useCallback(async (existing: CameraStoreRecord) => {
    if (existing.source === "legacy-household" && existing.legacyHouseholdId) {
      await deleteDoc(doc(db, "cameras", existing.legacyHouseholdId, "list", existing.id));
      return;
    }
    await deleteDoc(doc(db, "userCameras", existing.id));
  }, []);

  return { cameras, loading, currentUid: uid, addCamera, updateCamera, deleteCamera };
}
