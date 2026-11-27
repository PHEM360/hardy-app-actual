import {
  getDeviceBiometricKey,
  saveDeviceBiometricKey,
} from "@/lib/vaultSession";

const PIN_ITERATIONS = 600_000;
const encoder = new TextEncoder();
const decoder = new TextDecoder();

export interface VaultCipher {
  iv: string;
  data: string;
}

export interface VaultBiometricConfig {
  credentialId: string;
  prfSalt: string;
  encryptedPrivateKey?: VaultCipher;
  mode?: "prf" | "device_key";
}

export interface PasswordVaultConfig {
  version: 1;
  pinSalt: string;
  encryptedPrivateKeyPin: VaultCipher;
  biometric?: VaultBiometricConfig;
}

export interface VaultPublicKey {
  version: 1;
  publicKey: JsonWebKey;
}

export interface PlainSecureFileMeta {
  name: string;
  fileName: string;
  mimeType: string;
  size: number;
  category?: string;
  notes?: string;
}

export type CredentialFieldType =
  | "username"
  | "email"
  | "userId"
  | "password"
  | "website"
  | "phone"
  | "accountNumber"
  | "membershipNumber"
  | "pin"
  | "other";

export interface CredentialField {
  id: string;
  type: CredentialFieldType;
  label: string;
  value: string;
}

export interface PlainCredential {
  name: string;
  url?: string;
  username?: string;
  email?: string;
  password?: string;
  fields?: CredentialField[];
  notes?: string;
  category?: string;
}

export interface EncryptedCredentialFields {
  encrypted: true;
  cipher: VaultCipher;
  wrappedKeys: Record<string, string>;
}

function toB64(value: ArrayBuffer | Uint8Array) {
  const bytes = value instanceof Uint8Array ? value : new Uint8Array(value);
  let binary = "";
  bytes.forEach((byte) => { binary += String.fromCharCode(byte); });
  return btoa(binary);
}

function fromB64(value: string) {
  const binary = atob(value);
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}

function randomBytes(length: number) {
  return crypto.getRandomValues(new Uint8Array(length));
}

async function derivePinKey(pin: string, salt: Uint8Array) {
  const material = await crypto.subtle.importKey("raw", encoder.encode(pin), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", salt, iterations: PIN_ITERATIONS, hash: "SHA-256" },
    material,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}

async function keyFromSecret(secret: Uint8Array) {
  const digest = await crypto.subtle.digest("SHA-256", secret);
  return crypto.subtle.importKey("raw", digest, { name: "AES-GCM" }, false, ["encrypt", "decrypt"]);
}

async function encryptWithKey(key: CryptoKey, plaintext: string): Promise<VaultCipher> {
  const iv = randomBytes(12);
  const cipher = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, encoder.encode(plaintext));
  return { iv: toB64(iv), data: toB64(cipher) };
}

async function decryptWithKey(key: CryptoKey, cipher: VaultCipher) {
  const plaintext = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: fromB64(cipher.iv) },
    key,
    fromB64(cipher.data),
  );
  return decoder.decode(plaintext);
}

async function importPublicKey(jwk: JsonWebKey) {
  return crypto.subtle.importKey(
    "jwk",
    jwk,
    { name: "RSA-OAEP", hash: "SHA-256" },
    false,
    ["encrypt"],
  );
}

export async function importPrivateKey(jwk: JsonWebKey) {
  return crypto.subtle.importKey(
    "jwk",
    jwk,
    { name: "RSA-OAEP", hash: "SHA-256" },
    false,
    ["decrypt"],
  );
}

export async function createPasswordVault(pin: string) {
  if (!/^\d{4}$/.test(pin)) throw new Error("Passcode must be exactly 4 digits");
  const pair = await crypto.subtle.generateKey(
    {
      name: "RSA-OAEP",
      modulusLength: 2048,
      publicExponent: new Uint8Array([1, 0, 1]),
      hash: "SHA-256",
    },
    true,
    ["encrypt", "decrypt"],
  );
  const [publicKey, privateKey] = await Promise.all([
    crypto.subtle.exportKey("jwk", pair.publicKey),
    crypto.subtle.exportKey("jwk", pair.privateKey),
  ]);
  const pinSalt = randomBytes(16);
  const pinKey = await derivePinKey(pin, pinSalt);
  const encryptedPrivateKeyPin = await encryptWithKey(pinKey, JSON.stringify(privateKey));
  return {
    config: {
      version: 1,
      pinSalt: toB64(pinSalt),
      encryptedPrivateKeyPin,
    } satisfies PasswordVaultConfig,
    publicProfile: { version: 1, publicKey } satisfies VaultPublicKey,
    privateKey,
  };
}

