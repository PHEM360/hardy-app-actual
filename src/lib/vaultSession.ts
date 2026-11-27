/**
 * 24-hour Secure Files vault session manager.
 *
 * Keeps the user's non-extractable RSA-OAEP CryptoKey in memory and mirrors the
 * non-extractable CryptoKey handle in IndexedDB so biometric unlock stays valid
 * for 24 hours across navigation and reloads without ever writing raw key bytes
 * to localStorage or sessionStorage.
 */

export const VAULT_SESSION_TTL_MS = 24 * 60 * 60 * 1000;

export type VaultAuthMethod = "biometric" | "pin";

export interface VaultSessionRecord {
  uid: string;
  privateKey: CryptoKey;
  unlockedAt: number;
  expiresAt: number;
  authMethod: VaultAuthMethod;
}

export interface DeviceBiometricKeyRecord {
  uid: string;
  credentialId: string;
  privateKey: CryptoKey;
  createdAt: number;
}

const DB_NAME = "hardyhub-secure-vault-v1";
const DB_VERSION = 1;
const SESSION_STORE = "sessions";
const DEVICE_BIO_STORE = "deviceBiometricKeys";

const memorySessions = new Map<string, VaultSessionRecord>();

export function isVaultSessionValid(
  session: Pick<VaultSessionRecord, "unlockedAt" | "expiresAt"> | null | undefined,
  now = Date.now(),
): boolean {
  if (!session) return false;
  if (!Number.isFinite(session.unlockedAt) || !Number.isFinite(session.expiresAt)) return false;
  if (session.expiresAt <= now) return false;
  if (session.expiresAt - session.unlockedAt > VAULT_SESSION_TTL_MS + 1000) return false;
  return true;
}

export function formatRemainingVaultTime(expiresAt: number, now = Date.now()): string {
  const remainingMs = Math.max(0, expiresAt - now);
  const totalMinutes = Math.ceil(remainingMs / 60_000);
  if (totalMinutes <= 1) return "less than a minute";
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours === 0) return `${minutes}m`;
  if (minutes === 0) return `${hours}h`;
  return `${hours}h ${minutes}m`;
}

function hasIndexedDb(): boolean {
  return typeof indexedDB !== "undefined";
}

function openVaultDb(): Promise<IDBDatabase | null> {
  if (!hasIndexedDb()) return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const request = indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(SESSION_STORE)) {
          db.createObjectStore(SESSION_STORE, { keyPath: "uid" });
        }
        if (!db.objectStoreNames.contains(DEVICE_BIO_STORE)) {
          db.createObjectStore(DEVICE_BIO_STORE, { keyPath: "uid" });
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function idbGet<T>(storeName: string, key: string): Promise<T | null> {
  const db = await openVaultDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(storeName, "readonly");
      const req = tx.objectStore(storeName).get(key);
      req.onsuccess = () => resolve((req.result as T | undefined) ?? null);
      req.onerror = () => resolve(null);
      tx.oncomplete = () => db.close();
      tx.onerror = () => db.close();
    } catch {
      db.close();
      resolve(null);
    }
  });
}

async function idbPut<T>(storeName: string, value: T): Promise<void> {
  const db = await openVaultDb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(storeName, "readwrite");
      tx.objectStore(storeName).put(value);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    } catch {
      db.close();
      resolve();
    }
  });
}

async function idbDelete(storeName: string, key?: string): Promise<void> {
  const db = await openVaultDb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(storeName, "readwrite");
      const store = tx.objectStore(storeName);
      if (key) store.delete(key);
      else store.clear();
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    } catch {
      db.close();
      resolve();
    }
  });
}

export async function getVaultSession(uid: string): Promise<VaultSessionRecord | null> {
  const now = Date.now();
  const cached = memorySessions.get(uid);
  if (cached) {
    if (isVaultSessionValid(cached, now)) return cached;
    memorySessions.delete(uid);
    void idbDelete(SESSION_STORE, uid);
    return null;
  }

  const stored = await idbGet<VaultSessionRecord>(SESSION_STORE, uid);
  if (!stored || !stored.privateKey || !isVaultSessionValid(stored, now)) {
    if (stored) void idbDelete(SESSION_STORE, uid);
    return null;
  }

  // Enforce non-extractable key invariant before trusting cached session
  if (stored.privateKey.extractable) {
    void idbDelete(SESSION_STORE, uid);
    return null;
  }

  memorySessions.set(uid, stored);
  return stored;
}

export async function setVaultSession(
  uid: string,
  privateKey: CryptoKey,
  authMethod: VaultAuthMethod,
): Promise<VaultSessionRecord> {
  if (privateKey.extractable) {
    throw new Error("Vault session key must be non-extractable");
  }
  const unlockedAt = Date.now();
  const record: VaultSessionRecord = {
    uid,
    privateKey,
    unlockedAt,
    expiresAt: unlockedAt + VAULT_SESSION_TTL_MS,
    authMethod,
  };
  memorySessions.set(uid, record);
  await idbPut(SESSION_STORE, record);
  return record;
}

export async function clearVaultSession(uid?: string): Promise<void> {
  if (uid) {
    memorySessions.delete(uid);
    await idbDelete(SESSION_STORE, uid);
  } else {
    memorySessions.clear();
    await idbDelete(SESSION_STORE);
  }
}

export async function saveDeviceBiometricKey(
  uid: string,
  credentialId: string,
  privateKey: CryptoKey,
): Promise<void> {
  if (privateKey.extractable) {
    throw new Error("Device biometric key must be non-extractable");
  }
  await idbPut<DeviceBiometricKeyRecord>(DEVICE_BIO_STORE, {
    uid,
    credentialId,
    privateKey,
    createdAt: Date.now(),
  });
}

export async function getDeviceBiometricKey(
  uid: string,
  credentialId: string,
): Promise<CryptoKey | null> {
  const record = await idbGet<DeviceBiometricKeyRecord>(DEVICE_BIO_STORE, uid);
  if (!record || record.credentialId !== credentialId || !record.privateKey) return null;
  if (record.privateKey.extractable) {
    await idbDelete(DEVICE_BIO_STORE, uid);
    return null;
  }
  return record.privateKey;
}

export async function clearDeviceBiometricKey(uid?: string): Promise<void> {
  await idbDelete(DEVICE_BIO_STORE, uid);
}
