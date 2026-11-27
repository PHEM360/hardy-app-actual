import { useEffect, useState } from "react";
import { doc, onSnapshot, setDoc, serverTimestamp } from "firebase/firestore";
import { Fingerprint, KeyRound, LockKeyhole, ShieldOff } from "lucide-react";
import { toast } from "sonner";
import { db } from "@/lib/firebase";
import { useAuth } from "@/auth/AuthContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { JEWEL } from "@/lib/brandPalette";
import {
  changePasswordVaultPin,
  clearVaultBiometrics,
  enableVaultBiometricsWithPin,
  passwordVaultBiometricsAvailable,
  type PasswordVaultConfig,
} from "@/lib/passwordVaultCrypto";
import { clearDeviceBiometricKey } from "@/lib/vaultSession";

function PinField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <div className="space-y-1.5">
      <Label className="text-[10px] font-bold uppercase tracking-[0.12em] text-foreground/70">
        {label}
      </Label>
      <Input
        type="password"
        inputMode="numeric"
        pattern="[0-9]*"
        autoComplete="off"
        maxLength={4}
        value={value}
        onChange={(e) => onChange(e.target.value.replace(/\D/g, "").slice(0, 4))}
        className="h-11 rounded-lg border-foreground/20 text-center text-lg font-bold tracking-[0.4em]"
      />
    </div>
  );
}