export async function unlockPasswordVaultWithPin(pin: string, config: PasswordVaultConfig) {
  if (!/^\d{4}$/.test(pin)) throw new Error("Enter your 4-digit passcode");
  try {
    const key = await derivePinKey(pin, fromB64(config.pinSalt));
    return JSON.parse(await decryptWithKey(key, config.encryptedPrivateKeyPin)) as JsonWebKey;
  } catch {
    throw new Error("Incorrect passcode");
  }
}

/** Re-wrap the vault private key with a new 4-digit PIN (keeps biometric unlock if enrolled). */
export async function changePasswordVaultPin(
  currentPin: string,
  newPin: string,
  config: PasswordVaultConfig,
): Promise<PasswordVaultConfig> {
  if (!/^\d{4}$/.test(newPin)) throw new Error("New passcode must be exactly 4 digits");
  if (currentPin === newPin) throw new Error("Choose a different passcode");
  const privateKey = await unlockPasswordVaultWithPin(currentPin, config);
  const pinSalt = randomBytes(16);
  const pinKey = await derivePinKey(newPin, pinSalt);
  const encryptedPrivateKeyPin = await encryptWithKey(pinKey, JSON.stringify(privateKey));
  return {
    ...config,
    pinSalt: toB64(pinSalt),
    encryptedPrivateKeyPin,
  };
}

type PrfExtensionResult = {
  prf?: {
    enabled?: boolean;
    results?: { first?: ArrayBuffer };
  };
};

async function getPrfSecret(credentialId: Uint8Array, salt: Uint8Array) {
  const credential = await navigator.credentials.get({
    publicKey: {
      challenge: randomBytes(32),
      allowCredentials: [{ id: credentialId, type: "public-key" }],
      userVerification: "required",
      timeout: 60_000,
      extensions: { prf: { eval: { first: salt } } } as AuthenticationExtensionsClientInputs,
    },
  }) as PublicKeyCredential | null;
  const extension = credential?.getClientExtensionResults() as PrfExtensionResult | undefined;
  const secret = extension?.prf?.results?.first;
  if (!secret) throw new Error("This browser’s biometric unlock cannot protect a vault key. Use your passcode instead.");
  return new Uint8Array(secret);
}

export async function enrollVaultBiometrics(
  userId: string,
  displayName: string,
  privateKey: JsonWebKey,
) {
  if (!passwordVaultBiometricsAvailable()) {
    throw new Error("Device biometric unlock is not available in this browser. Use your passcode instead.");
  }
  const prfSalt = randomBytes(32);
  const credential = await navigator.credentials.create({
    publicKey: {
      challenge: randomBytes(32),
      rp: { name: "Hardy Hub", id: window.location.hostname },
      user: {
        id: encoder.encode(userId).slice(0, 64),
        name: displayName,
        displayName,
      },
      pubKeyCredParams: [
        { alg: -7, type: "public-key" },
        { alg: -257, type: "public-key" },
      ],
      authenticatorSelection: {
        authenticatorAttachment: "platform",
        residentKey: "preferred",
        userVerification: "required",
      },
      timeout: 60_000,
      extensions: { prf: {} } as AuthenticationExtensionsClientInputs,
    },
  }) as PublicKeyCredential | null;
  if (!credential) throw new Error("Biometric setup was cancelled");
  const secret = await getPrfSecret(new Uint8Array(credential.rawId), prfSalt);
  const key = await keyFromSecret(secret);
  return {
    credentialId: toB64(credential.rawId),
    prfSalt: toB64(prfSalt),
    encryptedPrivateKey: await encryptWithKey(key, JSON.stringify(privateKey)),
    mode: "prf" as const,
  };
}

