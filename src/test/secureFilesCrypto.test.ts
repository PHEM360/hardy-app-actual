import { describe, expect, it } from "vitest";
import {
  createPasswordVault,
  decryptCredential,
  decryptSecureFileBytes,
  decryptSecureFileMeta,
  encryptSecureFile,
  importPrivateKey,
  isSafeInlineImageMime,
  isSafeInlinePdfMime,
  rekeyCredential,
  safeExternalUrl,
} from "@/lib/passwordVaultCrypto";
import {
  formatRemainingVaultTime,
  isVaultSessionValid,
  VAULT_SESSION_TTL_MS,
} from "@/lib/vaultSession";
import { resolveShareRecipientUids } from "@/hooks/useSecureFiles";

describe("Secure Files end-to-end encryption", () => {
  it("encrypts and decrypts file metadata and binary contents for owner and shared recipient", async () => {
    const owner = await createPasswordVault("1234");
    const familyMember = await createPasswordVault("5678");
    const stranger = await createPasswordVault("9012");

    const ownerKey = await importPrivateKey(owner.privateKey);
    const familyKey = await importPrivateKey(familyMember.privateKey);
    const strangerKey = await importPrivateKey(stranger.privateKey);

    const payload = new TextEncoder().encode("Top secret passport PDF bytes 1234567890");
    const meta = {
      name: "Passport Scan",
      fileName: "passport.pdf",
      mimeType: "application/pdf",
      size: payload.byteLength,
      category: "ID & Passports",
      notes: "Expires 2032",
    };

    const encrypted = await encryptSecureFile(payload, meta, {
      ownerUid: owner.publicProfile.publicKey,
      familyUid: familyMember.publicProfile.publicKey,
    });

    // Ciphertext must not contain plaintext file name or contents
    expect(encrypted.metaCipher.data).not.toContain("Passport");
    expect(new TextDecoder().decode(encrypted.encryptedBytes)).not.toContain("Top secret");

    // Owner can decrypt both metadata and file bytes
    const ownerMeta = await decryptSecureFileMeta(
      encrypted.metaCipher,
      encrypted.wrappedKeys.ownerUid,
      ownerKey,
    );
    expect(ownerMeta.meta).toEqual(meta);
    const ownerBytes = await decryptSecureFileBytes(
      encrypted.encryptedBytes,
      encrypted.fileIv,
      ownerMeta.itemKey,
    );
    expect(Array.from(ownerBytes)).toEqual(Array.from(payload));

    // Shared family member can decrypt with their own wrapped key
    const familyMeta = await decryptSecureFileMeta(
      encrypted.metaCipher,
      encrypted.wrappedKeys.familyUid,
      familyKey,
    );
    expect(familyMeta.meta.name).toBe("Passport Scan");
    const familyBytes = await decryptSecureFileBytes(
      encrypted.encryptedBytes,
      encrypted.fileIv,
      familyMeta.itemKey,
    );
    expect(Array.from(familyBytes)).toEqual(Array.from(payload));

    // Stranger cannot decrypt using owner's wrapped key
    await expect(
      decryptSecureFileMeta(encrypted.metaCipher, encrypted.wrappedKeys.ownerUid, strangerKey),
    ).rejects.toThrow();

    // Tampered ciphertext must fail AES-GCM authentication tag verification
    const tampered = new Uint8Array(encrypted.encryptedBytes);
    tampered[0] ^= 0xff;
    await expect(
      decryptSecureFileBytes(tampered, encrypted.fileIv, ownerMeta.itemKey),
    ).rejects.toThrow();
  });

  it("rotates credential encryption key when access is revoked", async () => {
    const owner = await createPasswordVault("1111");
    const removed = await createPasswordVault("2222");
    const ownerKey = await importPrivateKey(owner.privateKey);

    const rekeyed = await rekeyCredential(
      { name: "Bank", username: "chris", password: "new-password-456" },
      { ownerUid: owner.publicProfile.publicKey },
    );

    expect(rekeyed.wrappedKeys.ownerUid).toBeTruthy();
    expect(rekeyed.wrappedKeys.removedUid).toBeUndefined();

    const decrypted = await decryptCredential(
      rekeyed.cipher,
      rekeyed.wrappedKeys.ownerUid,
      ownerKey,
    );
    expect(decrypted.credential.password).toBe("new-password-456");

    // Removed user's private key cannot unwrap owner's key
    const removedKey = await importPrivateKey(removed.privateKey);
    await expect(
      decryptCredential(rekeyed.cipher, rekeyed.wrappedKeys.ownerUid, removedKey),
    ).rejects.toThrow();
  });
});

