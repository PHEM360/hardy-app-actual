import { useEffect, useMemo, useRef, useState } from "react";
import {
  Camera,
  Download,
  Eye,
  File as FileIcon,
  FileText,
  Home,
  Image as ImageIcon,
  Lock,
  Pencil,
  Share2,
  ShieldCheck,
  Trash2,
  Upload,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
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
import ShareSelector from "@/components/household/ShareSelector";
import { JEWEL } from "@/lib/brandPalette";
import { DEFAULT_SHARE_CONFIG, type ShareConfig } from "@/lib/documentSharing";
import {
  isSafeInlineImageMime,
  isSafeInlinePdfMime,
} from "@/lib/passwordVaultCrypto";
import {
  MAX_SECURE_FILE_BYTES,
  type VaultSecureFile,
} from "@/hooks/useSecureFiles";
import type { Household } from "@/hooks/useHouseholds";
import type { AppUser } from "@/hooks/useAppUsers";

const SECURE_FILE_CATEGORIES = [
  "ID & Passports",
  "Photos",
  "Banking",
  "Property",
  "Insurance",
  "Medical",
  "Tax & Legal",
  "Other",
] as const;

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function fileAccent(item: VaultSecureFile): string {
  if (isSafeInlineImageMime(item.mimeType)) return JEWEL.plum;
  if (isSafeInlinePdfMime(item.mimeType)) return JEWEL.burgundy;
  if (item.category === "ID & Passports") return JEWEL.cobalt;
  if (item.category === "Banking" || item.category === "Tax & Legal") return JEWEL.forest;
  return JEWEL.petrol;
}

interface SecureFilesSectionProps {
  files: VaultSecureFile[];
  loading: boolean;
  dataUid: string;
  households: Household[];
  appUsers: AppUser[];
  search: string;
  uploadOpen: boolean;
  onUploadOpenChange: (open: boolean) => void;
  onUpload: (args: {
    file: File;
    name: string;
    category?: string;
    notes?: string;
    share: ShareConfig;
  }) => Promise<{ missingVaultUids: string[] }>;
  onDecryptBlob: (item: VaultSecureFile) => Promise<Blob>;
  onUpdate: (
    item: VaultSecureFile,
    args: {
      name: string;
      category?: string;
      notes?: string;
      share: ShareConfig;
    },
  ) => Promise<{ missingVaultUids: string[]; rekeyed: boolean }>;
  onDelete: (item: VaultSecureFile) => Promise<void>;
}

export default function SecureFilesSection({
  files,
  loading,
  dataUid,
  households,
  appUsers,
  search,
  uploadOpen,
  onUploadOpenChange,
  onUpload,
  onDecryptBlob,
  onUpdate,
  onDelete,
}: SecureFilesSectionProps) {
  const [categoryFilter, setCategoryFilter] = useState<string>("All");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState<string>("ID & Passports");
  const [notes, setNotes] = useState("");
  const [share, setShare] = useState<ShareConfig>(DEFAULT_SHARE_CONFIG);
  const [uploading, setUploading] = useState(false);

  const [editingItem, setEditingItem] = useState<VaultSecureFile | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editCategory, setEditCategory] = useState("Other");
  const [editNotes, setEditNotes] = useState("");
  const [editShare, setEditShare] = useState<ShareConfig>(DEFAULT_SHARE_CONFIG);
  const [savingEdit, setSavingEdit] = useState(false);

  const [deletingItem, setDeletingItem] = useState<VaultSecureFile | null>(null);
  const [deletingBusy, setDeletingBusy] = useState(false);

  const [busyFileId, setBusyFileId] = useState<string | null>(null);
  const [previewItem, setPreviewItem] = useState<VaultSecureFile | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const photoInputRef = useRef<HTMLInputElement | null>(null);

  // Revoke any active object URL when preview closes or component unmounts.
  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const closePreview = () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl(null);
    setPreviewItem(null);
  };

  const userName = (uid: string) =>
    appUsers.find((u) => u.id === uid)?.name || "Another user";

  const householdName = (hid: string | null) =>
    households.find((h) => h.id === hid)?.name || "Household";

  const filteredFiles = useMemo(() => {
    const q = search.trim().toLowerCase();
    return files.filter((item) => {
      if (categoryFilter !== "All" && (item.category || "Other") !== categoryFilter) {
        return false;
      }
      if (!q) return true;
      return [item.name, item.fileName, item.category, item.notes]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q));
    });
  }, [files, search, categoryFilter]);

  const usedCategories = useMemo(() => {
    const set = new Set(files.map((f) => f.category || "Other"));
    return ["All", ...SECURE_FILE_CATEGORIES.filter((c) => set.has(c))];
  }, [files]);

  const resetUploadForm = () => {
    setSelectedFile(null);
    setTitle("");
    setCategory("ID & Passports");
    setNotes("");
    setShare(DEFAULT_SHARE_CONFIG);
  };

  const handleFilePicked = (file: File | null) => {
    if (!file) return;
    if (file.size > MAX_SECURE_FILE_BYTES) {
      toast.error("File is too large. Choose a file under 25 MB.");
      return;
    }
    setSelectedFile(file);
    if (!title.trim()) {
      setTitle(file.name.replace(/\.[^.]+$/, "") || file.name);
    }
    if (isSafeInlineImageMime(file.type)) {
      setCategory("Photos");
    }
  };

  const handleUploadSubmit = async () => {
    if (!selectedFile) {
      toast.error("Choose a file or photo first.");
      return;
    }
    if (share.shareMode === "household" && !share.sharedHouseholdId) {
      toast.error("Choose a household or switch to Don't share.");
      return;
    }
    if (share.shareMode === "selected" && share.sharedWithUids.length === 0) {
      toast.error("Select at least one person or switch to Don't share.");
      return;
    }

    setUploading(true);
    try {
      const { missingVaultUids } = await onUpload({
        file: selectedFile,
        name: title.trim() || selectedFile.name,
        category,
        notes,
        share,
      });
      resetUploadForm();
      onUploadOpenChange(false);
      if (missingVaultUids.length > 0) {
        const names = missingVaultUids.map(userName).join(", ");
        toast.success(
          `Encrypted and saved. ${names} will gain access once they open Secure Files.`,
        );
      } else {
        toast.success("Encrypted and saved to Secure Files");
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not encrypt and upload file");
    } finally {
      setUploading(false);
    }
  };

  const openEdit = (item: VaultSecureFile) => {
    setEditingItem(item);
    setEditTitle(item.name);
    setEditCategory(item.category || "Other");
    setEditNotes(item.notes || "");
    setEditShare({
      shareMode: item.shareMode,
      sharedHouseholdId: item.sharedHouseholdId,
      sharedWithUids: item.sharedWithUids,
    });
  };

  const handleSaveEdit = async () => {
    if (!editingItem) return;
    if (editShare.shareMode === "household" && !editShare.sharedHouseholdId) {
      toast.error("Choose a household or switch to Don't share.");
      return;
    }
    if (editShare.shareMode === "selected" && editShare.sharedWithUids.length === 0) {
      toast.error("Select at least one person or switch to Don't share.");
      return;
    }
    setSavingEdit(true);
    try {
      const { missingVaultUids, rekeyed } = await onUpdate(editingItem, {
        name: editTitle.trim() || editingItem.fileName,
        category: editCategory,
        notes: editNotes,
        share: editShare,
      });
      setEditingItem(null);
      if (missingVaultUids.length > 0) {
        const names = missingVaultUids.map(userName).join(", ");
        toast.success(
          `Updated. ${names} will gain access once they open Secure Files.`,
        );
      } else if (rekeyed) {
        toast.success("Updated and re-encrypted with a fresh security key");
      } else {
        toast.success("Secure file updated");
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not update file");
    } finally {
      setSavingEdit(false);
    }
  };

  const handlePreview = async (item: VaultSecureFile) => {
    setBusyFileId(item.id);
    try {
      const blob = await onDecryptBlob(item);
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      const url = URL.createObjectURL(blob);
      setPreviewUrl(url);
      setPreviewItem(item);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not decrypt file");
    } finally {
      setBusyFileId(null);
    }
  };

  const handleDownload = async (item: VaultSecureFile) => {
    setBusyFileId(item.id);
    try {
      const blob = await onDecryptBlob(item);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = item.fileName || item.name;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.setTimeout(() => URL.revokeObjectURL(url), 5000);
      toast.success(`Decrypted ${item.name}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not download file");
    } finally {
      setBusyFileId(null);
    }
  };

  const confirmDelete = async () => {
    if (!deletingItem) return;
    setDeletingBusy(true);
    try {
      await onDelete(deletingItem);
      setDeletingItem(null);
      toast.success("Secure file deleted");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not delete file");
    } finally {
      setDeletingBusy(false);
    }
  };

  const renderShareBadge = (item: VaultSecureFile) => {
    const isOwner = item.ownerId === dataUid;
    if (!isOwner) {
      return (
        <span
          className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-bold text-white"
          style={{ background: JEWEL.teal }}
        >
          <Users className="h-3 w-3" />
          Shared by {userName(item.ownerId)}
        </span>
      );
    }
    if (item.shareMode === "household") {
      return (
        <span
          className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-bold text-white"
          style={{ background: JEWEL.forest }}
        >
          <Home className="h-3 w-3" />
          {householdName(item.sharedHouseholdId)}
        </span>
      );
    }
    if (item.shareMode === "selected" && item.sharedWithUids.length > 0) {
      return (
        <span
          className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-bold text-white"
          style={{ background: JEWEL.cobalt }}
        >
          <Share2 className="h-3 w-3" />
          Shared ({item.sharedWithUids.length})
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

  return (
    <section
      className="overflow-hidden rounded-xl border border-foreground/20 bg-card shadow-card"
      style={{ ["--sec" as string]: JEWEL.petrol }}
    >
      <div
        className="band flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-white"
        style={{ background: JEWEL.petrol }}
      >
        <div className="flex items-center gap-2.5">
          <ShieldCheck className="h-4 w-4 shrink-0" />
          <div>
            <h2 className="font-display text-base font-bold leading-tight text-white">
              Encrypted Files & Photos
            </h2>
            <p className="text-[11px] text-white/80">
              Encrypted on your device before upload
            </p>
          </div>
        </div>
        <span className="rounded-md bg-white/15 px-2.5 py-1 text-xs font-bold tabular-nums text-white">
          {files.length}
        </span>
      </div>

      <div className="space-y-3 p-4">
        {usedCategories.length > 2 && (
          <div className="flex flex-wrap gap-1.5">
            {usedCategories.map((cat) => {
              const active = categoryFilter === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategoryFilter(cat)}
                  className={`min-h-[36px] rounded-md border px-2.5 py-1 text-xs font-bold transition-colors ${
                    active
                      ? "btn-edge border-[var(--sec)] bg-[var(--sec)] text-white"
                      : "border-foreground/20 bg-background text-foreground hover:border-[var(--sec)]"
                  }`}
                >
                  {cat}
                </button>
              );
            })}
          </div>
        )}

        {loading && files.length === 0 ? (
          <div className="rounded-lg border border-foreground/15 bg-background px-4 py-6 text-center text-xs text-foreground/75">
            Decrypting your files…
          </div>
        ) : filteredFiles.length === 0 ? (
          <div className="overflow-hidden rounded-lg border border-foreground/20 bg-background">
            <div className="px-4 py-3 text-white" style={{ background: JEWEL.slate }}>
              <p className="text-xs font-bold uppercase tracking-[0.12em]">
                {files.length === 0 ? "No encrypted files yet" : "No matching files"}
              </p>
            </div>
            <div className="flex flex-col items-start gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-xs leading-relaxed text-foreground/80">
                {files.length === 0
                  ? "Store passports, ID photos, insurance papers, and sensitive documents with zero-knowledge encryption."
                  : "Try clearing your search or choosing another category."}
              </p>
              {files.length === 0 && (
                <Button
                  type="button"
                  size="sm"
                  onClick={() => onUploadOpenChange(true)}
                >
                  <Upload />
                  Add file or photo
                </Button>
              )}
            </div>
          </div>
        ) : (
          <div className="space-y-2.5">
            {filteredFiles.map((item) => {
              const isOwner = item.ownerId === dataUid;
              const canInlinePreview =
                isSafeInlineImageMime(item.mimeType) || isSafeInlinePdfMime(item.mimeType);
              const accent = fileAccent(item);
              const busy = busyFileId === item.id;
              const Icon = isSafeInlineImageMime(item.mimeType)
                ? ImageIcon
                : isSafeInlinePdfMime(item.mimeType)
                  ? FileText
                  : FileIcon;

              return (
                <article
                  key={item.id}
                  className="overflow-hidden rounded-xl border border-foreground/20 bg-background shadow-card"
                  style={{ borderLeftWidth: 4, borderLeftColor: accent }}
                >
                  <div className="flex flex-col gap-3 p-3.5 sm:flex-row sm:items-center">
                    <div className="flex min-w-0 flex-1 items-start gap-3">
                      <span
                        className="btn-edge flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-white"
                        style={{ background: accent }}
                      >
                        <Icon className="h-5 w-5" />
                      </span>
                      <div className="min-w-0 flex-1 space-y-1">
                        <p className="truncate text-sm font-bold text-foreground">
                          {item.name}
                        </p>
                        <p className="truncate text-[11px] text-foreground/70">
                          {item.fileName} · {formatBytes(item.size)}
                        </p>
                        <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                          {renderShareBadge(item)}
                          {item.category && (
                            <span className="rounded-md border border-foreground/20 bg-card px-2 py-0.5 text-[10px] font-bold text-foreground/80">
                              {item.category}
                            </span>
                          )}
                        </div>
                        {item.notes && (
                          <p className="pt-1 text-xs leading-relaxed text-foreground/80">
                            {item.notes}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      {canInlinePreview && (
                        <Button
                          type="button"
                          size="sm"
                          disabled={busy}
                          onClick={() => void handlePreview(item)}
                        >
                          <Eye />
                          {busy ? "Decrypting…" : "View"}
                        </Button>
                      )}
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={busy}
                        onClick={() => void handleDownload(item)}
                      >
                        <Download />
                        {busy && !canInlinePreview ? "Decrypting…" : "Save"}
                      </Button>
                      {isOwner && (
                        <>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => openEdit(item)}
                          >
                            <Pencil />
                            Share / Edit
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="destructive"
                            aria-label={`Delete ${item.name}`}
                            onClick={() => setDeletingItem(item)}
                          >
                            <Trash2 />
                            Delete
                          </Button>
                        </>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

      {/* Upload encrypted file / photo dialog */}
      <Dialog
        open={uploadOpen}
        onOpenChange={(open) => {
          onUploadOpenChange(open);
          if (!open) resetUploadForm();
        }}
      >
        <DialogContent className="max-h-[90vh] max-w-lg overflow-y-auto p-0">
          <div className="band px-5 py-4 text-white" style={{ background: JEWEL.petrol }}>
            <DialogHeader className="text-left">
              <DialogTitle className="font-display text-lg font-bold text-white">
                Add Secure File or Photo
              </DialogTitle>
              <DialogDescription className="text-xs text-white/80">
                Encrypted on your device with AES-256 before upload. Maximum size is 25 MB.
              </DialogDescription>
            </DialogHeader>
          </div>

          <div className="space-y-4 p-5">
            <input
              ref={fileInputRef}
              type="file"
              className="hidden"
              onChange={(e) => {
                handleFilePicked(e.target.files?.[0] ?? null);
                e.target.value = "";
              }}
            />
            <input
              ref={photoInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                handleFilePicked(e.target.files?.[0] ?? null);
                e.target.value = "";
              }}
            />

            <div className="grid grid-cols-2 gap-2">
              <Button
                type="button"
                variant="outline"
                className="min-h-[46px]"
                onClick={() => fileInputRef.current?.click()}
              >
                <Upload />
                Choose file
              </Button>
              <Button
                type="button"
                variant="gold"
                className="min-h-[46px]"
                onClick={() => photoInputRef.current?.click()}
              >
                <Camera />
                Photo / Picture
              </Button>
            </div>

            {selectedFile && (
              <div className="flex items-center gap-3 rounded-lg border border-foreground/20 border-l-4 border-l-[var(--sec)] bg-background px-3.5 py-2.5">
                <FileText className="h-4 w-4 shrink-0 text-foreground" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-bold text-foreground">
                    {selectedFile.name}
                  </p>
                  <p className="text-[11px] text-foreground/70">
                    {formatBytes(selectedFile.size)}
                  </p>
                </div>
              </div>
            )}

            <div className="space-y-1.5">
              <Label className="text-[10px] font-bold uppercase tracking-[0.12em] text-foreground/70">
                Title
              </Label>
              <Input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Passport scan, driving licence, house deeds…"
                className="h-11 rounded-lg border-foreground/20"
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-[10px] font-bold uppercase tracking-[0.12em] text-foreground/70">
                Category
              </Label>
              <div className="flex flex-wrap gap-1.5">
                {SECURE_FILE_CATEGORIES.map((cat) => {
                  const chosen = category === cat;
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setCategory(cat)}
                      className={`min-h-[36px] rounded-md border px-2.5 py-1 text-xs font-bold transition-colors ${
                        chosen
                          ? "btn-edge border-[var(--sec)] bg-[var(--sec)] text-white"
                          : "border-foreground/20 bg-card text-foreground hover:border-[var(--sec)]"
                      }`}
                    >
                      {cat}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-1.5">
              <Label className="text-[10px] font-bold uppercase tracking-[0.12em] text-foreground/70">
                Private notes
              </Label>
              <Textarea
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Expiry dates, reference numbers, or reminders…"
                className="min-h-20 rounded-lg border-foreground/20"
              />
            </div>

            <ShareSelector
              value={share}
              onChange={setShare}
              households={households}
              appUsers={appUsers}
              currentUid={dataUid}
              accentColor={JEWEL.petrol}
              label="Who can access this encrypted file"
            />

            <div className="flex gap-2 pt-1">
              <Button
                type="button"
                variant="outline"
                className="min-h-[44px] flex-1"
                disabled={uploading}
                onClick={() => onUploadOpenChange(false)}
              >
                Cancel
              </Button>
              <Button
                type="button"
                className="min-h-[44px] flex-1"
                disabled={uploading || !selectedFile}
                onClick={() => void handleUploadSubmit()}
              >
                <ShieldCheck />
                {uploading ? "Encrypting…" : "Encrypt & Save"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Edit & Share secure file dialog */}
      <Dialog open={!!editingItem} onOpenChange={(open) => !open && setEditingItem(null)}>
        <DialogContent className="max-h-[90vh] max-w-lg overflow-y-auto p-0">
          <div className="band px-5 py-4 text-white" style={{ background: JEWEL.ink }}>
            <DialogHeader className="text-left">
              <DialogTitle className="font-display text-lg font-bold text-white">
                Edit & Share Secure File
              </DialogTitle>
              <DialogDescription className="text-xs text-white/80">
                Removing someone automatically re-encrypts the file with a new key.
              </DialogDescription>
            </DialogHeader>
          </div>
          <div className="space-y-4 p-5">
            <div className="space-y-1.5">
              <Label className="text-[10px] font-bold uppercase tracking-[0.12em] text-foreground/70">
                Title
              </Label>
              <Input
                value={editTitle}
                onChange={(e) => setEditTitle(e.target.value)}
                className="h-11 rounded-lg border-foreground/20"
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-[10px] font-bold uppercase tracking-[0.12em] text-foreground/70">
                Category
              </Label>
              <div className="flex flex-wrap gap-1.5">
                {SECURE_FILE_CATEGORIES.map((cat) => {
                  const chosen = editCategory === cat;
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setEditCategory(cat)}
                      className={`min-h-[36px] rounded-md border px-2.5 py-1 text-xs font-bold transition-colors ${
                        chosen
                          ? "btn-edge border-[var(--sec)] bg-[var(--sec)] text-white"
                          : "border-foreground/20 bg-card text-foreground hover:border-[var(--sec)]"
                      }`}
                    >
                      {cat}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-1.5">
              <Label className="text-[10px] font-bold uppercase tracking-[0.12em] text-foreground/70">
                Private notes
              </Label>
              <Textarea
                value={editNotes}
                onChange={(e) => setEditNotes(e.target.value)}
                className="min-h-20 rounded-lg border-foreground/20"
              />
            </div>

            <ShareSelector
              value={editShare}
              onChange={setEditShare}
              households={households}
              appUsers={appUsers}
              currentUid={dataUid}
              accentColor={JEWEL.petrol}
              label="Who can access this encrypted file"
            />

            <div className="flex gap-2 pt-1">
              <Button
                type="button"
                variant="outline"
                className="min-h-[44px] flex-1"
                disabled={savingEdit}
                onClick={() => setEditingItem(null)}
              >
                Cancel
              </Button>
              <Button
                type="button"
                className="min-h-[44px] flex-1"
                disabled={savingEdit || !editTitle.trim()}
                onClick={() => void handleSaveEdit()}
              >
                <ShieldCheck />
                {savingEdit ? "Saving…" : "Save changes"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Decrypted safe preview dialog */}
      <Dialog open={!!previewItem} onOpenChange={(open) => !open && closePreview()}>
        <DialogContent className="max-h-[92vh] max-w-3xl overflow-y-auto p-0">
          <div className="band flex items-center justify-between gap-2 px-5 py-3.5 text-white" style={{ background: JEWEL.ink }}>
            <DialogHeader className="text-left">
              <DialogTitle className="font-display text-base font-bold text-white">
                {previewItem?.name}
              </DialogTitle>
              <DialogDescription className="text-[11px] text-white/80">
                Decrypted in memory on this device. Closing clears the temporary view.
              </DialogDescription>
            </DialogHeader>
          </div>
          <div className="space-y-3 p-4">
            {previewItem && previewUrl && isSafeInlineImageMime(previewItem.mimeType) && (
              <img
                src={previewUrl}
                alt={previewItem.name}
                className="mx-auto max-h-[68vh] w-auto rounded-lg border border-foreground/20 object-contain"
              />
            )}
            {previewItem && previewUrl && isSafeInlinePdfMime(previewItem.mimeType) && (
              <iframe
                src={previewUrl}
                title={previewItem.name}
                className="h-[68vh] w-full rounded-lg border border-foreground/20 bg-white"
              />
            )}
            <div className="flex justify-end gap-2">
              {previewItem && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => void handleDownload(previewItem)}
                >
                  <Download />
                  Download
                </Button>
              )}
              <Button type="button" onClick={closePreview}>
                Close
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Delete confirmation */}
      <AlertDialog open={!!deletingItem} onOpenChange={(open) => !open && setDeletingItem(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete {deletingItem?.name}?</AlertDialogTitle>
            <AlertDialogDescription>
              This permanently removes the encrypted file for you and everyone it is shared with.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deletingBusy}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              disabled={deletingBusy}
              onClick={() => void confirmDelete()}
            >
              {deletingBusy ? "Deleting…" : "Delete permanently"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}