/** Secure Files vault passcode and biometric ID controls in Settings. */
export function ChangeVaultPinCard() {
  const { user, dataUid } = useAuth();
  const [config, setConfig] = useState<PasswordVaultConfig | null>(null);
  const [loading, setLoading] = useState(true);
  const [currentPin, setCurrentPin] = useState("");
  const [newPin, setNewPin] = useState("");
  const [confirmPin, setConfirmPin] = useState("");
  const [bioPin, setBioPin] = useState("");
  const [saving, setSaving] = useState(false);
  const [bioBusy, setBioBusy] = useState(false);
  const [confirmDisableOpen, setConfirmDisableOpen] = useState(false);
  const biometricsAvailable = passwordVaultBiometricsAvailable();
  const biometricsEnabled = !!config?.biometric;

  useEffect(() => {
    if (!dataUid) {
      setConfig(null);
      setLoading(false);
      return;
    }
    return onSnapshot(
      doc(db, "users", dataUid, "vault", "config"),
      (snap) => {
        setConfig(snap.exists() ? (snap.data() as PasswordVaultConfig) : null);
        setLoading(false);
      },
      () => {
        setConfig(null);
        setLoading(false);
      },
    );
  }, [dataUid]);

  const saveConfig = async (next: PasswordVaultConfig) => {
    if (!dataUid) return;
    await setDoc(
      doc(db, "users", dataUid, "vault", "config"),
      { ...next, updatedAt: serverTimestamp() },
      { merge: true },
    );
  };

  const save = async () => {
    if (!dataUid || !config) return;
    if (newPin.length !== 4 || newPin !== confirmPin) {
      toast.error(newPin.length !== 4 ? "Choose exactly 4 digits" : "New passcodes do not match");
      return;
    }
    setSaving(true);
    try {
      const next = await changePasswordVaultPin(currentPin, newPin, config);
      await saveConfig(next);
      setCurrentPin("");
      setNewPin("");
      setConfirmPin("");
      toast.success("Secure Files passcode updated");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not change passcode");
    } finally {
      setSaving(false);
    }
  };

  const enableBiometrics = async () => {
    if (!dataUid || !config) return;
    if (bioPin.length !== 4) {
      toast.error("Enter your current 4-digit passcode to enable Biometric ID");
      return;
    }
    setBioBusy(true);
    try {
      const next = await enableVaultBiometricsWithPin(
        bioPin,
        config,
        dataUid,
        user?.displayName || user?.email || "Hardy Hub",
      );
      await saveConfig(next);
      setBioPin("");
      toast.success("Biometric ID enabled for Secure Files");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not enable Biometric ID");
    } finally {
      setBioBusy(false);
    }
  };

  const disableBiometrics = async () => {
    if (!config || !dataUid) return;
    setBioBusy(true);
    try {
      await setDoc(doc(db, "users", dataUid, "vault", "config"), {
        ...clearVaultBiometrics(config),
        updatedAt: serverTimestamp(),
      });
      await clearDeviceBiometricKey(dataUid);
      setConfirmDisableOpen(false);
      toast.success("Biometric ID turned off");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not update vault settings");
    } finally {
      setBioBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="rounded-xl border border-foreground/20 bg-card p-4 text-sm text-foreground/75 shadow-card">
        Checking your Secure Files vault…
      </div>
    );
  }

  if (!config) {
    return (
      <div className="overflow-hidden rounded-xl border border-foreground/20 bg-card shadow-card">
        <div className="band px-4 py-2.5 text-white" style={{ background: JEWEL.ink }}>
          <p className="text-xs font-bold uppercase tracking-[0.12em]">Secure Files vault</p>
        </div>
        <p className="p-4 text-xs text-foreground/80">
          Open Secure Files once to create your encrypted vault, Biometric ID, and 4-digit recovery passcode. You can manage them here afterwards.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="overflow-hidden rounded-xl border border-foreground/20 bg-card shadow-card">
        <div className="band flex items-center gap-2.5 px-4 py-3 text-white" style={{ background: JEWEL.ink }}>
          <LockKeyhole className="h-4 w-4 shrink-0" />
          <p className="text-xs font-bold uppercase tracking-[0.12em]">Secure Files recovery passcode</p>
        </div>
        <div className="space-y-3 p-4">
          <p className="text-xs text-foreground/75">
            This 4-digit code unlocks your encrypted logins and files if Biometric ID is unavailable. Changing it keeps Biometric ID working.
          </p>
          <div className="grid gap-2.5 sm:grid-cols-3">
            <PinField label="Current" value={currentPin} onChange={setCurrentPin} />
            <PinField label="New" value={newPin} onChange={setNewPin} />
            <PinField label="Confirm new" value={confirmPin} onChange={setConfirmPin} />
          </div>
          <Button
            className="min-h-[42px] w-full"
            disabled={saving || currentPin.length !== 4 || newPin.length !== 4 || confirmPin.length !== 4}
            onClick={() => void save()}
          >
            <KeyRound />
            {saving ? "Updating…" : "Update passcode"}
          </Button>
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-foreground/20 bg-card shadow-card">
        <div className="band flex items-center gap-2.5 px-4 py-3 text-white" style={{ background: JEWEL.aubergine }}>
          <Fingerprint className="h-4 w-4 shrink-0" />
          <p className="text-xs font-bold uppercase tracking-[0.12em]">Biometric ID (24-hour unlock)</p>
        </div>
        <div className="space-y-3 p-4">
          <p className="text-xs text-foreground/80">
            Uses Touch ID, Face ID, fingerprint, or Windows Hello to unlock Secure Files for 24 hours at a time.
            {biometricsEnabled ? " Currently enabled on this vault." : " Not enabled yet."}
          </p>

          {!biometricsAvailable ? (
            <p className="rounded-lg border border-foreground/20 bg-background px-3 py-2 text-xs text-foreground/75">
              This browser cannot register Biometric ID. Use your 4-digit recovery passcode instead.
            </p>
          ) : (
            <>
              <PinField
                label={biometricsEnabled ? "Passcode to re-enrol on this device" : "Current passcode"}
                value={bioPin}
                onChange={setBioPin}
              />
              {biometricsEnabled ? (
                <div className="flex flex-col gap-2 sm:flex-row">
                  <Button
                    variant="outline"
                    className="min-h-[42px] flex-1"
                    disabled={bioBusy || bioPin.length !== 4}
                    onClick={() => void enableBiometrics()}
                  >
                    <Fingerprint />
                    {bioBusy ? "Updating…" : "Re-enrol on this device"}
                  </Button>
                  <Button
                    variant="destructive"
                    className="min-h-[42px] flex-1"
                    disabled={bioBusy}
                    onClick={() => setConfirmDisableOpen(true)}
                  >
                    <ShieldOff />
                    Turn off Biometric ID
                  </Button>
                </div>
              ) : (
                <Button
                  className="min-h-[42px] w-full"
                  disabled={bioBusy || bioPin.length !== 4}
                  onClick={() => void enableBiometrics()}
                >
                  <Fingerprint />
                  {bioBusy ? "Enabling…" : "Enable Biometric ID"}
                </Button>
              )}
            </>
          )}
        </div>
      </div>

      <AlertDialog open={confirmDisableOpen} onOpenChange={setConfirmDisableOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Turn off Biometric ID?</AlertDialogTitle>
            <AlertDialogDescription>
              You will need your 4-digit recovery passcode to unlock Secure Files until you turn Biometric ID back on.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => void disableBiometrics()}>
              Turn off
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