/**
 * Enrol platform biometrics (Face ID, Touch ID, fingerprint, Windows Hello).
 * Uses WebAuthn PRF when supported by the authenticator so the encrypted key
 * lives in Firestore. Falls back to binding a non-extractable CryptoKey on this
 * device gated behind mandatory platform userVerification when PRF is absent.
 */
export async function enrollVaultBiometricsSmart(
  userId: string,
  displayName: string,
  privateKey: JsonWebKey,
): Promise<VaultBiometricConfig> {
  if (!passwordVaultBiometricsAvailable()) {
    throw new Error("Device biometric unlock is not available in this browser. Use your passcode instead.");
  }
  const prfSalt = randomBytes(32);
  const credential = await navigator.credentials.create({
    publicKey: {
      challenge: randomBytes(32),
      rp: { name: "Hardy Hub", id: window.location.hostname },
      user: {
        id: encoder.encode(userId).slice(0, 64),
        name: displayName,
        displayName,
      },
      pubKeyCredParams: [
        { alg: -7, type: "public-key" },
        { alg: -257, type: "public-key" },
      ],
      authenticatorSelection: {
        authenticatorAttachment: "platform",
        residentKey: "preferred",
        userVerification: "required",
      },
      timeout: 60_000,
      extensions: { prf: {} } as AuthenticationExtensionsClientInputs,
    },
  }) as PublicKeyCredential | null;
  if (!credential) throw new Error("Biometric setup was cancelled");

  const credentialIdB64 = toB64(credential.rawId);
  const prfSaltB64 = toB64(prfSalt);
  const rawId = new Uint8Array(credential.rawId);

  try {
    const secret = await getPrfSecret(rawId, prfSalt);
    const key = await keyFromSecret(secret);
    return {
      credentialId: credentialIdB64,
      prfSalt: prfSaltB64,
      encryptedPrivateKey: await encryptWithKey(key, JSON.stringify(privateKey)),
      mode: "prf",
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : "";
    if (/not allowed|cancel|abort/i.test(message)) {
      throw new Error("Biometric setup was cancelled");
    }
    // PRF not supported on this browser/authenticator: verify user with platform
    // biometric assertion and store a non-extractable CryptoKey on this device.
    const nonExtractable = await importPrivateKey(privateKey);
    await saveDeviceBiometricKey(userId, credentialIdB64, nonExtractable);
    return {
      credentialId: credentialIdB64,
      prfSalt: prfSaltB64,
      mode: "device_key",
    };
  }
}

export async function unlockPasswordVaultWithBiometrics(config: PasswordVaultConfig) {
  if (!config.biometric || !config.biometric.encryptedPrivateKey) {
    throw new Error("Device biometric unlock is not set up for this vault. Use your 4-digit passcode.");
  }
  try {
    const secret = await getPrfSecret(
      fromB64(config.biometric.credentialId),
      fromB64(config.biometric.prfSalt),
    );
    const key = await keyFromSecret(secret);
    return JSON.parse(await decryptWithKey(key, config.biometric.encryptedPrivateKey)) as JsonWebKey;
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (/not allowed|cancel|abort/i.test(message)) {
      throw new Error("Biometric unlock was cancelled. You can use your 4-digit passcode instead.");
    }
    throw new Error(
      "Device biometric unlock failed. Use your 4-digit passcode, or re-enable biometrics in Settings.",
    );
  }
}

/**
 * Unlock the vault with Face ID, Touch ID, fingerprint, or Windows Hello and
 * return a ready-to-use non-extractable CryptoKey.
 */
export async function unlockVaultWithBiometricsSmart(
  userId: string,
  config: PasswordVaultConfig,
): Promise<CryptoKey> {
  if (!config.biometric) {
    throw new Error("Biometric ID is not enabled yet. Enter your 4-digit passcode to unlock.");
  }
  if (config.biometric.mode === "device_key" || !config.biometric.encryptedPrivateKey) {
    try {
      const assertion = await navigator.credentials.get({
        publicKey: {
          challenge: randomBytes(32),
          allowCredentials: [{ id: fromB64(config.biometric.credentialId), type: "public-key" }],
          userVerification: "required",
          timeout: 60_000,
        },
      }) as PublicKeyCredential | null;
      if (!assertion) {
        throw new Error("Biometric unlock was cancelled. You can use your 4-digit passcode instead.");
      }
      const key = await getDeviceBiometricKey(userId, config.biometric.credentialId);
      if (!key) {
        throw new Error(
          "Biometric ID was registered on another browser or device. Unlock with your 4-digit passcode and re-enable Biometric ID here.",
        );
      }
      return key;
    } catch (error) {
      const message = error instanceof Error ? error.message : "";
      if (/not allowed|cancel|abort/i.test(message)) {
        throw new Error("Biometric unlock was cancelled. You can use your 4-digit passcode instead.");
      }
      throw error instanceof Error
        ? error
        : new Error("Biometric unlock failed. Use your 4-digit passcode instead.");
    }
  }

  const privateJwk = await unlockPasswordVaultWithBiometrics(config);
  return importPrivateKey(privateJwk);
}

/** Unlock with the current PIN, then enrol this device’s platform authenticator. */
export async function enableVaultBiometricsWithPin(
  pin: string,
  config: PasswordVaultConfig,
  userId: string,
  displayName: string,
): Promise<PasswordVaultConfig> {
  const privateKey = await unlockPasswordVaultWithPin(pin, config);
  const biometric = await enrollVaultBiometricsSmart(userId, displayName, privateKey);
  return { ...config, biometric };
}

/** Remove biometric unlock from the vault config (PIN still works). */
export function clearVaultBiometrics(config: PasswordVaultConfig): PasswordVaultConfig {
  const { biometric: _removed, ...rest } = config;
  return rest;
}

export function passwordVaultBiometricsAvailable() {
  return typeof window !== "undefined" &&
    window.isSecureContext &&
    "PublicKeyCredential" in window &&
    !!navigator.credentials;
}

export async function wrapCredentialKey(itemKey: Uint8Array, publicKey: JsonWebKey) {
  return toB64(await crypto.subtle.encrypt({ name: "RSA-OAEP" }, await importPublicKey(publicKey), itemKey));
}

export async function unwrapCredentialKey(wrappedKey: string, privateKey: CryptoKey) {
  return new Uint8Array(
    await crypto.subtle.decrypt({ name: "RSA-OAEP" }, privateKey, fromB64(wrappedKey)),
  );
}

export async function encryptCredential(
  credential: PlainCredential,
  ownerId: string,
  ownerPublicKey: JsonWebKey,
): Promise<EncryptedCredentialFields> {
  const itemKey = randomBytes(32);
  return {
    encrypted: true,
    cipher: await encryptCredentialWithItemKey(credential, itemKey),
    wrappedKeys: { [ownerId]: await wrapCredentialKey(itemKey, ownerPublicKey) },
  };
}

export async function encryptCredentialWithItemKey(
  credential: PlainCredential,
  itemKey: Uint8Array,
) {
  const dataKey = await crypto.subtle.importKey("raw", itemKey, { name: "AES-GCM" }, false, ["encrypt"]);
  return encryptWithKey(dataKey, JSON.stringify(credential));
}

export async function decryptCredential(
  cipher: VaultCipher,
  wrappedKey: string,
  privateKey: CryptoKey,
) {
  const itemKey = await unwrapCredentialKey(wrappedKey, privateKey);
  const dataKey = await crypto.subtle.importKey("raw", itemKey, { name: "AES-GCM" }, false, ["decrypt"]);
  return {
    credential: JSON.parse(await decryptWithKey(dataKey, cipher)) as PlainCredential,
    itemKey,
  };
}

/**
 * Rotate to a brand-new 256-bit item key and re-encrypt a credential for the
 * exact set of remaining recipients (used when revoking access).
 */
export async function rekeyCredential(
  credential: PlainCredential,
  recipientPublicKeys: Record<string, JsonWebKey>,
): Promise<EncryptedCredentialFields & { itemKey: Uint8Array }> {
  const itemKey = randomBytes(32);
  const cipher = await encryptCredentialWithItemKey(credential, itemKey);
  const wrappedKeys: Record<string, string> = {};
  await Promise.all(
    Object.entries(recipientPublicKeys).map(async ([uid, pubKey]) => {
      wrappedKeys[uid] = await wrapCredentialKey(itemKey, pubKey);
    }),
  );
  return {
    encrypted: true,
    cipher,
    wrappedKeys,
    itemKey,
  };
}

// ── End-to-end encrypted Secure Files & Pictures ───────────────────────────

export async function encryptSecureFileMetaWithItemKey(
  meta: PlainSecureFileMeta,
  itemKey: Uint8Array,
): Promise<VaultCipher> {
  const dataKey = await crypto.subtle.importKey("raw", itemKey, { name: "AES-GCM" }, false, ["encrypt"]);
  return encryptWithKey(dataKey, JSON.stringify(meta));
}

export async function encryptSecureFileBytesWithItemKey(
  bytes: Uint8Array,
  itemKey: Uint8Array,
): Promise<{ fileIv: string; encryptedBytes: Uint8Array }> {
  const iv = randomBytes(12);
  const dataKey = await crypto.subtle.importKey("raw", itemKey, { name: "AES-GCM" }, false, ["encrypt"]);
  const cipher = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, dataKey, bytes);
  return {
    fileIv: toB64(iv),
    encryptedBytes: new Uint8Array(cipher),
  };
}

