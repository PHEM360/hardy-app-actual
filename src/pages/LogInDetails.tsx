import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
  FileLock2,
  Fingerprint,
  Globe,
  Home,
  KeyRound,
  Lock,
  LockKeyhole,
  Pencil,
  Phone,
  Plus,
  RefreshCw,
  Search,
  Share2,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  User,
  Users,
  X,
} from "lucide-react";
import {
  addDoc,
  collection,
  collectionGroup,
  deleteDoc,
  deleteField,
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
import { db } from "@/lib/firebase";
import { useAuth } from "@/auth/AuthContext";
import FeaturePageShell from "@/components/layout/FeaturePageShell";
import PasswordVaultGate from "@/components/passwords/PasswordVaultGate";
import SecureFilesSection from "@/components/passwords/SecureFilesSection";
import ShareSelector from "@/components/household/ShareSelector";
import {
  credentialToOnePasswordLogin,
  deleteOnePasswordLogin,
  getOnePasswordSettings,
  listOnePasswordLogins,
  onePasswordLoginToCredential,
  sameLoginContent,
  upsertOnePasswordLogin,
} from "@/lib/onePasswordConnect";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { useSharedScope } from "@/hooks/useSharedScope";
import { usePageShares, type SharePermission } from "@/hooks/usePageShares";
import { useAppUsers } from "@/hooks/useAppUsers";
import { useMyHouseholds } from "@/hooks/useHouseholds";
import {
  fetchVaultPublicKeys,
  resolveShareRecipientUids,
  useSecureFiles,
} from "@/hooks/useSecureFiles";
import { JEWEL } from "@/lib/brandPalette";
import {
  DEFAULT_SHARE_CONFIG,
  type ShareConfig,
  type ShareMode,
} from "@/lib/documentSharing";
import {
  decryptCredential,
  enableVaultBiometricsWithPin,
  encryptCredential,
  encryptCredentialWithItemKey,
  passwordVaultBiometricsAvailable,
  rekeyCredential,
  safeExternalUrl,
  wrapCredentialKey,
  type CredentialField,
  type CredentialFieldType,
  type PasswordVaultConfig,
  type PlainCredential,
  type VaultCipher,
  type VaultPublicKey,
} from "@/lib/passwordVaultCrypto";
import {
  clearVaultSession,
  formatRemainingVaultTime,
  getVaultSession,
  setVaultSession,
  type VaultAuthMethod,
} from "@/lib/vaultSession";
import { toast } from "sonner";

interface IndividualShare {
  uid: string;
  permission: SharePermission;
}

interface EncryptedCredentialDoc {
  id: string;
  ownerId: string;
  encrypted?: boolean;
  cipher?: VaultCipher;
  wrappedKeys?: Record<string, string>;
  sharedWith?: string[];
  editors?: string[];
  individualShares?: IndividualShare[];
  individualAccess?: string[];
  individualEditors?: string[];
  shareMode?: ShareMode;
  sharedHouseholdId?: string | null;
  onePasswordItemId?: string | null;
  onePasswordUpdatedAt?: string | null;
  legacy?: Partial<PlainCredential>;
}

interface VaultCredential extends PlainCredential {
  id: string;
  ownerId: string;
  itemKey: Uint8Array;
  wrappedKeys: Record<string, string>;
  sharedWith: string[];
  editors: string[];
  individualShares: IndividualShare[];
  individualAccess: string[];
  individualEditors: string[];
  shareMode: ShareMode;
  sharedHouseholdId: string | null;
  onePasswordItemId?: string | null;
  onePasswordUpdatedAt?: string | null;
}

type VaultViewFilter = "all" | "logins" | "files";

const EMPTY: PlainCredential = {
  name: "",
  url: "",
  username: "",
  email: "",
  password: "",
  fields: [],
  notes: "",
  category: "",
};

const FIELD_OPTIONS: { type: CredentialFieldType; label: string }[] = [
  { type: "username", label: "Username" },
  { type: "email", label: "Email address" },
  { type: "userId", label: "User ID" },
  { type: "password", label: "Password" },
  { type: "website", label: "Website" },
  { type: "phone", label: "Phone number" },
  { type: "accountNumber", label: "Account number" },
  { type: "membershipNumber", label: "Membership number" },
  { type: "pin", label: "PIN or security code" },
  { type: "other", label: "Other…" },
];

const CATEGORIES = [
  "Banking",
  "Email",
  "Shopping",
  "Work",
  "Social",
  "Finance",
  "Health",
  "Government",
  "Other",
];

const CATEGORY_ACCENT: Record<string, string> = {
  Banking: JEWEL.cobalt,
  Email: JEWEL.forest,
  Shopping: JEWEL.bronze,
  Work: JEWEL.indigo,
  Social: JEWEL.plum,
  Finance: JEWEL.teal,
  Health: JEWEL.burgundy,
  Government: JEWEL.slate,
  Other: JEWEL.aubergine,
};

function newField(type: CredentialFieldType, label?: string): CredentialField {
  return {
    id: crypto.randomUUID(),
    type,
    label: label || FIELD_OPTIONS.find((option) => option.type === type)?.label || "Other",
    value: "",
  };
}

function generateStrongPassword(length = 20): string {
  const alphabet =
    "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%&*?-_";
  const bytes = crypto.getRandomValues(new Uint8Array(length));
  let result = "";
  for (let i = 0; i < length; i += 1) {
    result += alphabet[bytes[i] % alphabet.length];
  }
  return result;
}

function credentialFields(credential: PlainCredential): CredentialField[] {
  if (Array.isArray(credential.fields)) return credential.fields;
  return [
    credential.url ? { id: "legacy-url", type: "website" as const, label: "Website", value: credential.url } : null,
    credential.email ? { id: "legacy-email", type: "email" as const, label: "Email address", value: credential.email } : null,
    credential.username ? { id: "legacy-username", type: "username" as const, label: "Username", value: credential.username } : null,
    credential.password ? { id: "legacy-password", type: "password" as const, label: "Password", value: credential.password } : null,
  ].filter(Boolean) as CredentialField[];
}

function secretField(type: CredentialFieldType) {
  return type === "password" || type === "pin";
}

function fieldIcon(type: CredentialFieldType): ReactNode {
  if (type === "website") return <Globe className="h-3.5 w-3.5" />;
  if (type === "email") return <span className="text-xs font-bold">@</span>;
  if (type === "phone") return <Phone className="h-3.5 w-3.5" />;
  if (secretField(type)) return <Lock className="h-3.5 w-3.5" />;
  return <User className="h-3.5 w-3.5" />;
}

function deriveShareMode(data: DocumentData): ShareMode {
  if (data.shareMode === "household" || data.shareMode === "selected" || data.shareMode === "private") {
    return data.shareMode;
  }
  if (typeof data.sharedHouseholdId === "string" && data.sharedHouseholdId) {
    return "household";
  }
  if (Array.isArray(data.individualShares) && data.individualShares.length > 0) {
    return "selected";
  }
  return "private";
}

function toEncryptedDoc(snapshot: QueryDocumentSnapshot<DocumentData>): EncryptedCredentialDoc {
  const data = snapshot.data();
  const ownerId = String(data.ownerId || snapshot.ref.parent.parent?.id || "");
  return {
    id: snapshot.id,
    ownerId,
    encrypted: data.encrypted === true,
    cipher: data.cipher,
    wrappedKeys: data.wrappedKeys,
    sharedWith: data.sharedWith,
    editors: data.editors,
    individualShares: data.individualShares,
    individualAccess: data.individualAccess,
    individualEditors: data.individualEditors,
    shareMode: deriveShareMode(data),
    sharedHouseholdId: typeof data.sharedHouseholdId === "string" ? data.sharedHouseholdId : null,
    onePasswordItemId: data.onePasswordItemId || null,
    onePasswordUpdatedAt: data.onePasswordUpdatedAt || null,
    legacy: data.encrypted === true ? undefined : {
      name: data.name,
      url: data.url,
      username: data.username,
      email: data.email,
      password: data.password,
      notes: data.notes,
      category: data.category,
    },
  };
}

function CredentialCard({
  credential,
  ownerName,
  householdName,
  canEdit,
  canShare,
  canDelete,
  onEdit,
  onDelete,
  onShare,
}: {
  credential: VaultCredential;
  ownerName?: string;
  householdName?: string;
  canEdit: boolean;
  canShare: boolean;
  canDelete: boolean;
  onEdit: () => void;
  onDelete: () => void;
  onShare: () => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const [visibleSecrets, setVisibleSecrets] = useState<Record<string, boolean>>({});
  const [copied, setCopied] = useState("");
  const clipboardTimerRef = useRef<number | null>(null);
  const fields = credentialFields(credential);
  const accent = CATEGORY_ACCENT[credential.category || ""] || JEWEL.aubergine;

  useEffect(() => {
    return () => {
      if (clipboardTimerRef.current) window.clearTimeout(clipboardTimerRef.current);
    };
  }, []);

  const copy = async (value: string, fieldId: string, isSecret: boolean) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(fieldId);
      window.setTimeout(() => setCopied(""), 1600);
      if (isSecret) {
        toast.success("Copied. Clipboard clears in 45 seconds.");
        if (clipboardTimerRef.current) window.clearTimeout(clipboardTimerRef.current);
        clipboardTimerRef.current = window.setTimeout(() => {
          if (document.hasFocus()) {
            void navigator.clipboard.writeText("").catch(() => {});
          }
        }, 45_000);
      } else {
        toast.success("Copied to clipboard");
      }
    } catch {
      toast.error("Could not copy to clipboard");
    }
  };

  const websiteField = fields.find((f) => f.type === "website" && f.value.trim());
  const safeUrl = safeExternalUrl(websiteField?.value || credential.url);

  const shareBadge = () => {
    if (ownerName) {
      return (
        <span
          className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-bold text-white"
          style={{ background: JEWEL.teal }}
        >
          <Users className="h-3 w-3" />
          Shared by {ownerName}
        </span>
      );
    }
    if (credential.shareMode === "household" && credential.sharedHouseholdId) {
      return (
        <span
          className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-bold text-white"
          style={{ background: JEWEL.forest }}
        >
          <Home className="h-3 w-3" />
          {householdName || "Household"}
        </span>
      );
    }
    if (credential.shareMode === "selected" && credential.individualShares.length > 0) {
      return (
        <span
          className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-bold text-white"
          style={{ background: JEWEL.cobalt }}
        >
          <Share2 className="h-3 w-3" />
          Shared ({credential.individualShares.length})
        </span>
      );
    }
    return (
      <span
        className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-bold text-white"
        style={{ background: JEWEL.slate }}
      >
        <Lock className="h-3 w-3" />
        Private
      </span>
    );
  };

  const row = (field: CredentialField) => {
    const isSecret = secretField(field.type);
    const fieldSafeUrl = field.type === "website" ? safeExternalUrl(field.value) : null;
    return (
      <div className="flex min-w-0 items-center gap-2 rounded-lg border border-foreground/15 bg-card px-3 py-2.5">
        <span className="shrink-0 text-foreground/65">{fieldIcon(field.type)}</span>
        <span className="min-w-0 flex-1">
          <span className="block text-[9px] font-bold uppercase tracking-[0.12em] text-foreground/65">
            {field.label}
          </span>
          <span className={`block truncate text-xs font-medium text-foreground ${isSecret ? "font-mono tracking-wide" : ""}`}>
            {isSecret && !visibleSecrets[field.id]
              ? "•".repeat(Math.min(Math.max(field.value.length, 6), 18))
              : field.value}
          </span>
        </span>
        {fieldSafeUrl && (
          <a
            href={fieldSafeUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-foreground/20 bg-background text-foreground hover:border-foreground/40"
            aria-label={`Open ${field.label}`}
            title="Open website"
          >
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
        )}
        {isSecret && (
          <button
            type="button"
            onClick={() =>
              setVisibleSecrets((current) => ({ ...current, [field.id]: !current[field.id] }))
            }
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-foreground/20 bg-background text-foreground hover:border-foreground/40"
            aria-label={visibleSecrets[field.id] ? "Hide value" : "Show value"}
          >
            {visibleSecrets[field.id] ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
          </button>
        )}
        <button
          type="button"
          onClick={() => void copy(field.value, field.id, isSecret)}
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-foreground/20 bg-background text-foreground hover:border-foreground/40"
          aria-label={`Copy ${field.label}`}
        >
          {copied === field.id ? (
            <Check className="h-3.5 w-3.5 text-[#1F6B4F]" />
          ) : (
            <Copy className="h-3.5 w-3.5" />
          )}
        </button>
      </div>
    );
  };

  return (
    <motion.article
      layout
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -4 }}
      className="overflow-hidden rounded-xl border border-foreground/20 bg-background shadow-card"
      style={{ borderLeftWidth: 4, borderLeftColor: accent }}
    >
      <button
        type="button"
        onClick={() => setExpanded((value) => !value)}
        className="flex min-h-[60px] w-full items-center gap-3 px-4 py-3 text-left transition-colors"
      >
        <span
          className="btn-edge flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-xs font-bold text-white"
          style={{ background: accent }}
        >
          {credential.name.slice(0, 2).toUpperCase()}
        </span>
        <span className="min-w-0 flex-1 space-y-1">
          <span className="block truncate text-sm font-bold text-foreground">
            {credential.name}
          </span>
          <span className="block truncate text-[11px] text-foreground/70">
            {fields.find((field) => !secretField(field.type))?.value || "Encrypted login"}
          </span>
          <span className="flex flex-wrap items-center gap-1.5 pt-0.5">
            {shareBadge()}
            {credential.category && (
              <span className="rounded-md border border-foreground/20 bg-card px-2 py-0.5 text-[10px] font-bold text-foreground/80">
                {credential.category}
              </span>
            )}
          </span>
        </span>
        {expanded ? (
          <ChevronUp className="h-4 w-4 shrink-0 text-foreground/70" />
        ) : (
          <ChevronDown className="h-4 w-4 shrink-0 text-foreground/70" />
        )}
      </button>

      <AnimatePresence>
        {expanded && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="overflow-hidden"
          >
            <div className="space-y-2.5 border-t border-foreground/15 px-4 py-3.5">
              {fields.filter((field) => field.value).map((field) => (
                <div key={field.id}>{row(field)}</div>
              ))}
              {credential.notes && (
                <p className="rounded-lg border border-foreground/15 bg-card px-3 py-2 text-xs leading-relaxed text-foreground/85">
                  {credential.notes}
                </p>
              )}
              <div className="flex flex-wrap gap-2 pt-1">
                {safeUrl && (
                  <a
                    href={safeUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn-edge inline-flex min-h-[40px] items-center justify-center gap-2 rounded-lg border border-foreground/20 bg-card px-3 py-2 text-xs font-bold text-foreground"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    Open website
                  </a>
                )}
                {canEdit && (
                  <Button type="button" variant="outline" size="sm" onClick={onEdit}>
                    <Pencil />
                    Edit
                  </Button>
                )}
                {canShare && (
                  <Button type="button" variant="outline" size="sm" onClick={onShare}>
                    <Share2 />
                    Share
                  </Button>
                )}
                {canDelete && (
                  <Button
                    type="button"
                    variant="destructive"
                    size="sm"
                    onClick={onDelete}
                  >
                    <Trash2 />
                    Delete
                  </Button>
                )}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.article>
  );
}

export default function LogInDetails() {
  const { user, dataUid } = useAuth();
  const appUsers = useAppUsers();
  const { households } = useMyHouseholds();
  const { scopeUserId, permission, pageTitle, isOwnScope } = useSharedScope("login_details");
  const { mine: pageShares } = usePageShares("login_details");

  const [config, setConfig] = useState<PasswordVaultConfig | null>(null);
  const [configLoading, setConfigLoading] = useState(true);
  const [sessionChecked, setSessionChecked] = useState(false);
  const [privateKey, setPrivateKey] = useState<CryptoKey | null>(null);
  const [sessionExpiresAt, setSessionExpiresAt] = useState<number | null>(null);
  const [authMethod, setAuthMethod] = useState<VaultAuthMethod>("biometric");
  const [nowTick, setNowTick] = useState(() => Date.now());

  const [sourceDocs, setSourceDocs] = useState<EncryptedCredentialDoc[]>([]);
  const [individualDocs, setIndividualDocs] = useState<EncryptedCredentialDoc[]>([]);
  const [credentials, setCredentials] = useState<VaultCredential[]>([]);
  const [loading, setLoading] = useState(false);

  const [viewFilter, setViewFilter] = useState<VaultViewFilter>("all");
  const [category, setCategory] = useState("All");
  const [search, setSearch] = useState("");

  // Login add/edit dialog state
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editCredential, setEditCredential] = useState<VaultCredential | null>(null);
  const [form, setForm] = useState<PlainCredential>({ ...EMPTY });
  const [formShare, setFormShare] = useState<ShareConfig>(DEFAULT_SHARE_CONFIG);
  const [formAllowEdit, setFormAllowEdit] = useState(false);
  const [fieldChoice, setFieldChoice] = useState("");
  const [customFieldLabel, setCustomFieldLabel] = useState("");
  const [visibleFormSecrets, setVisibleFormSecrets] = useState<Record<string, boolean>>({});
  const [saving, setSaving] = useState(false);

  // Dedicated Share Login dialog state
  const [shareCredential, setShareCredential] = useState<VaultCredential | null>(null);
  const [shareDraft, setShareDraft] = useState<ShareConfig>(DEFAULT_SHARE_CONFIG);
  const [shareAllowEdit, setShareAllowEdit] = useState(false);
  const [savingShare, setSavingShare] = useState(false);

  // Delete login confirmation
  const [deletingCredential, setDeletingCredential] = useState<VaultCredential | null>(null);
  const [deletingBusy, setDeletingBusy] = useState(false);

  // Secure files upload dialog trigger
  const [uploadFileOpen, setUploadFileOpen] = useState(false);

  // Quick Biometric ID enrollment dialog (for users who unlocked with PIN)
  const [bioDialogOpen, setBioDialogOpen] = useState(false);
  const [bioPin, setBioPin] = useState("");
  const [bioEnrolling, setBioEnrolling] = useState(false);

  // 1Password Connect state
  const [syncing, setSyncing] = useState(false);
  const [opConfigured, setOpConfigured] = useState(false);
  const syncRanRef = useRef(false);

  const unlocked = !!privateKey;
  const ownerId = scopeUserId || dataUid;
  const biometricsAvailable = passwordVaultBiometricsAvailable();
  const biometricsEnabled = !!config?.biometric;

  const {
    files: secureFiles,
    loading: filesLoading,
    uploadSecureFile,
    decryptFileBlob,
    updateSecureFile,
    deleteSecureFile,
  } = useSecureFiles(unlocked && isOwnScope ? dataUid : null, privateKey, households);

  const userName = useCallback(
    (uid: string) => appUsers.find((u) => u.id === uid)?.name || "Another user",
    [appUsers],
  );

  const householdName = useCallback(
    (hid: string | null) => households.find((h) => h.id === hid)?.name || "Household",
    [households],
  );

  // Subscribe to vault config
  useEffect(() => {
    if (!dataUid) {
      setConfig(null);
      setConfigLoading(false);
      return;
    }
    return onSnapshot(
      doc(db, "users", dataUid, "vault", "config"),
      (snapshot) => {
        setConfig(snapshot.exists() ? (snapshot.data() as PasswordVaultConfig) : null);
        setConfigLoading(false);
      },
      () => {
        setConfig(null);
        setConfigLoading(false);
      },
    );
  }, [dataUid]);

  // Restore valid 24-hour vault session on mount / user switch
  useEffect(() => {
    if (!dataUid) {
      setPrivateKey(null);
      setSessionExpiresAt(null);
      setSessionChecked(true);
      return;
    }
    let cancelled = false;
    setSessionChecked(false);
    void getVaultSession(dataUid).then((session) => {
      if (cancelled) return;
      if (session) {
        setPrivateKey(session.privateKey);
        setSessionExpiresAt(session.expiresAt);
        setAuthMethod(session.authMethod);
      } else {
        setPrivateKey(null);
        setSessionExpiresAt(null);
      }
      setSessionChecked(true);
    });
    return () => {
      cancelled = true;
    };
  }, [dataUid]);

  const lockVault = useCallback(
    async (notify = false) => {
      if (dataUid) await clearVaultSession(dataUid);
      setPrivateKey(null);
      setSessionExpiresAt(null);
      syncRanRef.current = false;
      if (notify) toast.success("Secure Files locked");
    },
    [dataUid],
  );

  // Enforce strict 24-hour expiration timer and keep countdown label accurate
  useEffect(() => {
    if (!unlocked || !sessionExpiresAt) {
      syncRanRef.current = false;
      return;
    }
    const remaining = sessionExpiresAt - Date.now();
    if (remaining <= 0) {
      void lockVault(false);
      return;
    }
    const expireTimer = window.setTimeout(() => {
      void lockVault(false);
      toast.message("Your 24-hour Secure Files session ended. Verify Biometric ID to reopen.");
    }, remaining);
    const tickTimer = window.setInterval(() => {
      setNowTick(Date.now());
      if (Date.now() >= sessionExpiresAt) {
        void lockVault(false);
      }
    }, 30_000);
    return () => {
      window.clearTimeout(expireTimer);
      window.clearInterval(tickTimer);
    };
  }, [lockVault, sessionExpiresAt, unlocked]);

  const handleUnlock = useCallback(
    async (
      key: CryptoKey,
      method: VaultAuthMethod,
      updatedConfig?: PasswordVaultConfig,
    ) => {
      if (!dataUid) return;
      if (updatedConfig) {
        await setDoc(
          doc(db, "users", dataUid, "vault", "config"),
          { ...updatedConfig, updatedAt: serverTimestamp() },
          { merge: true },
        );
        setConfig(updatedConfig);
      }
      const session = await setVaultSession(dataUid, key, method);
      setPrivateKey(session.privateKey);
      setSessionExpiresAt(session.expiresAt);
      setAuthMethod(session.authMethod);
      setNowTick(Date.now());
    },
    [dataUid],
  );

  const handleSetup = useCallback(
    async (
      nextConfig: PasswordVaultConfig,
      publicProfile: VaultPublicKey,
      key: CryptoKey,
      method: VaultAuthMethod,
    ) => {
      if (!dataUid) return;
      await Promise.all([
        setDoc(doc(db, "users", dataUid, "vault", "config"), {
          ...nextConfig,
          updatedAt: serverTimestamp(),
        }),
        setDoc(doc(db, "vaultPublicKeys", dataUid), {
          ...publicProfile,
          ownerId: dataUid,
          updatedAt: serverTimestamp(),
        }),
      ]);
      setConfig(nextConfig);
      await handleUnlock(key, method);
    },
    [dataUid, handleUnlock],
  );

  // Subscribe to owner's credentials
  useEffect(() => {
    if (!unlocked || !ownerId) {
      setSourceDocs([]);
      return;
    }
    setLoading(true);
    return onSnapshot(
      collection(db, "users", ownerId, "credentials"),
      (snapshot) => {
        setSourceDocs(snapshot.docs.map(toEncryptedDoc));
        setLoading(false);
      },
      (error) => {
        setLoading(false);
        toast.error(
          error.code === "permission-denied"
            ? "You no longer have access to this vault"
            : "Could not load encrypted logins",
        );
      },
    );
  }, [ownerId, unlocked]);

  // Subscribe to logins shared with me (both individual & household shares populate individualAccess)
  useEffect(() => {
    if (!unlocked || !dataUid || !isOwnScope) {
      setIndividualDocs([]);
      return;
    }
    const sharedQuery = query(
      collectionGroup(db, "credentials"),
      where("individualAccess", "array-contains", dataUid),
    );
    return onSnapshot(
      sharedQuery,
      (snapshot) => {
        setIndividualDocs(
          snapshot.docs.map(toEncryptedDoc).filter((item) => item.ownerId !== dataUid),
        );
      },
      () => setIndividualDocs([]),
    );
  }, [dataUid, isOwnScope, unlocked]);

  // Decrypt all visible logins
  useEffect(() => {
    if (!privateKey || !dataUid) {
      setCredentials([]);
      return;
    }
    let cancelled = false;
    const decryptAll = async () => {
      const combined = [...sourceDocs, ...individualDocs].filter(
        (item, index, all) =>
          all.findIndex((other) => `${other.ownerId}:${other.id}` === `${item.ownerId}:${item.id}`) ===
          index,
      );
      const decrypted = await Promise.all(
        combined.map(async (item) => {
          if (!item.encrypted || !item.cipher) return null;
          const wrappedKey = item.wrappedKeys?.[dataUid];
          if (!wrappedKey) return null;
          try {
            const result = await decryptCredential(item.cipher, wrappedKey, privateKey);
            return {
              ...result.credential,
              id: item.id,
              ownerId: item.ownerId,
              itemKey: result.itemKey,
              wrappedKeys: item.wrappedKeys || {},
              sharedWith: item.sharedWith || [],
              editors: item.editors || [],
              individualShares: item.individualShares || [],
              individualAccess: item.individualAccess || [],
              individualEditors: item.individualEditors || [],
              shareMode: item.shareMode || "private",
              sharedHouseholdId: item.sharedHouseholdId ?? null,
              onePasswordItemId: item.onePasswordItemId || null,
              onePasswordUpdatedAt: item.onePasswordUpdatedAt || null,
            } satisfies VaultCredential;
          } catch {
            return null;
          }
        }),
      );
      if (!cancelled) setCredentials(decrypted.filter(Boolean) as VaultCredential[]);
    };
    void decryptAll();
    return () => {
      cancelled = true;
    };
  }, [dataUid, individualDocs, privateKey, sourceDocs]);

  // Auto-encrypt any legacy unencrypted credentials on first unlock
  useEffect(() => {
    if (!privateKey || !dataUid) return;
    const legacy = sourceDocs.filter(
      (item) => item.ownerId === dataUid && !item.encrypted && item.legacy?.name && item.legacy?.password,
    );
    if (!legacy.length) return;
    void (async () => {
      const profile = await getDoc(doc(db, "vaultPublicKeys", dataUid));
      if (!profile.exists()) return;
      const publicKey = (profile.data() as VaultPublicKey).publicKey;
      await Promise.all(
        legacy.map(async (item) => {
          const encrypted = await encryptCredential(item.legacy as PlainCredential, dataUid, publicKey);
          await updateDoc(doc(db, "users", dataUid, "credentials", item.id), {
            ownerId: dataUid,
            ...encrypted,
            shareMode: "private",
            sharedHouseholdId: null,
            sharedWith: [],
            editors: [],
            individualShares: [],
            individualAccess: [],
            individualEditors: [],
            name: deleteField(),
            url: deleteField(),
            username: deleteField(),
            email: deleteField(),
            password: deleteField(),
            notes: deleteField(),
            category: deleteField(),
            updatedAt: serverTimestamp(),
          });
        }),
      );
      toast.success(`${legacy.length} existing login${legacy.length === 1 ? "" : "s"} encrypted`);
    })().catch(() => toast.error("Some existing logins could not be encrypted"));
  }, [dataUid, privateKey, sourceDocs]);

  // Keep pageShares & household member wrappedKeys synchronized when owner unlocks
  useEffect(() => {
    if (!dataUid || !privateKey || !isOwnScope || credentials.length === 0) return;
    let cancelled = false;
    void (async () => {
      const profiles = new Map<string, JsonWebKey>();
      const getPubKey = async (uid: string): Promise<JsonWebKey | null> => {
        if (profiles.has(uid)) return profiles.get(uid) ?? null;
        const snap = await getDoc(doc(db, "vaultPublicKeys", uid));
        if (!snap.exists()) return null;
        const key = (snap.data() as VaultPublicKey).publicKey;
        if (key) profiles.set(uid, key);
        return key ?? null;
      };

      for (const credential of credentials.filter((item) => item.ownerId === dataUid)) {
        if (cancelled) return;
        const grants = new Map<string, SharePermission>();
        const itemPerm: SharePermission =
          credential.individualEditors.length > 0 ? "edit" : "view";

        if (credential.shareMode === "household" && credential.sharedHouseholdId) {
          const hh = households.find((h) => h.id === credential.sharedHouseholdId);
          (hh?.memberIds || [])
            .filter((uid) => uid && uid !== dataUid)
            .forEach((uid) => grants.set(uid, itemPerm));
        } else {
          credential.individualShares.forEach((share) => grants.set(share.uid, share.permission));
        }
        pageShares.forEach((share) => {
          const current = grants.get(share.targetUid);
          grants.set(share.targetUid, current === "edit" || share.permission === "edit" ? "edit" : "view");
        });

        const wrappedKeys: Record<string, string> = {};
        if (credential.wrappedKeys[dataUid]) {
          wrappedKeys[dataUid] = credential.wrappedKeys[dataUid];
        }
        for (const [uid] of grants) {
          const publicKey = await getPubKey(uid);
          if (!publicKey) continue;
          wrappedKeys[uid] =
            credential.wrappedKeys[uid] || (await wrapCredentialKey(credential.itemKey, publicKey));
        }

        const sharedWith = [...grants.keys()].filter((uid) => !!wrappedKeys[uid]);
        const editors = [...grants.entries()]
          .filter(([uid, value]) => value === "edit" && !!wrappedKeys[uid])
          .map(([uid]) => uid);

        const itemRecipientUids =
          credential.shareMode === "household" && credential.sharedHouseholdId
            ? (households.find((h) => h.id === credential.sharedHouseholdId)?.memberIds || []).filter(
                (uid) => uid && uid !== dataUid,
              )
            : credential.individualShares.map((s) => s.uid);

        const individualAccess = Array.from(new Set(itemRecipientUids));
        const individualEditors =
          credential.shareMode === "household"
            ? itemPerm === "edit"
              ? individualAccess
              : []
            : credential.individualShares
                .filter((s) => s.permission === "edit")
                .map((s) => s.uid);

        const changed =
          JSON.stringify(wrappedKeys) !== JSON.stringify(credential.wrappedKeys) ||
          JSON.stringify([...credential.sharedWith].sort()) !== JSON.stringify([...sharedWith].sort()) ||
          JSON.stringify([...credential.editors].sort()) !== JSON.stringify([...editors].sort()) ||
          JSON.stringify([...credential.individualAccess].sort()) !==
            JSON.stringify([...individualAccess].sort()) ||
          JSON.stringify([...credential.individualEditors].sort()) !==
            JSON.stringify([...individualEditors].sort());

        if (changed) {
          await updateDoc(doc(db, "users", dataUid, "credentials", credential.id), {
            wrappedKeys,
            sharedWith,
            editors,
            individualAccess,
            individualEditors,
            updatedAt: serverTimestamp(),
          });
        }
      }
    })().catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [credentials, dataUid, households, isOwnScope, pageShares, privateKey]);

  const openAddLogin = () => {
    setEditCredential(null);
    setForm({
      ...EMPTY,
      fields: [newField("website"), newField("username"), newField("password")],
    });
    setFormShare(DEFAULT_SHARE_CONFIG);
    setFormAllowEdit(false);
    setFieldChoice("");
    setCustomFieldLabel("");
    setVisibleFormSecrets({});
    setDialogOpen(true);
  };

  const openEditLogin = (credential: VaultCredential) => {
    setEditCredential(credential);
    setForm({
      name: credential.name,
      url: credential.url || "",
      username: credential.username || "",
      email: credential.email || "",
      password: credential.password,
      fields: credentialFields(credential),
      notes: credential.notes || "",
      category: credential.category || "",
    });
    setFormShare({
      shareMode: credential.shareMode,
      sharedHouseholdId: credential.sharedHouseholdId,
      sharedWithUids: credential.individualShares.map((s) => s.uid),
    });
    setFormAllowEdit(credential.individualEditors.length > 0);
    setFieldChoice("");
    setCustomFieldLabel("");
    setVisibleFormSecrets({});
    setDialogOpen(true);
  };

  const openShareLogin = (credential: VaultCredential) => {
    setShareCredential(credential);
    setShareDraft({
      shareMode: credential.shareMode,
      sharedHouseholdId: credential.sharedHouseholdId,
      sharedWithUids: credential.individualShares.map((s) => s.uid),
    });
    setShareAllowEdit(credential.individualEditors.length > 0);
  };

  const addField = (type: CredentialFieldType, label?: string) => {
    setForm((current) => ({
      ...current,
      fields: [...(current.fields || []), newField(type, label)],
    }));
    setFieldChoice("");
    setCustomFieldLabel("");
  };

  const updateField = (id: string, patch: Partial<CredentialField>) => {
    setForm((current) => ({
      ...current,
      fields: (current.fields || []).map((field) =>
        field.id === id ? { ...field, ...patch } : field,
      ),
    }));
  };

  const removeField = (id: string) => {
    setForm((current) => ({
      ...current,
      fields: (current.fields || []).filter((field) => field.id !== id),
    }));
  };

  const applyLoginSharing = async (
    credential: VaultCredential,
    cleanedPlain: PlainCredential,
    share: ShareConfig,
    allowEdit: boolean,
  ): Promise<{ missingVaultUids: string[]; rekeyed: boolean }> => {
    if (!dataUid || credential.ownerId !== dataUid) {
      throw new Error("Only the owner can change sharing for this login");
    }

    const itemRecipients = resolveShareRecipientUids(share, dataUid, households);
    const pageShareUids = pageShares.map((s) => s.targetUid);
    const allDesiredRecipients = Array.from(new Set([...itemRecipients, ...pageShareUids]));
    const { publicKeys, missingVaultUids } = await fetchVaultPublicKeys(dataUid, allDesiredRecipients);

    const allowedSet = new Set([dataUid, ...allDesiredRecipients]);
    const previousRecipients = Object.keys(credential.wrappedKeys).filter((uid) => uid !== dataUid);
    const revokedAny = previousRecipients.some((uid) => !allowedSet.has(uid));

    const itemPerm: SharePermission = allowEdit ? "edit" : "view";
    const individualShares: IndividualShare[] =
      share.shareMode === "selected"
        ? itemRecipients.map((uid) => ({ uid, permission: itemPerm }))
        : [];
    const individualAccess = itemRecipients;
    const individualEditors = allowEdit ? itemRecipients : [];
    const sharedHouseholdId = share.shareMode === "household" ? share.sharedHouseholdId : null;

    const grants = new Map<string, SharePermission>();
    itemRecipients.forEach((uid) => grants.set(uid, itemPerm));
    pageShares.forEach((s) => {
      const existing = grants.get(s.targetUid);
      grants.set(s.targetUid, existing === "edit" || s.permission === "edit" ? "edit" : "view");
    });

    if (revokedAny) {
      // Rotate to a fresh 256-bit itemKey so revoked users cannot decrypt updated credentials
      const rekeyedBundle = await rekeyCredential(cleanedPlain, publicKeys);
      const sharedWith = [...grants.keys()].filter((uid) => !!rekeyedBundle.wrappedKeys[uid]);
      const editors = [...grants.entries()]
        .filter(([uid, perm]) => perm === "edit" && !!rekeyedBundle.wrappedKeys[uid])
        .map(([uid]) => uid);

      await updateDoc(doc(db, "users", dataUid, "credentials", credential.id), {
        cipher: rekeyedBundle.cipher,
        wrappedKeys: rekeyedBundle.wrappedKeys,
        shareMode: share.shareMode,
        sharedHouseholdId,
        sharedWith,
        editors,
        individualShares,
        individualAccess,
        individualEditors,
        updatedAt: serverTimestamp(),
      });
      return { missingVaultUids, rekeyed: true };
    }

    const wrappedKeys: Record<string, string> = {};
    if (credential.wrappedKeys[dataUid]) {
      wrappedKeys[dataUid] = credential.wrappedKeys[dataUid];
    } else {
      wrappedKeys[dataUid] = await wrapCredentialKey(credential.itemKey, publicKeys[dataUid]);
    }
    for (const uid of allDesiredRecipients) {
      if (credential.wrappedKeys[uid]) {
        wrappedKeys[uid] = credential.wrappedKeys[uid];
      } else if (publicKeys[uid]) {
        wrappedKeys[uid] = await wrapCredentialKey(credential.itemKey, publicKeys[uid]);
      }
    }

    const sharedWith = [...grants.keys()].filter((uid) => !!wrappedKeys[uid]);
    const editors = [...grants.entries()]
      .filter(([uid, perm]) => perm === "edit" && !!wrappedKeys[uid])
      .map(([uid]) => uid);

    await updateDoc(doc(db, "users", dataUid, "credentials", credential.id), {
      cipher: await encryptCredentialWithItemKey(cleanedPlain, credential.itemKey),
      wrappedKeys,
      shareMode: share.shareMode,
      sharedHouseholdId,
      sharedWith,
      editors,
      individualShares,
      individualAccess,
      individualEditors,
      updatedAt: serverTimestamp(),
    });
    return { missingVaultUids, rekeyed: false };
  };

  const saveLogin = async () => {
    if (!dataUid || !form.name.trim()) return;
    const isOwnerOfEditing = !editCredential || editCredential.ownerId === dataUid;

    if (isOwnerOfEditing) {
      if (formShare.shareMode === "household" && !formShare.sharedHouseholdId) {
        toast.error("Choose a household or switch to Don't share.");
        return;
      }
      if (formShare.shareMode === "selected" && formShare.sharedWithUids.length === 0) {
        toast.error("Select at least one person or switch to Don't share.");
        return;
      }
    }

    setSaving(true);
    const fields = (form.fields || [])
      .filter((field) =>
        field.label.trim() && (secretField(field.type) ? field.value.length > 0 : field.value.trim()),
      )
      .map((field) => ({
        ...field,
        label: field.label.trim(),
        value: secretField(field.type) ? field.value : field.value.trim(),
      }));
    const firstValue = (type: CredentialFieldType) =>
      fields.find((field) => field.type === type)?.value || "";
    const cleaned: PlainCredential = {
      name: form.name.trim(),
      fields,
      url: firstValue("website"),
      username: firstValue("username"),
      email: firstValue("email"),
      password: firstValue("password"),
      notes: form.notes?.trim() || "",
      category: form.category || "",
    };

    try {
      let targetOwnerId = dataUid;
      let targetId = editCredential?.id;
      let missingVaultUids: string[] = [];

      if (editCredential) {
        targetOwnerId = editCredential.ownerId;
        if (editCredential.ownerId === dataUid) {
          const result = await applyLoginSharing(
            editCredential,
            cleaned,
            formShare,
            formAllowEdit,
          );
          missingVaultUids = result.missingVaultUids;
        } else {
          await updateDoc(
            doc(db, "users", editCredential.ownerId, "credentials", editCredential.id),
            {
              cipher: await encryptCredentialWithItemKey(cleaned, editCredential.itemKey),
              updatedAt: serverTimestamp(),
            },
          );
        }
      } else {
        const itemRecipients = resolveShareRecipientUids(formShare, dataUid, households);
        const pageShareUids = pageShares.map((s) => s.targetUid);
        const allRecipients = Array.from(new Set([...itemRecipients, ...pageShareUids]));
        const fetched = await fetchVaultPublicKeys(dataUid, allRecipients);
        missingVaultUids = fetched.missingVaultUids;

        const bundle = await rekeyCredential(cleaned, fetched.publicKeys);
        const itemPerm: SharePermission = formAllowEdit ? "edit" : "view";
        const individualShares: IndividualShare[] =
          formShare.shareMode === "selected"
            ? itemRecipients.map((uid) => ({ uid, permission: itemPerm }))
            : [];
        const grants = new Map<string, SharePermission>();
        itemRecipients.forEach((uid) => grants.set(uid, itemPerm));
        pageShares.forEach((s) => {
          const existing = grants.get(s.targetUid);
          grants.set(s.targetUid, existing === "edit" || s.permission === "edit" ? "edit" : "view");
        });

        const sharedWith = [...grants.keys()].filter((uid) => !!bundle.wrappedKeys[uid]);
        const editors = [...grants.entries()]
          .filter(([uid, perm]) => perm === "edit" && !!bundle.wrappedKeys[uid])
          .map(([uid]) => uid);

        const ref = await addDoc(collection(db, "users", dataUid, "credentials"), {
          ownerId: dataUid,
          encrypted: true,
          cipher: bundle.cipher,
          wrappedKeys: bundle.wrappedKeys,
          shareMode: formShare.shareMode,
          sharedHouseholdId:
            formShare.shareMode === "household" ? formShare.sharedHouseholdId : null,
          sharedWith,
          editors,
          individualShares,
          individualAccess: itemRecipients,
          individualEditors: formAllowEdit ? itemRecipients : [],
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        targetId = ref.id;
      }

      setDialogOpen(false);
      if (missingVaultUids.length > 0) {
        toast.success(
          `Saved securely. ${missingVaultUids.map(userName).join(", ")} will gain access once they open Secure Files.`,
        );
      } else {
        toast.success(editCredential ? "Login updated securely" : "Login saved securely");
      }

      if (isOwnScope && opConfigured && targetId) {
        try {
          const pushed = await upsertOnePasswordLogin(
            credentialToOnePasswordLogin({
              onePasswordItemId: editCredential?.onePasswordItemId,
              name: cleaned.name,
              username: cleaned.username || cleaned.email,
              password: cleaned.password,
              url: cleaned.url,
              notes: cleaned.notes,
              category: cleaned.category,
            }),
          );
          if (pushed.login.id) {
            await updateDoc(doc(db, "users", targetOwnerId, "credentials", targetId), {
              onePasswordItemId: pushed.login.id,
              onePasswordUpdatedAt: pushed.login.updatedAt || new Date().toISOString(),
            });
          }
        } catch (error) {
          toast.error(
            error instanceof Error
              ? `Saved locally, but 1Password sync failed: ${error.message}`
              : "Saved locally, but 1Password sync failed",
          );
        }
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not save this login");
    } finally {
      setSaving(false);
    }
  };

  const saveShareLogin = async () => {
    if (!shareCredential) return;
    if (shareDraft.shareMode === "household" && !shareDraft.sharedHouseholdId) {
      toast.error("Choose a household or switch to Don't share.");
      return;
    }
    if (shareDraft.shareMode === "selected" && shareDraft.sharedWithUids.length === 0) {
      toast.error("Select at least one person or switch to Don't share.");
      return;
    }
    setSavingShare(true);
    try {
      const plain: PlainCredential = {
        name: shareCredential.name,
        url: shareCredential.url,
        username: shareCredential.username,
        email: shareCredential.email,
        password: shareCredential.password,
        fields: credentialFields(shareCredential),
        notes: shareCredential.notes,
        category: shareCredential.category,
      };
      const { missingVaultUids, rekeyed } = await applyLoginSharing(
        shareCredential,
        plain,
        shareDraft,
        shareAllowEdit,
      );
      setShareCredential(null);
      if (missingVaultUids.length > 0) {
        toast.success(
          `Sharing updated. ${missingVaultUids.map(userName).join(", ")} will gain access once they open Secure Files.`,
        );
      } else if (rekeyed) {
        toast.success("Sharing updated and re-encrypted with a fresh key");
      } else {
        toast.success("Login sharing updated");
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not update sharing");
    } finally {
      setSavingShare(false);
    }
  };

  const confirmDeleteLogin = async () => {
    if (!deletingCredential) return;
    setDeletingBusy(true);
    try {
      await deleteDoc(
        doc(db, "users", deletingCredential.ownerId, "credentials", deletingCredential.id),
      );
      if (isOwnScope && opConfigured && deletingCredential.onePasswordItemId) {
        await deleteOnePasswordLogin(deletingCredential.onePasswordItemId).catch(() => {});
      }
      setDeletingCredential(null);
      toast.success("Login deleted");
    } catch {
      toast.error("Could not delete this login");
    } finally {
      setDeletingBusy(false);
    }
  };

  const handleEnableBiometricsNow = async () => {
    if (!dataUid || !config || bioPin.length !== 4) return;
    setBioEnrolling(true);
    try {
      const next = await enableVaultBiometricsWithPin(
        bioPin,
        config,
        dataUid,
        user?.displayName || user?.email || "Hardy Hub",
      );
      await setDoc(
        doc(db, "users", dataUid, "vault", "config"),
        { ...next, updatedAt: serverTimestamp() },
        { merge: true },
      );
      setConfig(next);
      setBioPin("");
      setBioDialogOpen(false);
      toast.success("Biometric ID enabled for Secure Files");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not enable Biometric ID");
    } finally {
      setBioEnrolling(false);
    }
  };

  const syncWithOnePassword = useCallback(
    async (silent = false) => {
      if (!dataUid || !isOwnScope || !privateKey) return;
      setSyncing(true);
      try {
        const settings = await getOnePasswordSettings();
        setOpConfigured(!!settings.configured && settings.enabled !== false);
        if (!settings.configured || settings.enabled === false) {
          if (!silent) {
            toast.message(
              settings.configured
                ? "1Password sync is turned off in Settings"
                : "Connect 1Password in Settings to keep logins in sync",
            );
          }
          return;
        }

        const profile = await getDoc(doc(db, "vaultPublicKeys", dataUid));
        if (!profile.exists()) throw new Error("Your vault key is missing");
        const publicKey = (profile.data() as VaultPublicKey).publicKey;

        const { logins: remote } = await listOnePasswordLogins();
        const localOwned = credentials.filter((c) => c.ownerId === dataUid);
        const byOpId = new Map(
          localOwned
            .filter((c) => c.onePasswordItemId)
            .map((c) => [c.onePasswordItemId as string, c]),
        );
        const remoteIds = new Set(remote.map((r) => r.id).filter(Boolean) as string[]);

        let pulled = 0;
        let pushed = 0;
        let updated = 0;

        for (const item of remote) {
          if (!item.id) continue;
          const local = byOpId.get(item.id);
          const plain = onePasswordLoginToCredential(item);
          if (!local) {
            const encrypted = await encryptCredential(plain, dataUid, publicKey);
            await addDoc(collection(db, "users", dataUid, "credentials"), {
              ownerId: dataUid,
              ...encrypted,
              shareMode: "private",
              sharedHouseholdId: null,
              onePasswordItemId: item.id,
              onePasswordUpdatedAt: item.updatedAt || new Date().toISOString(),
              sharedWith: [],
              editors: [],
              individualShares: [],
              individualAccess: [],
              individualEditors: [],
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
            pulled += 1;
            continue;
          }
          if (
            !sameLoginContent(
              {
                name: local.name,
                username: local.username || local.email,
                password: local.password,
                url: local.url,
                notes: local.notes,
              },
              item,
            )
          ) {
            const remoteMs = item.updatedAt ? Date.parse(item.updatedAt) : 0;
            const syncedMs = local.onePasswordUpdatedAt ? Date.parse(local.onePasswordUpdatedAt) : 0;
            if (remoteMs > syncedMs) {
              await updateDoc(doc(db, "users", dataUid, "credentials", local.id), {
                cipher: await encryptCredentialWithItemKey(plain, local.itemKey),
                onePasswordUpdatedAt: item.updatedAt || new Date().toISOString(),
                updatedAt: serverTimestamp(),
              });
              updated += 1;
            } else {
              const res = await upsertOnePasswordLogin(
                credentialToOnePasswordLogin({
                  onePasswordItemId: local.onePasswordItemId,
                  name: local.name,
                  username: local.username || local.email,
                  password: local.password,
                  url: local.url,
                  notes: local.notes,
                  category: local.category,
                }),
              );
              await updateDoc(doc(db, "users", dataUid, "credentials", local.id), {
                onePasswordUpdatedAt: res.login.updatedAt || new Date().toISOString(),
              });
              updated += 1;
            }
          }
        }

        for (const local of localOwned) {
          if (local.onePasswordItemId && remoteIds.has(local.onePasswordItemId)) continue;
          const res = await upsertOnePasswordLogin(
            credentialToOnePasswordLogin({
              name: local.name,
              username: local.username || local.email,
              password: local.password,
              url: local.url,
              notes: local.notes,
              category: local.category,
            }),
          );
          if (res.login.id) {
            await updateDoc(doc(db, "users", dataUid, "credentials", local.id), {
              onePasswordItemId: res.login.id,
              onePasswordUpdatedAt: res.login.updatedAt || new Date().toISOString(),
            });
            pushed += 1;
          }
        }

        if (!silent) {
          const parts = [
            pulled ? `${pulled} pulled` : "",
            pushed ? `${pushed} pushed` : "",
            updated ? `${updated} updated` : "",
          ].filter(Boolean);
          toast.success(
            parts.length ? `1Password synced: ${parts.join(", ")}` : "1Password is up to date",
          );
        }
      } catch (error) {
        if (!silent) {
          toast.error(error instanceof Error ? error.message : "1Password sync failed");
        }
      } finally {
        setSyncing(false);
      }
    },
    [credentials, dataUid, isOwnScope, privateKey],
  );

  useEffect(() => {
    if (!unlocked || !isOwnScope || loading || syncRanRef.current) return;
    syncRanRef.current = true;
    void syncWithOnePassword(true);
  }, [unlocked, isOwnScope, loading, syncWithOnePassword]);

  const filteredCredentials = useMemo(() => {
    const queryText = search.trim().toLowerCase();
    return credentials.filter((item) => {
      if (category !== "All" && (item.category || "Other") !== category) return false;
      if (!queryText) return true;
      return [
        item.name,
        item.url,
        item.username,
        item.email,
        item.category,
        item.notes,
        ...credentialFields(item)
          .filter((field) => !secretField(field.type))
          .map((field) => field.value),
      ]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(queryText));
    });
  }, [category, credentials, search]);

  const usedLoginCategories = useMemo(() => {
    const set = new Set(credentials.map((c) => c.category || "Other"));
    return ["All", ...CATEGORIES.filter((c) => set.has(c))];
  }, [credentials]);

  const sharedWithMeCount = useMemo(() => {
    const sharedLogins = credentials.filter((c) => c.ownerId !== dataUid).length;
    const sharedFiles = secureFiles.filter((f) => f.ownerId !== dataUid).length;
    return sharedLogins + sharedFiles;
  }, [credentials, secureFiles, dataUid]);

  const canAdd = isOwnScope || permission === "edit";
  const remainingLabel = sessionExpiresAt
    ? formatRemainingVaultTime(sessionExpiresAt, nowTick)
    : "24h";

  const showLoginsSection = viewFilter === "all" || viewFilter === "logins";
  const showFilesSection = isOwnScope && (viewFilter === "all" || viewFilter === "files");

  return (
    <FeaturePageShell
      title={pageTitle}
      subtitle="Biometric-protected logins, passwords, files, and photos"
      sharePage={unlocked && isOwnScope ? "login_details" : undefined}
    >
      {configLoading || !sessionChecked ? (
        <div className="rounded-xl border border-foreground/20 bg-card p-8 text-center text-sm text-foreground/75 shadow-card">
          Checking your Secure Files vault…
        </div>
      ) : !unlocked ? (
        dataUid ? (
          <PasswordVaultGate
            userId={dataUid}
            displayName={user?.displayName || user?.email || "Hardy Hub"}
            config={config}
            onUnlock={handleUnlock}
            onSetup={handleSetup}
          />
        ) : null
      ) : (
        <div className="space-y-4">
          {/* Vault status & quick actions band */}
          <div className="overflow-hidden rounded-xl border border-foreground/20 bg-card shadow-card">
            <div
              className="band flex flex-wrap items-center justify-between gap-3 px-4 py-3.5 text-white"
              style={{ background: JEWEL.ink }}
            >
              <div className="flex min-w-0 items-center gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-white/15 text-white">
                  {authMethod === "biometric" ? (
                    <Fingerprint className="h-5 w-5" />
                  ) : (
                    <ShieldCheck className="h-5 w-5" />
                  )}
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-bold text-white">
                    {authMethod === "biometric"
                      ? "Unlocked with Biometric ID"
                      : "Unlocked with recovery passcode"}
                  </p>
                  <p className="text-[11px] text-white/80">
                    Locks automatically in {remainingLabel}. Encrypted end to end on this device.
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {!biometricsEnabled && biometricsAvailable && (
                  <Button
                    type="button"
                    size="sm"
                    variant="gold"
                    onClick={() => setBioDialogOpen(true)}
                  >
                    <Fingerprint />
                    Enable Biometric ID
                  </Button>
                )}
                {isOwnScope && opConfigured && (
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    disabled={syncing}
                    onClick={() => void syncWithOnePassword(false)}
                  >
                    <RefreshCw className={syncing ? "animate-spin" : ""} />
                    {syncing ? "Syncing…" : "1Password"}
                  </Button>
                )}
                <Button
                  type="button"
                  size="sm"
                  variant="destructive"
                  onClick={() => void lockVault(true)}
                >
                  <LockKeyhole />
                  Lock now
                </Button>
              </div>
            </div>

            {canAdd && (
              <div className="flex flex-wrap items-center gap-2 p-3.5">
                <Button
                  type="button"
                  className="min-h-[44px] flex-1 sm:flex-none"
                  onClick={openAddLogin}
                >
                  <KeyRound />
                  Add Login
                </Button>
                {isOwnScope && (
                  <Button
                    type="button"
                    variant="gold"
                    className="min-h-[44px] flex-1 sm:flex-none"
                    onClick={() => setUploadFileOpen(true)}
                  >
                    <Upload />
                    Add File or Photo
                  </Button>
                )}
              </div>
            )}
          </div>

          {/* 3 Solid Jewel Stat Blocks */}
          <div className="grid grid-cols-3 gap-2.5">
            <div
              className="btn-edge rounded-xl px-3.5 py-3 text-white shadow-card"
              style={{ background: JEWEL.aubergine }}
            >
              <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-white/80">
                Logins
              </p>
              <p className="mt-1 font-display text-2xl font-bold tabular-nums text-white">
                {credentials.length}
              </p>
            </div>
            <div
              className="btn-edge rounded-xl px-3.5 py-3 text-white shadow-card"
              style={{ background: JEWEL.petrol }}
            >
              <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-white/80">
                Files & Photos
              </p>
              <p className="mt-1 font-display text-2xl font-bold tabular-nums text-white">
                {secureFiles.length}
              </p>
            </div>
            <div
              className="btn-edge rounded-xl px-3.5 py-3 text-white shadow-card"
              style={{ background: JEWEL.forest }}
            >
              <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-white/80">
                Shared with me
              </p>
              <p className="mt-1 font-display text-2xl font-bold tabular-nums text-white">
                {sharedWithMeCount}
              </p>
            </div>
          </div>

          {/* Filter switcher & unified search */}
          <div className="space-y-2.5 rounded-xl border border-foreground/20 bg-card p-3.5 shadow-card">
            {isOwnScope && (
              <div className="grid grid-cols-3 gap-1.5" style={{ ["--sec" as string]: JEWEL.ink }}>
                {(
                  [
                    { id: "all", label: "Everything", icon: ShieldCheck },
                    { id: "logins", label: "Logins", icon: KeyRound },
                    { id: "files", label: "Files & Photos", icon: FileLock2 },
                  ] as const
                ).map((tab) => {
                  const Icon = tab.icon;
                  const active = viewFilter === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setViewFilter(tab.id)}
                      className={`flex min-h-[42px] items-center justify-center gap-1.5 rounded-md border px-2 py-2 text-xs font-bold transition-colors ${
                        active
                          ? "btn-edge border-[var(--sec)] bg-[var(--sec)] text-white"
                          : "border-foreground/20 bg-background text-foreground hover:border-[var(--sec)]"
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5 shrink-0" />
                      <span className="truncate">{tab.label}</span>
                    </button>
                  );
                })}
              </div>
            )}

            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-foreground/60" />
              <Input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search logins, websites, files, or notes…"
                className="h-11 rounded-lg border-foreground/20 bg-background pl-9 text-sm"
              />
            </div>
          </div>

          {/* Logins & Passwords section */}
          {showLoginsSection && (
            <section
              className="overflow-hidden rounded-xl border border-foreground/20 bg-card shadow-card"
              style={{ ["--sec" as string]: JEWEL.aubergine }}
            >
              <div
                className="band flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-white"
                style={{ background: JEWEL.aubergine }}
              >
                <div className="flex items-center gap-2.5">
                  <KeyRound className="h-4 w-4 shrink-0" />
                  <div>
                    <h2 className="font-display text-base font-bold leading-tight text-white">
                      Logins & Passwords
                    </h2>
                    <p className="text-[11px] text-white/80">
                      One-tap copy with 45-second password clipboard clear
                    </p>
                  </div>
                </div>
                <span className="rounded-md bg-white/15 px-2.5 py-1 text-xs font-bold tabular-nums text-white">
                  {credentials.length}
                </span>
              </div>

              <div className="space-y-3 p-4">
                {usedLoginCategories.length > 2 && (
                  <div className="flex flex-wrap gap-1.5">
                    {usedLoginCategories.map((item) => {
                      const active = category === item;
                      return (
                        <button
                          key={item}
                          type="button"
                          onClick={() => setCategory(item)}
                          className={`min-h-[36px] rounded-md border px-2.5 py-1 text-xs font-bold transition-colors ${
                            active
                              ? "btn-edge border-[var(--sec)] bg-[var(--sec)] text-white"
                              : "border-foreground/20 bg-background text-foreground hover:border-[var(--sec)]"
                          }`}
                        >
                          {item}
                        </button>
                      );
                    })}
                  </div>
                )}

                {loading && credentials.length === 0 ? (
                  <div className="rounded-lg border border-foreground/15 bg-background px-4 py-6 text-center text-xs text-foreground/75">
                    Decrypting your logins…
                  </div>
                ) : filteredCredentials.length === 0 ? (
                  <div className="overflow-hidden rounded-lg border border-foreground/20 bg-background">
                    <div className="px-4 py-3 text-white" style={{ background: JEWEL.slate }}>
                      <p className="text-xs font-bold uppercase tracking-[0.12em]">
                        {credentials.length === 0 ? "No logins saved yet" : "No matching logins"}
                      </p>
                    </div>
                    <div className="flex flex-col items-start gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                      <p className="text-xs leading-relaxed text-foreground/80">
                        {credentials.length === 0
                          ? "Store website logins, PINs, and recovery codes encrypted end to end. Share any item with your household or selected family members."
                          : "Try clearing your search or choosing another category."}
                      </p>
                      {credentials.length === 0 && canAdd && (
                        <Button type="button" size="sm" onClick={openAddLogin}>
                          <Plus />
                          Add first login
                        </Button>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    <AnimatePresence>
                      {filteredCredentials.map((credential) => {
                        const isOwner = credential.ownerId === dataUid;
                        const canEditItem =
                          isOwner ||
                          permission === "edit" ||
                          credential.individualEditors.includes(dataUid || "");
                        return (
                          <CredentialCard
                            key={`${credential.ownerId}:${credential.id}`}
                            credential={credential}
                            ownerName={isOwner ? undefined : userName(credential.ownerId)}
                            householdName={householdName(credential.sharedHouseholdId)}
                            canEdit={canEditItem}
                            canShare={isOwner}
                            canDelete={isOwner}
                            onEdit={() => openEditLogin(credential)}
                            onDelete={() => setDeletingCredential(credential)}
                            onShare={() => openShareLogin(credential)}
                          />
                        );
                      })}
                    </AnimatePresence>
                  </div>
                )}
              </div>
            </section>
          )}

          {/* Encrypted Files & Photos section */}
          {showFilesSection && dataUid && (
            <SecureFilesSection
              files={secureFiles}
              loading={filesLoading}
              dataUid={dataUid}
              households={households}
              appUsers={appUsers}
              search={search}
              uploadOpen={uploadFileOpen}
              onUploadOpenChange={setUploadFileOpen}
              onUpload={uploadSecureFile}
              onDecryptBlob={decryptFileBlob}
              onUpdate={updateSecureFile}
              onDelete={deleteSecureFile}
            />
          )}
        </div>
      )}

      {/* Add / Edit Login Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-h-[90vh] max-w-lg overflow-y-auto p-0">
          <div className="band px-5 py-4 text-white" style={{ background: JEWEL.aubergine }}>
            <DialogHeader className="text-left">
              <DialogTitle className="font-display text-lg font-bold text-white">
                {editCredential ? "Edit Login" : "Add a Login"}
              </DialogTitle>
              <DialogDescription className="text-xs text-white/80">
                Encrypted on your device with AES-256 before saving.
              </DialogDescription>
            </DialogHeader>
          </div>

          <div className="space-y-4 p-5">
            <div className="space-y-1.5">
              <Label className="text-[10px] font-bold uppercase tracking-[0.12em] text-foreground/70">
                Name *
              </Label>
              <Input
                value={form.name}
                onChange={(event) => setForm((value) => ({ ...value, name: event.target.value }))}
                placeholder="Tesco, Netflix, HMRC, Wi-Fi…"
                className="h-11 rounded-lg border-foreground/20"
              />
            </div>

            <div className="space-y-2.5">
              {(form.fields || []).map((field) => (
                <motion.div
                  layout
                  key={field.id}
                  className="rounded-lg border border-foreground/20 bg-background p-3"
                >
                  <div className="mb-1.5 flex items-center gap-2">
                    {field.type === "other" ? (
                      <Input
                        value={field.label}
                        onChange={(event) => updateField(field.id, { label: event.target.value })}
                        aria-label="Custom field name"
                        className="h-8 flex-1 rounded-md border-foreground/20 bg-card px-2 text-xs font-bold"
                      />
                    ) : (
                      <Label className="flex-1 text-[10px] font-bold uppercase tracking-[0.12em] text-foreground/75">
                        {field.label}
                      </Label>
                    )}
                    {field.type === "password" && (
                      <button
                        type="button"
                        onClick={() => {
                          updateField(field.id, { value: generateStrongPassword(20) });
                          setVisibleFormSecrets((current) => ({ ...current, [field.id]: true }));
                        }}
                        className="inline-flex h-7 items-center gap-1 rounded-md border border-foreground/20 bg-card px-2 text-[10px] font-bold text-foreground hover:border-foreground/40"
                      >
                        <Sparkles className="h-3 w-3" />
                        Generate
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => removeField(field.id)}
                      className="flex h-7 w-7 items-center justify-center rounded-md border border-foreground/15 text-foreground/65 hover:bg-destructive/10 hover:text-destructive"
                      aria-label={`Remove ${field.label}`}
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <div className="relative">
                    <Input
                      type={
                        secretField(field.type) && !visibleFormSecrets[field.id]
                          ? "password"
                          : field.type === "email"
                            ? "email"
                            : field.type === "phone"
                              ? "tel"
                              : field.type === "website"
                                ? "url"
                                : "text"
                      }
                      value={field.value}
                      onChange={(event) => updateField(field.id, { value: event.target.value })}
                      placeholder={`Enter ${field.label.toLowerCase()}`}
                      autoComplete={
                        field.type === "username" || field.type === "email" || field.type === "userId"
                          ? "username"
                          : field.type === "password"
                            ? "new-password"
                            : field.type === "website"
                              ? "url"
                              : "off"
                      }
                      className={`h-10 rounded-lg border-foreground/20 bg-card ${secretField(field.type) ? "pr-10 font-mono" : ""}`}
                    />
                    {secretField(field.type) && (
                      <button
                        type="button"
                        onClick={() =>
                          setVisibleFormSecrets((current) => ({
                            ...current,
                            [field.id]: !current[field.id],
                          }))
                        }
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-foreground/65"
                        aria-label={visibleFormSecrets[field.id] ? "Hide" : "Show"}
                      >
                        {visibleFormSecrets[field.id] ? (
                          <EyeOff className="h-4 w-4" />
                        ) : (
                          <Eye className="h-4 w-4" />
                        )}
                      </button>
                    )}
                  </div>
                </motion.div>
              ))}
            </div>

            <div className="rounded-lg border border-foreground/20 bg-background p-3">
              <Label className="mb-1.5 block text-[10px] font-bold uppercase tracking-[0.12em] text-foreground/70">
                Add another field
              </Label>
              <select
                value={fieldChoice}
                onChange={(event) => {
                  const type = event.target.value as CredentialFieldType | "";
                  setFieldChoice(type);
                  if (type && type !== "other") addField(type);
                }}
                className="h-10 w-full rounded-lg border border-foreground/20 bg-card px-3 text-sm text-foreground"
              >
                <option value="">Choose a field to add…</option>
                {FIELD_OPTIONS.map((option) => (
                  <option key={option.type} value={option.type}>
                    {option.label}
                  </option>
                ))}
              </select>
              {fieldChoice === "other" && (
                <div className="mt-2 flex gap-2">
                  <Input
                    value={customFieldLabel}
                    onChange={(event) => setCustomFieldLabel(event.target.value)}
                    placeholder="Field name, e.g. Security answer"
                    className="h-10 rounded-lg border-foreground/20 bg-card"
                  />
                  <Button
                    type="button"
                    size="sm"
                    disabled={!customFieldLabel.trim()}
                    onClick={() => addField("other", customFieldLabel.trim())}
                  >
                    <Plus />
                    Add
                  </Button>
                </div>
              )}
            </div>

            <div className="space-y-1.5" style={{ ["--sec" as string]: JEWEL.aubergine }}>
              <Label className="text-[10px] font-bold uppercase tracking-[0.12em] text-foreground/70">
                Category
              </Label>
              <div className="flex flex-wrap gap-1.5">
                {CATEGORIES.map((item) => {
                  const chosen = form.category === item;
                  return (
                    <button
                      key={item}
                      type="button"
                      onClick={() =>
                        setForm((value) => ({
                          ...value,
                          category: value.category === item ? "" : item,
                        }))
                      }
                      className={`min-h-[36px] rounded-md border px-2.5 py-1 text-xs font-bold transition-colors ${
                        chosen
                          ? "btn-edge border-[var(--sec)] bg-[var(--sec)] text-white"
                          : "border-foreground/20 bg-card text-foreground hover:border-[var(--sec)]"
                      }`}
                    >
                      {item}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-1.5">
              <Label className="text-[10px] font-bold uppercase tracking-[0.12em] text-foreground/70">
                Secure notes
              </Label>
              <Textarea
                value={form.notes}
                onChange={(event) => setForm((value) => ({ ...value, notes: event.target.value }))}
                placeholder="Recovery details, memorable answers, or account notes…"
                className="min-h-20 resize-y rounded-lg border-foreground/20"
              />
            </div>

            {(!editCredential || editCredential.ownerId === dataUid) && (
              <div className="space-y-2.5 border-t border-foreground/15 pt-3">
                <ShareSelector
                  value={formShare}
                  onChange={setFormShare}
                  households={households}
                  appUsers={appUsers}
                  currentUid={dataUid}
                  accentColor={JEWEL.aubergine}
                  label="Who can access this login"
                />
                {formShare.shareMode !== "private" && (
                  <label className="flex min-h-[42px] cursor-pointer items-center gap-2.5 rounded-lg border border-foreground/20 bg-background px-3 py-2 text-xs font-medium text-foreground">
                    <input
                      type="checkbox"
                      checked={formAllowEdit}
                      onChange={(e) => setFormAllowEdit(e.target.checked)}
                      className="h-4 w-4"
                    />
                    <span>Allow shared people to edit this login</span>
                  </label>
                )}
              </div>
            )}

            <div className="flex gap-2 pt-1">
              <Button
                type="button"
                variant="outline"
                className="min-h-[44px] flex-1"
                onClick={() => setDialogOpen(false)}
              >
                Cancel
              </Button>
              <Button
                type="button"
                className="min-h-[44px] flex-1"
                disabled={saving || !form.name.trim()}
                onClick={() => void saveLogin()}
              >
                <ShieldCheck />
                {saving ? "Encrypting…" : "Save securely"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Dedicated Share Login Dialog */}
      <Dialog open={!!shareCredential} onOpenChange={(open) => !open && setShareCredential(null)}>
        <DialogContent className="max-h-[90vh] max-w-lg overflow-y-auto p-0">
          <div className="band px-5 py-4 text-white" style={{ background: JEWEL.ink }}>
            <DialogHeader className="text-left">
              <DialogTitle className="font-display text-lg font-bold text-white">
                Share {shareCredential?.name}
              </DialogTitle>
              <DialogDescription className="text-xs text-white/80">
                Its encryption key is protected separately for each chosen person. Removing access rotates the encryption key automatically.
              </DialogDescription>
            </DialogHeader>
          </div>
          <div className="space-y-4 p-5">
            <ShareSelector
              value={shareDraft}
              onChange={setShareDraft}
              households={households}
              appUsers={appUsers}
              currentUid={dataUid}
              accentColor={JEWEL.aubergine}
              label="Share this login with"
            />
            {shareDraft.shareMode !== "private" && (
              <label className="flex min-h-[42px] cursor-pointer items-center gap-2.5 rounded-lg border border-foreground/20 bg-background px-3 py-2 text-xs font-medium text-foreground">
                <input
                  type="checkbox"
                  checked={shareAllowEdit}
                  onChange={(e) => setShareAllowEdit(e.target.checked)}
                  className="h-4 w-4"
                />
                <span>Allow shared people to edit this login</span>
              </label>
            )}
            <div className="flex gap-2 pt-1">
              <Button
                type="button"
                variant="outline"
                className="min-h-[44px] flex-1"
                disabled={savingShare}
                onClick={() => setShareCredential(null)}
              >
                Cancel
              </Button>
              <Button
                type="button"
                className="min-h-[44px] flex-1"
                disabled={savingShare}
                onClick={() => void saveShareLogin()}
              >
                <Share2 />
                {savingShare ? "Updating keys…" : "Save sharing"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Quick Enable Biometric ID Dialog */}
      <Dialog open={bioDialogOpen} onOpenChange={setBioDialogOpen}>
        <DialogContent className="max-w-sm p-0">
          <div className="band px-5 py-4 text-white" style={{ background: JEWEL.ink }}>
            <DialogHeader className="text-left">
              <DialogTitle className="font-display text-lg font-bold text-white">
                Enable Biometric ID
              </DialogTitle>
              <DialogDescription className="text-xs text-white/80">
                Confirm your 4-digit recovery passcode once to bind Face ID, Touch ID, or fingerprint unlock.
              </DialogDescription>
            </DialogHeader>
          </div>
          <div className="space-y-4 p-5">
            <div className="space-y-1.5">
              <Label className="text-[10px] font-bold uppercase tracking-[0.12em] text-foreground/70">
                Current 4-digit passcode
              </Label>
              <Input
                type="password"
                inputMode="numeric"
                pattern="[0-9]*"
                autoComplete="off"
                maxLength={4}
                value={bioPin}
                onChange={(e) => setBioPin(e.target.value.replace(/\D/g, "").slice(0, 4))}
                placeholder="••••"
                className="h-12 rounded-lg border-foreground/20 text-center text-2xl font-bold tracking-[0.5em]"
              />
            </div>
            <div className="flex gap-2">
              <Button
                type="button"
                variant="outline"
                className="min-h-[44px] flex-1"
                disabled={bioEnrolling}
                onClick={() => setBioDialogOpen(false)}
              >
                Cancel
              </Button>
              <Button
                type="button"
                className="min-h-[44px] flex-1"
                disabled={bioEnrolling || bioPin.length !== 4}
                onClick={() => void handleEnableBiometricsNow()}
              >
                <Fingerprint />
                {bioEnrolling ? "Enabling…" : "Enable now"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Delete Login Confirmation */}
      <AlertDialog
        open={!!deletingCredential}
        onOpenChange={(open) => !open && setDeletingCredential(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete {deletingCredential?.name}?</AlertDialogTitle>
            <AlertDialogDescription>
              This permanently removes this encrypted login for you and anyone it is shared with.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deletingBusy}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              disabled={deletingBusy}
              onClick={() => void confirmDeleteLogin()}
            >
              {deletingBusy ? "Deleting…" : "Delete login"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </FeaturePageShell>
  );
}