describe("24-hour Secure Files session validation", () => {
  it("accepts sessions within 24 hours and rejects expired or over-extended sessions", () => {
    const now = 1_700_000_000_000;
    expect(
      isVaultSessionValid(
        { unlockedAt: now - 60_000, expiresAt: now - 60_000 + VAULT_SESSION_TTL_MS },
        now,
      ),
    ).toBe(true);

    // Expired 1 ms ago
    expect(
      isVaultSessionValid(
        { unlockedAt: now - VAULT_SESSION_TTL_MS - 1, expiresAt: now - 1 },
        now,
      ),
    ).toBe(false);

    // Reject tampered TTL > 24h
    expect(
      isVaultSessionValid(
        { unlockedAt: now, expiresAt: now + VAULT_SESSION_TTL_MS * 2 },
        now,
      ),
    ).toBe(false);

    expect(formatRemainingVaultTime(now + 23 * 3600_000 + 15 * 60_000, now)).toBe("23h 15m");
    expect(formatRemainingVaultTime(now + 45 * 60_000, now)).toBe("45m");
  });
});

describe("URL & preview MIME sanitization", () => {
  it("permits only http and https external URLs and blocks script/data schemes", () => {
    expect(safeExternalUrl("https://bank.example.co.uk/login")).toBe(
      "https://bank.example.co.uk/login",
    );
    expect(safeExternalUrl("tesco.com")).toBe("https://tesco.com/");
    expect(safeExternalUrl("javascript:alert(1)")).toBeNull();
    expect(safeExternalUrl("data:text/html,<script>alert(1)</script>")).toBeNull();
    expect(safeExternalUrl("vbscript:msgbox(1)")).toBeNull();
    expect(safeExternalUrl("")).toBeNull();
  });

  it("blocks SVG and HTML from inline image/PDF previews", () => {
    expect(isSafeInlineImageMime("image/png")).toBe(true);
    expect(isSafeInlineImageMime("image/jpeg")).toBe(true);
    expect(isSafeInlineImageMime("image/svg+xml")).toBe(false);
    expect(isSafeInlineImageMime("text/html")).toBe(false);
    expect(isSafeInlinePdfMime("application/pdf")).toBe(true);
    expect(isSafeInlinePdfMime("application/javascript")).toBe(false);
  });
});

describe("Secure Files sharing recipient resolution", () => {
  const households = [
    { id: "hh-1", memberIds: ["owner", "partner", "child"] },
    { id: "hh-2", memberIds: ["owner", "other"] },
  ];

  it("resolves private, whole household, and selected user recipients without duplicating owner", () => {
    expect(
      resolveShareRecipientUids(
        { shareMode: "private", sharedHouseholdId: null, sharedWithUids: ["partner"] },
        "owner",
        households,
      ),
    ).toEqual([]);

    expect(
      resolveShareRecipientUids(
        { shareMode: "household", sharedHouseholdId: "hh-1", sharedWithUids: [] },
        "owner",
        households,
      ),
    ).toEqual(["partner", "child"]);

    expect(
      resolveShareRecipientUids(
        { shareMode: "selected", sharedHouseholdId: null, sharedWithUids: ["owner", "partner", "partner"] },
        "owner",
        households,
      ),
    ).toEqual(["partner"]);
  });
});