export async function encryptSecureFile(
  bytes: Uint8Array,
  meta: PlainSecureFileMeta,
  recipientPublicKeys: Record<string, JsonWebKey>,
): Promise<{
  encrypted: true;
  metaCipher: VaultCipher;
  fileIv: string;
  encryptedBytes: Uint8Array;
  wrappedKeys: Record<string, string>;
  itemKey: Uint8Array;
}> {
  const itemKey = randomBytes(32);
  const [metaCipher, fileBundle] = await Promise.all([
    encryptSecureFileMetaWithItemKey(meta, itemKey),
    encryptSecureFileBytesWithItemKey(bytes, itemKey),
  ]);
  const wrappedKeys: Record<string, string> = {};
  await Promise.all(
    Object.entries(recipientPublicKeys).map(async ([uid, pubKey]) => {
      wrappedKeys[uid] = await wrapCredentialKey(itemKey, pubKey);
    }),
  );
  return {
    encrypted: true,
    metaCipher,
    fileIv: fileBundle.fileIv,
    encryptedBytes: fileBundle.encryptedBytes,
    wrappedKeys,
    itemKey,
  };
}

export async function decryptSecureFileMeta(
  metaCipher: VaultCipher,
  wrappedKey: string,
  privateKey: CryptoKey,
): Promise<{ meta: PlainSecureFileMeta; itemKey: Uint8Array }> {
  const itemKey = await unwrapCredentialKey(wrappedKey, privateKey);
  const dataKey = await crypto.subtle.importKey("raw", itemKey, { name: "AES-GCM" }, false, ["decrypt"]);
  const parsed = JSON.parse(await decryptWithKey(dataKey, metaCipher)) as PlainSecureFileMeta;
  return { meta: parsed, itemKey };
}

