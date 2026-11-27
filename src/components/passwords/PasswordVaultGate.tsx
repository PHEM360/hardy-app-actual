import { useCallback, useEffect, useRef, useState } from "react";
import { Fingerprint, KeyRound, LockKeyhole, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { JEWEL } from "@/lib/brandPalette";
import {
  createPasswordVault,
  enrollVaultBiometricsSmart,
  importPrivateKey,
  passwordVaultBiometricsAvailable,
  unlockPasswordVaultWithPin,
  unlockVaultWithBiometricsSmart,
  type PasswordVaultConfig,
  type VaultPublicKey,
} from "@/lib/passwordVaultCrypto";
import {
  clearPinThrottle,
  pinThrottleRemaining,
  recordFailedPin,
} from "@/lib/passwordVaultThrottle";

function formatLockoutRemaining(ms: number): string {
  const seconds = Math.max(1, Math.ceil(ms / 1000));
  if (seconds < 60) return `${seconds}s`;
  const mins = Math.floor(seconds / 60);
  const rem = seconds % 60;
  return rem ? `${mins}m ${rem}s` : `${mins}m`;
}
import type { VaultAuthMethod } from "@/lib/vaultSession";
import { toast } from "sonner";

interface PasswordVaultGateProps {
  userId: string;
  displayName: string;
  config: PasswordVaultConfig | null;
  onUnlock: (
    privateKey: CryptoKey,
    method: VaultAuthMethod,
    updatedConfig?: PasswordVaultConfig,
  ) => Promise<void> | void;
  onSetup: (
    config: PasswordVaultConfig,
    publicProfile: VaultPublicKey,
    privateKey: CryptoKey,
    method: VaultAuthMethod,
  ) => Promise<void>;
}

function PinInput({
  id,
  label,
  value,
  onChange,
  autoFocus,
  disabled,
  onSubmit,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  autoFocus?: boolean;
  disabled?: boolean;
  onSubmit?: () => void;
}) {
  return (
    <div className="space-y-1.5">
      <Label
        htmlFor={id}
        className="text-[10px] font-bold uppercase tracking-[0.12em] text-foreground/75"
      >
        {label}
      </Label>
      <Input
        id={id}
        type="password"
        inputMode="numeric"
        pattern="[0-9]*"
        autoComplete="off"
        maxLength={4}
        autoFocus={autoFocus}
        disabled={disabled}
        value={value}
        onChange={(event) => onChange(event.target.value.replace(/\D/g, "").slice(0, 4))}
        onKeyDown={(event) => {
          if (event.key === "Enter" && onSubmit) onSubmit();
        }}
        placeholder="••••"
        className="h-12 rounded-lg border-foreground/20 bg-background text-center text-2xl font-bold tracking-[0.55em]"
      />
    </div>
  );
}

export default function PasswordVaultGate({
  userId,
  displayName,
  config,
  onUnlock,
  onSetup,
}: PasswordVaultGateProps) {
  const isSetup = !config;
  const biometricsAvailable = passwordVaultBiometricsAvailable();
  const biometricsEnabled = !!config?.biometric;

  const [pin, setPin] = useState("");
  const [confirmPin, setConfirmPin] = useState("");
  const [enableBiometrics, setEnableBiometrics] = useState(biometricsAvailable);
  const [showPinFallback, setShowPinFallback] = useState(!biometricsEnabled);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const autoPromptedRef = useRef(false);

  const remainingMs = isSetup ? 0 : pinThrottleRemaining(userId, now);
  const lockedOut = !isSetup && remainingMs > 0;

  useEffect(() => {
    if (!lockedOut) return;
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [lockedOut]);

  useEffect(() => {
    setShowPinFallback(!biometricsEnabled);
  }, [biometricsEnabled]);

  const handleBiometricUnlock = useCallback(async () => {
    if (!config || busy) return;
    setError(null);
    setBusy(true);
    try {
      const privateKey = await unlockVaultWithBiometricsSmart(userId, config);
      clearPinThrottle(userId);
      await onUnlock(privateKey, "biometric");
    } catch (err) {
      const message = err instanceof Error ? err.message : "Biometric unlock did not succeed";
      setError(message);
      setShowPinFallback(true);
    } finally {
      setBusy(false);
    }
  }, [busy, config, onUnlock, userId]);

  // Automatically trigger Biometric ID once when arriving at a biometric-enabled vault.
  useEffect(() => {
    if (isSetup || !biometricsEnabled || !biometricsAvailable || autoPromptedRef.current) return;
    autoPromptedRef.current = true;
    const timer = window.setTimeout(() => {
      void handleBiometricUnlock();
    }, 180);
    return () => window.clearTimeout(timer);
  }, [biometricsAvailable, biometricsEnabled, handleBiometricUnlock, isSetup]);

  const handleSetup = async () => {
    setError(null);
    if (pin.length !== 4) {
      setError("Choose a 4-digit recovery passcode.");
      return;
    }
    if (pin !== confirmPin) {
      setError("The two passcodes do not match.");
      return;
    }
    setBusy(true);
    try {
      const created = await createPasswordVault(pin);
      let nextConfig: PasswordVaultConfig = created.config;
      let authMethod: VaultAuthMethod = "pin";
      if (enableBiometrics && biometricsAvailable) {
        try {
          const biometric = await enrollVaultBiometricsSmart(userId, displayName, created.privateKey);
          nextConfig = { ...nextConfig, biometric };
          authMethod = "biometric";
        } catch (bioErr) {
          toast.message(
            bioErr instanceof Error
              ? `${bioErr.message}. Your 4-digit recovery passcode is ready.`
              : "Biometric ID could not be set up right now. Your 4-digit recovery passcode is ready.",
          );
        }
      }
      const nonExtractable = await importPrivateKey(created.privateKey);
      await onSetup(nextConfig, created.publicProfile, nonExtractable, authMethod);
      toast.success("Secure Files vault is ready");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create your vault.");
    } finally {
      setBusy(false);
    }
  };

  const handlePinUnlock = async () => {
    if (!config) return;
    setError(null);
    const currentRemaining = pinThrottleRemaining(userId);
    if (currentRemaining > 0) {
      setNow(Date.now());
      setError(`Too many wrong passcodes. Try again in ${formatLockoutRemaining(currentRemaining)}.`);
      return;
    }
    if (pin.length !== 4) {
      setError("Enter your 4-digit passcode.");
      return;
    }
    setBusy(true);
    try {
      const privateJwk = await unlockPasswordVaultWithPin(pin, config);
      clearPinThrottle(userId);
      const nonExtractable = await importPrivateKey(privateJwk);

      let updatedConfig: PasswordVaultConfig | undefined;
      let authMethod: VaultAuthMethod = "pin";
      if (!biometricsEnabled && enableBiometrics && biometricsAvailable) {
        try {
          const biometric = await enrollVaultBiometricsSmart(userId, displayName, privateJwk);
          updatedConfig = { ...config, biometric };
          authMethod = "biometric";
          toast.success("Biometric ID enabled for Secure Files");
        } catch (bioErr) {
          toast.message(
            bioErr instanceof Error
              ? `${bioErr.message}. Unlocked with your passcode.`
              : "Biometric ID was skipped. Unlocked with your passcode.",
          );
        }
      }

      await onUnlock(nonExtractable, authMethod, updatedConfig);
    } catch (err) {
      const next = recordFailedPin(userId);
      const nowMs = Date.now();
      setNow(nowMs);
      const nextRemaining = Math.max(0, next.blockedUntil - nowMs);
      if (nextRemaining > 0) {
        setError(
          `Incorrect passcode. Locked for ${formatLockoutRemaining(nextRemaining)} after ${next.failures} failed attempts.`,
        );
      } else {
        setError(err instanceof Error ? err.message : "Incorrect passcode.");
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="mx-auto max-w-md overflow-hidden rounded-2xl border border-foreground/20 bg-card shadow-card"
      style={{ ["--sec" as string]: JEWEL.ink }}
    >
      <div
        className="band px-5 py-4 text-white"
        style={{ background: JEWEL.ink }}
      >
        <div className="flex items-center gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-white/15 text-white">
            {isSetup ? (
              <ShieldCheck className="h-5 w-5" />
            ) : biometricsEnabled ? (
              <Fingerprint className="h-5 w-5" />
            ) : (
              <LockKeyhole className="h-5 w-5" />
            )}
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-white/75">
              End-to-end encrypted vault
            </p>
            <h2 className="font-display text-xl font-bold leading-tight text-white">
              {isSetup ? "Set up Secure Files" : "Unlock Secure Files"}
            </h2>
          </div>
        </div>
      </div>

      <div className="space-y-4 p-5">
        <p className="text-xs leading-relaxed text-foreground/80">
          {isSetup
            ? "Your logins, passwords, files, and photos are encrypted on your device before they are saved. Biometric ID keeps your vault unlocked for 24 hours at a time."
            : "Verify with Biometric ID to open your encrypted logins, files, and photos. Once unlocked, this device stays open for 24 hours unless you lock it sooner."}
        </p>

        {!isSetup && biometricsEnabled && (
          <div className="space-y-2.5">
            <Button
              type="button"
              className="min-h-[48px] w-full"
              disabled={busy}
              onClick={() => void handleBiometricUnlock()}
            >
              <Fingerprint />
              {busy ? "Verifying Biometric ID…" : "Unlock with Biometric ID"}
            </Button>

            {!showPinFallback && (
              <Button
                type="button"
                variant="outline"
                className="min-h-[42px] w-full"
                disabled={busy}
                onClick={() => setShowPinFallback(true)}
              >
                <KeyRound />
                Use 4-digit recovery passcode
              </Button>
            )}
          </div>
        )}

        {(isSetup || showPinFallback) && (
          <div className="space-y-3">
            {!isSetup && biometricsEnabled && (
              <div className="border-t border-foreground/15 pt-3">
                <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-foreground/65">
                  Recovery passcode fallback
                </p>
              </div>
            )}

            <PinInput
              id="vault-pin"
              label={isSetup ? "Choose a 4-digit recovery passcode" : "4-digit passcode"}
              value={pin}
              onChange={setPin}
              autoFocus={isSetup || !biometricsEnabled}
              disabled={busy || lockedOut}
              onSubmit={isSetup ? undefined : () => void handlePinUnlock()}
            />

            {isSetup && (
              <PinInput
                id="vault-pin-confirm"
                label="Confirm recovery passcode"
                value={confirmPin}
                onChange={setConfirmPin}
                disabled={busy}
                onSubmit={() => void handleSetup()}
              />
            )}

            {(isSetup || !biometricsEnabled) && biometricsAvailable && (
              <label className="flex min-h-[44px] cursor-pointer items-center gap-3 rounded-lg border border-foreground/20 bg-background px-3 py-2.5 text-xs font-medium text-foreground">
                <input
                  type="checkbox"
                  checked={enableBiometrics}
                  onChange={(event) => setEnableBiometrics(event.target.checked)}
                  className="h-4 w-4 accent-[var(--sec)]"
                />
                <Fingerprint className="h-4 w-4 shrink-0 text-foreground/80" />
                <span>
                  {isSetup
                    ? "Enable Biometric ID (Face ID, Touch ID, or fingerprint)"
                    : "Enable Biometric ID on this device after unlocking"}
                </span>
              </label>
            )}

            <Button
              type="button"
              variant={biometricsEnabled && !isSetup ? "outline" : "default"}
              className="min-h-[46px] w-full"
              disabled={
                busy ||
                lockedOut ||
                pin.length !== 4 ||
                (isSetup && confirmPin.length !== 4)
              }
              onClick={() => void (isSetup ? handleSetup() : handlePinUnlock())}
            >
              <KeyRound />
              {busy
                ? isSetup
                  ? "Securing vault…"
                  : "Unlocking…"
                : isSetup
                  ? "Create Secure Files vault"
                  : "Unlock with passcode"}
            </Button>
          </div>
        )}

        {lockedOut && !error && (
          <div className="rounded-lg border border-foreground/20 bg-[#9B2C2C] px-3 py-2.5 text-xs font-medium text-white">
            Too many wrong passcodes. Try again in {formatLockoutRemaining(remainingMs)}.
          </div>
        )}

        {error && (
          <div className="rounded-lg border border-foreground/20 bg-[#9B2C2C] px-3 py-2.5 text-xs font-medium text-white">
            {error}
          </div>
        )}

        <div className="rounded-lg border border-foreground/15 bg-background px-3.5 py-2.5 text-[11px] leading-relaxed text-foreground/75">
          Your encryption keys never leave your device in plain form. Sharing a login or file wraps its key individually for each chosen person or household member.
        </div>
      </div>
    </div>
  );
}