export async function decryptSecureFileBytes(
  encryptedBytes: ArrayBuffer | Uint8Array,
  fileIv: string,
  itemKey: Uint8Array,
): Promise<Uint8Array> {
  const dataKey = await crypto.subtle.importKey("raw", itemKey, { name: "AES-GCM" }, false, ["decrypt"]);
  const payload = encryptedBytes instanceof Uint8Array ? encryptedBytes : new Uint8Array(encryptedBytes);
  const plain = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: fromB64(fileIv) },
    dataKey,
    payload,
  );
  return new Uint8Array(plain);
}

/**
 * Validate an external website URL so only safe http(s) links are opened.
 * Blocks javascript:, data:, vbscript:, file:, and malformed URLs.
 */
export function safeExternalUrl(raw?: string | null): string | null {
  const trimmed = (raw || "").trim();
  if (!trimmed) return null;
  const candidate = /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed)
    ? trimmed
    : `https://${trimmed}`;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return null;
    if (!parsed.hostname || parsed.hostname.includes(" ")) return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

const SAFE_INLINE_IMAGE_MIMES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
  "image/gif",
  "image/avif",
]);

export function isSafeInlineImageMime(mimeType?: string | null): boolean {
  return SAFE_INLINE_IMAGE_MIMES.has((mimeType || "").toLowerCase().split(";")[0].trim());
}

export function isSafeInlinePdfMime(mimeType?: string | null): boolean {
  return (mimeType || "").toLowerCase().split(";")[0].trim() === "application/pdf";
}

