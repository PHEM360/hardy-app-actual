import { useMemo, useRef, useState } from "react";
import {
  Award,
  BookOpen,
  Camera,
  Check,
  CheckCheck,
  CornerDownRight,
  Download,
  Eye,
  EyeOff,
  FileSignature,
  FileText,
  FolderOpen,
  Home,
  LayoutGrid,
  List,
  Loader2,
  Lock,
  MessageSquare,
  Paperclip,
  Pencil,
  Plus,
  Receipt,
  Reply,
  RotateCcw,
  Search,
  Send,
  ShieldCheck,
  Trash2,
  Users,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { JEWEL, STATUS_COLOR } from "@/lib/brandPalette";
import { useActiveHousehold } from "@/hooks/useActiveHousehold";
import { useMyHouseholds } from "@/hooks/useHouseholds";
import { useAppUsers, type AppUser } from "@/hooks/useAppUsers";
import {
  uploadStoreFile,
  useUserDocumentStore,
  type DocumentStoreRecord,
} from "@/hooks/useDocumentStore";
import {
  canManageItem,
  filterDocumentsByAck,
  formatCommentTime,
  formatItemDate,
  groupCommentThreads,
  isAcknowledgedBy,
  matchesDocumentSearch,
  shareSummaryText,
  type HouseholdGlobalFilters,
  type ShareConfig,
} from "@/lib/documentSharing";
import type { HouseholdDocCategory } from "@/types/app";
import ShareSelector, { type ShareHouseholdOption } from "@/components/household/ShareSelector";

const SEC = JEWEL.petrol;

const CATEGORY_META: Record<
  HouseholdDocCategory,
  { label: string; icon: React.ComponentType<{ className?: string }>; tone: string }
> = {
  receipt:     { label: "Receipt",     icon: Receipt,       tone: JEWEL.forest },
  warranty:    { label: "Warranty",    icon: ShieldCheck,   tone: JEWEL.cobalt },
  certificate: { label: "Certificate", icon: Award,         tone: JEWEL.bronze },
  manual:      { label: "Manual",      icon: BookOpen,      tone: JEWEL.aubergine },
  insurance:   { label: "Insurance",   icon: ShieldCheck,   tone: JEWEL.petrol },
  contract:    { label: "Contract",    icon: FileSignature, tone: JEWEL.burgundy },
  other:       { label: "Other",       icon: FileText,      tone: JEWEL.slate },
};

const CATEGORIES: HouseholdDocCategory[] = [
  "receipt",
  "warranty",
  "certificate",
  "manual",
  "insurance",
  "contract",
  "other",
];

type ScopeFilter = "all" | "mine" | "shared" | "household";

function optionBlockClass(active: boolean) {
  return `min-h-[40px] rounded-md border px-3 py-1.5 text-xs font-bold transition-colors ${
    active
      ? "btn-edge border-[var(--sec)] bg-[var(--sec)] text-white"
      : "border-foreground/20 bg-card text-foreground hover:border-[var(--sec)]"
  }`;
}

function formatBytes(bytes?: number) {
  if (!bytes) return null;
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function isImage(fileType?: string) {
  return Boolean(fileType?.startsWith("image/"));
}

function shareModeIcon(mode: DocumentStoreRecord["shareMode"]) {
  if (mode === "private") return Lock;
  if (mode === "household") return Home;
  return Users;
}

// ─── Add / Edit Sheet ─────────────────────────────────────────────────────────

interface DocFormData {
  name: string;
  category: HouseholdDocCategory;
  notes: string;
  share: ShareConfig;
}

interface PendingFile {
  file: File;
  preview: string | null;
}

function AddEditSheet({
  open,
  existing,
  households,
  defaultHouseholdId,
  appUsers,
  currentUid,
  onClose,
  onSave,
}: {
  open: boolean;
  existing: DocumentStoreRecord | null;
  households: ShareHouseholdOption[];
  defaultHouseholdId: string | null;
  appUsers: AppUser[];
  currentUid: string | null;
  onClose: () => void;
  onSave: (data: DocFormData, files: File[]) => Promise<void>;
}) {
  const defaultShare = (): ShareConfig => ({
    shareMode: existing?.shareMode ?? "private",
    sharedHouseholdId: existing?.sharedHouseholdId ?? defaultHouseholdId ?? households[0]?.id ?? null,
    sharedWithUids: existing?.sharedWithUids ?? [],
  });

  const [form, setForm] = useState<DocFormData>({
    name: existing?.name ?? "",
    category: existing?.category ?? "other",
    notes: existing?.notes ?? "",
    share: defaultShare(),
  });
  const [pendingFiles, setPendingFiles] = useState<PendingFile[]>([]);
  const [saving, setSaving] = useState(false);
  const [savedName, setSavedName] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);

  const prevOpen = useRef(open);
  if (prevOpen.current !== open) {
    prevOpen.current = open;
    if (open) {
      setForm({
        name: existing?.name ?? "",
        category: existing?.category ?? "other",
        notes: existing?.notes ?? "",
        share: defaultShare(),
      });
      setPendingFiles([]);
      setSaving(false);
      setSavedName(null);
    }
  }

  const resetForAnother = () => {
    setForm({
      name: "",
      category: "other",
      notes: "",
      share: {
        shareMode: form.share.shareMode,
        sharedHouseholdId: form.share.sharedHouseholdId,
        sharedWithUids: form.share.sharedWithUids,
      },
    });
    setPendingFiles([]);
    setSavedName(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
    if (cameraInputRef.current) cameraInputRef.current.value = "";
  };

  const addFile = (f: File) => {
    const preview = f.type.startsWith("image/") ? URL.createObjectURL(f) : null;
    setPendingFiles((prev) => [...prev, { file: f, preview }]);
    if (!form.name) {
      setForm((p) => ({ ...p, name: f.name.replace(/\.[^.]+$/, "") }));
    }
    if (fileInputRef.current) fileInputRef.current.value = "";
    if (cameraInputRef.current) cameraInputRef.current.value = "";
  };

  const removeFile = (index: number) => {
    setPendingFiles((prev) => {
      const next = [...prev];
      if (next[index]?.preview) URL.revokeObjectURL(next[index].preview!);
      next.splice(index, 1);
      return next;
    });
  };

  const handleSubmit = async () => {
    if (!form.name.trim()) return;
    if (form.share.shareMode === "household" && !form.share.sharedHouseholdId) {
      toast.error("Please choose a household or switch to Don't share.");
      return;
    }
    if (form.share.shareMode === "selected" && form.share.sharedWithUids.length === 0) {
      toast.error("Please select at least one person to share with.");
      return;
    }
    setSaving(true);
    try {
      await onSave(form, pendingFiles.map((p) => p.file));
      if (!existing) {
        setSavedName(form.name.trim());
      } else {
        onClose();
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not save document");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Sheet open={open} onOpenChange={(o) => !o && onClose()}>
      <SheetContent
        side="bottom"
        className="max-h-[92dvh] overflow-y-auto rounded-t-2xl pb-safe"
        style={{ ["--sec" as string]: SEC }}
      >
        <SheetHeader className="mb-4">
          <SheetTitle className="font-display text-left">
            {existing ? "Edit Document" : "Upload Document"}
          </SheetTitle>
        </SheetHeader>

        {savedName ? (
          <div className="space-y-4 py-4">
            <div className="overflow-hidden rounded-xl border border-foreground/20 bg-card shadow-card">
              <div
                className="band flex items-center gap-2.5 px-4 py-3 text-white"
                style={{ backgroundColor: STATUS_COLOR.good }}
              >
                <Check className="h-5 w-5" />
                <span className="font-display text-base font-bold">Document saved</span>
              </div>
              <div className="space-y-4 p-4">
                <p className="text-sm text-foreground">
                  <span className="font-bold">{savedName}</span> is stored and ready. Would you like to upload another document?
                </p>
                <div className="flex gap-2">
                  <Button variant="outline" className="flex-1" onClick={onClose}>
                    Done
                  </Button>
                  <Button className="flex-1" onClick={resetForAnother}>
                    <Plus /> Upload another
                  </Button>
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-4 pb-4">
            {/* File / photo picker */}
            <div className="space-y-2">
              <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-foreground/70">
                Files &amp; photos
              </p>

              {pendingFiles.length > 0 && (
                <div className="space-y-2">
                  {pendingFiles.map((pf, i) =>
                    pf.preview ? (
                      <div
                        key={i}
                        className="relative overflow-hidden rounded-xl border border-foreground/20 bg-card"
                      >
                        <img src={pf.preview} alt={pf.file.name} className="h-40 w-full object-cover" />
                        <button
                          type="button"
                          onClick={() => removeFile(i)}
                          className="absolute right-2 top-2 flex h-9 w-9 items-center justify-center rounded-md bg-black/75 text-white"
                          aria-label="Remove file"
                        >
                          <X className="h-4 w-4" />
                        </button>
                        <span className="absolute bottom-2 left-2 max-w-[75%] truncate rounded-md bg-black/70 px-2 py-1 text-xs font-medium text-white">
                          {pf.file.name}
                        </span>
                      </div>
                    ) : (
                      <div
                        key={i}
                        className="flex items-center gap-2 rounded-lg border border-foreground/20 bg-card px-3 py-2"
                      >
                        <FileText className="h-4 w-4 shrink-0 text-foreground/70" />
                        <span className="flex-1 truncate text-sm font-medium">{pf.file.name}</span>
                        <button
                          type="button"
                          onClick={() => removeFile(i)}
                          className="flex h-8 w-8 items-center justify-center rounded-md text-foreground/70 hover:text-destructive"
                          aria-label="Remove file"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      </div>
                    ),
                  )}
                </div>
              )}

              {existing?.fileName && pendingFiles.length === 0 && (
                <div className="flex items-center gap-2 rounded-lg border border-foreground/20 bg-card px-3 py-2">
                  <FileText className="h-4 w-4 shrink-0 text-foreground/70" />
                  <span className="flex-1 truncate text-sm text-foreground/80">
                    Current file: {existing.fileName}
                  </span>
                </div>
              )}

              <div className="grid grid-cols-2 gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => fileInputRef.current?.click()}
                >
                  <Paperclip />
                  {pendingFiles.length > 0 ? "Add file" : "Upload file"}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => cameraInputRef.current?.click()}
                >
                  <Camera />
                  {pendingFiles.length > 0 ? "Add photo" : "Take photo"}
                </Button>
              </div>
              <input
                ref={fileInputRef}
                type="file"
                className="hidden"
                accept="*/*"
                onChange={(e) => {
                  if (e.target.files?.[0]) addFile(e.target.files[0]);
                }}
              />
              <input
                ref={cameraInputRef}
                type="file"
                className="hidden"
                accept="image/*"
                capture="environment"
                onChange={(e) => {
                  if (e.target.files?.[0]) addFile(e.target.files[0]);
                }}
              />
            </div>

            {/* Name */}
            <div className="space-y-1.5">
              <Label htmlFor="doc-store-name" className="text-[10px] font-bold uppercase tracking-[0.12em] text-foreground/70">
                Document name
              </Label>
              <Input
                id="doc-store-name"
                placeholder="e.g. Boiler warranty, passport scan, Tesco receipt"
                value={form.name}
                onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
                className="h-11 rounded-lg"
              />
            </div>

            {/* Category */}
            <div className="space-y-1.5">
              <Label className="text-[10px] font-bold uppercase tracking-[0.12em] text-foreground/70">
                Category
              </Label>
              <Select
                value={form.category}
                onValueChange={(v) => setForm((p) => ({ ...p, category: v as HouseholdDocCategory }))}
              >
                <SelectTrigger className="h-11 rounded-lg">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {CATEGORIES.map((c) => {
                    const meta = CATEGORY_META[c];
                    const Icon = meta.icon;
                    return (
                      <SelectItem key={c} value={c}>
                        <div className="flex items-center gap-2">
                          <Icon className="h-4 w-4" />
                          {meta.label}
                        </div>
                      </SelectItem>
                    );
                  })}
                </SelectContent>
              </Select>
            </div>

            {/* Sharing selector */}
            <ShareSelector
              value={form.share}
              onChange={(share) => setForm((p) => ({ ...p, share }))}
              households={households}
              appUsers={appUsers}
              currentUid={currentUid}
              accentColor={SEC}
            />

            {/* Notes */}
            <div className="space-y-1.5">
              <Label htmlFor="doc-store-notes" className="text-[10px] font-bold uppercase tracking-[0.12em] text-foreground/70">
                Notes (optional)
              </Label>
              <Textarea
                id="doc-store-notes"
                rows={3}
                placeholder="Add context or instructions for anyone viewing this document"
                value={form.notes}
                onChange={(e) => setForm((p) => ({ ...p, notes: e.target.value }))}
                className="rounded-lg"
              />
            </div>

            {/* Actions */}
            <div className="flex gap-2 pt-2">
              <Button variant="outline" className="flex-1" onClick={onClose} disabled={saving}>
                Cancel
              </Button>
              <Button
                className="flex-1"
                onClick={handleSubmit}
                disabled={saving || !form.name.trim()}
              >
                {saving ? <Loader2 className="animate-spin" /> : <Plus />}
                {existing ? "Save changes" : "Save document"}
              </Button>
            </div>
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}

// ─── Detail Sheet (with Acknowledge + Threaded Comments) ──────────────────────

function DetailSheet({
  doc,
  currentUid,
  households,
  appUsers,
  onClose,
  onEdit,
  onDelete,
  onToggleAck,
  onAddComment,
  onDeleteComment,
}: {
  doc: DocumentStoreRecord | null;
  currentUid: string | null;
  households: ShareHouseholdOption[];
  appUsers: AppUser[];
  onClose: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onToggleAck: (doc: DocumentStoreRecord, ack: boolean) => Promise<void>;
  onAddComment: (doc: DocumentStoreRecord, text: string, parentId?: string | null) => Promise<void>;
  onDeleteComment: (doc: DocumentStoreRecord, commentId: string) => Promise<void>;
}) {
  const [ackBusy, setAckBusy] = useState(false);
  const [commentDraft, setCommentDraft] = useState("");
  const [replyingToId, setReplyingToId] = useState<string | null>(null);
  const [replyDraft, setReplyDraft] = useState("");
  const [commentBusy, setCommentBusy] = useState(false);

  const threads = useMemo(() => groupCommentThreads(doc?.comments), [doc?.comments]);

  if (!doc) return null;

  const meta = CATEGORY_META[doc.category] ?? CATEGORY_META.other;
  const Icon = meta.icon;
  const acknowledged = isAcknowledgedBy(doc, currentUid);
  const canManage = canManageItem(doc, currentUid);
  const shareLabel = shareSummaryText(doc, currentUid, households, appUsers);
  const ShareIcon = shareModeIcon(doc.shareMode);

  const ackNames = Object.keys(doc.acknowledgedBy ?? {}).map((uid) => {
    if (uid === currentUid) return "You";
    return appUsers.find((u) => u.id === uid)?.name || "Member";
  });

  const urls = doc.fileUrls ?? (doc.fileUrl ? [doc.fileUrl] : []);
  const names = doc.fileNames ?? (doc.fileName ? [doc.fileName] : []);
  const types = doc.fileTypes ?? (doc.fileType ? [doc.fileType] : []);

  const handleToggleAck = async () => {
    setAckBusy(true);
    try {
      await onToggleAck(doc, !acknowledged);
      toast.success(acknowledged ? "Document restored to your list" : "Document acknowledged and hidden");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not update acknowledgement");
    } finally {
      setAckBusy(false);
    }
  };

  const submitTopComment = async () => {
    const clean = commentDraft.trim();
    if (!clean) return;
    setCommentBusy(true);
    try {
      await onAddComment(doc, clean, null);
      setCommentDraft("");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not post comment");
    } finally {
      setCommentBusy(false);
    }
  };

  const submitReply = async (parentId: string) => {
    const clean = replyDraft.trim();
    if (!clean) return;
    setCommentBusy(true);
    try {
      await onAddComment(doc, clean, parentId);
      setReplyDraft("");
      setReplyingToId(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not post reply");
    } finally {
      setCommentBusy(false);
    }
  };

  return (
    <Sheet open={Boolean(doc)} onOpenChange={(o) => !o && onClose()}>
      <SheetContent
        side="bottom"
        className="max-h-[92dvh] overflow-y-auto rounded-t-2xl pb-safe"
        style={{ ["--sec" as string]: SEC }}
      >
        <SheetHeader className="mb-4">
          <div className="flex items-start gap-3">
            <div
              className="btn-edge flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-white"
              style={{ backgroundColor: meta.tone }}
            >
              <Icon className="h-5 w-5" />
            </div>
            <div className="min-w-0 flex-1 text-left">
              <SheetTitle className="font-display text-left leading-snug">{doc.name}</SheetTitle>
              <div className="mt-1 flex flex-wrap items-center gap-1.5">
                <span
                  className="inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-bold text-white"
                  style={{ backgroundColor: meta.tone }}
                >
                  {meta.label}
                </span>
                <span className="inline-flex items-center gap-1 rounded-md border border-foreground/20 bg-card px-2 py-0.5 text-[11px] font-semibold text-foreground">
                  <ShareIcon className="h-3 w-3" />
                  {shareLabel}
                </span>
                {acknowledged && (
                  <span
                    className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-bold text-white"
                    style={{ backgroundColor: STATUS_COLOR.good }}
                  >
                    <CheckCheck className="h-3 w-3" />
                    Acknowledged
                  </span>
                )}
              </div>
            </div>
          </div>
        </SheetHeader>

        <div className="space-y-4 pb-6">
          {/* Acknowledge bar */}
          <div className="rounded-xl border border-foreground/20 bg-card p-3 shadow-card">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0 flex-1">
                <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-foreground/70">
                  Acknowledgement
                </p>
                <p className="mt-0.5 text-xs text-foreground/85">
                  {acknowledged
                    ? "You have acknowledged this document. It stays hidden unless Show acknowledged is selected."
                    : "Mark this document as acknowledged to hide it from your main list."}
                </p>
                {ackNames.length > 0 && (
                  <p className="mt-1 text-xs font-semibold text-foreground">
                    Acknowledged by: {ackNames.join(", ")}
                  </p>
                )}
              </div>
              <Button
                type="button"
                variant={acknowledged ? "outline" : "default"}
                size="sm"
                className="min-h-[40px]"
                disabled={ackBusy}
                onClick={handleToggleAck}
              >
                {ackBusy ? (
                  <Loader2 className="animate-spin" />
                ) : acknowledged ? (
                  <RotateCcw />
                ) : (
                  <CheckCheck />
                )}
                {acknowledged ? "Unacknowledge" : "Acknowledge"}
              </Button>
            </div>
          </div>

          {/* File previews */}
          {urls.map((url, i) => {
            const name = names[i] ?? `File ${i + 1}`;
            const type = types[i];
            if (isImage(type)) {
              return (
                <div
                  key={i}
                  className="overflow-hidden rounded-xl border border-foreground/20 bg-card shadow-card"
                >
                  <img src={url} alt={name} className="max-h-72 w-full bg-background object-contain" />
                  <div className="flex items-center justify-between gap-2 border-t border-foreground/15 px-3 py-2">
                    <span className="truncate text-xs font-medium text-foreground/80">{name}</span>
                    <a
                      href={url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-[36px] shrink-0 items-center gap-1 rounded-md border border-foreground/20 bg-background px-2.5 text-xs font-bold text-foreground hover:border-primary"
                    >
                      <Eye className="h-3.5 w-3.5" /> Open
                    </a>
                  </div>
                </div>
              );
            }
            return (
              <div
                key={i}
                className="flex items-center gap-3 rounded-xl border border-foreground/20 bg-card p-3 shadow-card"
              >
                <div
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-white"
                  style={{ backgroundColor: JEWEL.slate }}
                >
                  <FileText className="h-5 w-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-foreground">{name}</p>
                  {i === 0 && doc.fileSize ? (
                    <p className="text-xs text-foreground/65">{formatBytes(doc.fileSize)}</p>
                  ) : null}
                </div>
                <a
                  href={url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-lg border border-foreground/25 bg-background px-3 text-xs font-bold text-foreground hover:border-primary"
                >
                  <Eye className="h-3.5 w-3.5" /> View
                </a>
              </div>
            );
          })}

          {/* Notes */}
          {doc.notes && (
            <div className="rounded-xl border border-foreground/20 border-l-4 border-l-[var(--sec)] bg-card p-3">
              <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-foreground/70">
                Notes
              </p>
              <p className="mt-1 whitespace-pre-wrap text-sm text-foreground">{doc.notes}</p>
            </div>
          )}

          {/* Metadata & primary file actions */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-foreground/70">
            <span>
              {doc.createdAt ? `Added ${formatItemDate(doc.createdAt)}` : ""}
            </span>
            {doc.fileUrl && (
              <div className="flex gap-2">
                <a href={doc.fileUrl} target="_blank" rel="noopener noreferrer">
                  <Button variant="outline" size="sm" className="min-h-[40px]">
                    <Eye /> View file
                  </Button>
                </a>
                <a href={doc.fileUrl} download={doc.fileName ?? doc.name}>
                  <Button variant="outline" size="sm" className="min-h-[40px]">
                    <Download /> Download
                  </Button>
                </a>
              </div>
            )}
          </div>

          {/* Owner edit / delete actions */}
          {canManage && (
            <div className="flex gap-2">
              <Button variant="outline" className="flex-1" onClick={onEdit}>
                <Pencil /> Edit &amp; sharing
              </Button>
              <Button variant="destructive" className="flex-1" onClick={onDelete}>
                <Trash2 /> Delete
              </Button>
            </div>
          )}

          {/* Comments & Replies */}
          <div className="overflow-hidden rounded-xl border border-foreground/20 bg-card shadow-card">
            <div
              className="band flex items-center justify-between px-4 py-2.5 text-white"
              style={{ backgroundColor: JEWEL.ink }}
            >
              <div className="flex items-center gap-2">
                <MessageSquare className="h-4 w-4" />
                <span className="text-xs font-bold uppercase tracking-[0.12em]">
                  Comments ({doc.comments?.length ?? 0})
                </span>
              </div>
            </div>

            <div className="space-y-3 p-3.5">
              {threads.length === 0 ? (
                <p className="text-xs text-foreground/75">
                  No comments yet. Add a comment below and anyone with access can reply.
                </p>
              ) : (
                <div className="space-y-3">
                  {threads.map(({ comment, replies }) => {
                    const canDeleteTop =
                      comment.authorId === currentUid || canManage;
                    const isReplying = replyingToId === comment.id;
                    return (
                      <div
                        key={comment.id}
                        className="rounded-lg border border-foreground/20 bg-background p-3 space-y-2"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-xs font-bold text-foreground">
                                {comment.authorName}
                              </span>
                              <span className="text-[11px] text-foreground/60">
                                {formatCommentTime(comment.createdAt)}
                              </span>
                            </div>
                            <p className="mt-1 whitespace-pre-wrap text-sm text-foreground">
                              {comment.text}
                            </p>
                          </div>
                          {canDeleteTop && (
                            <button
                              type="button"
                              onClick={() => void onDeleteComment(doc, comment.id)}
                              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-foreground/60 hover:text-destructive"
                              aria-label="Delete comment"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>

                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setReplyingToId(isReplying ? null : comment.id);
                              setReplyDraft("");
                            }}
                            className="inline-flex min-h-[36px] items-center gap-1 rounded-md border border-foreground/20 bg-card px-2.5 text-xs font-bold text-foreground hover:border-[var(--sec)]"
                          >
                            <Reply className="h-3.5 w-3.5" />
                            {isReplying ? "Cancel reply" : "Reply"}
                          </button>
                        </div>

                        {/* Nested replies */}
                        {replies.length > 0 && (
                          <div className="space-y-2 border-l-2 border-[var(--sec)] pl-3 pt-1">
                            {replies.map((reply) => {
                              const canDeleteReply =
                                reply.authorId === currentUid || canManage;
                              return (
                                <div
                                  key={reply.id}
                                  className="rounded-lg border border-foreground/15 bg-card p-2.5"
                                >
                                  <div className="flex items-start justify-between gap-2">
                                    <div className="min-w-0 flex-1">
                                      <div className="flex flex-wrap items-center gap-1.5">
                                        <CornerDownRight className="h-3 w-3 text-foreground/60" />
                                        <span className="text-xs font-bold text-foreground">
                                          {reply.authorName}
                                        </span>
                                        <span className="text-[11px] text-foreground/60">
                                          {formatCommentTime(reply.createdAt)}
                                        </span>
                                      </div>
                                      <p className="mt-1 whitespace-pre-wrap text-sm text-foreground">
                                        {reply.text}
                                      </p>
                                    </div>
                                    {canDeleteReply && (
                                      <button
                                        type="button"
                                        onClick={() => void onDeleteComment(doc, reply.id)}
                                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-foreground/60 hover:text-destructive"
                                        aria-label="Delete reply"
                                      >
                                        <Trash2 className="h-3.5 w-3.5" />
                                      </button>
                                    )}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}

                        {/* Inline reply box */}
                        {isReplying && (
                          <div className="flex gap-2 pt-1">
                            <Input
                              value={replyDraft}
                              onChange={(e) => setReplyDraft(e.target.value)}
                              placeholder={`Reply to ${comment.authorName}`}
                              className="h-10 flex-1 rounded-lg text-sm"
                              onKeyDown={(e) => {
                                if (e.key === "Enter" && !e.shiftKey) {
                                  e.preventDefault();
                                  void submitReply(comment.id);
                                }
                              }}
                            />
                            <Button
                              type="button"
                              size="sm"
                              className="min-h-[40px]"
                              disabled={commentBusy || !replyDraft.trim()}
                              onClick={() => void submitReply(comment.id)}
                            >
                              <Send /> Send
                            </Button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {/* New comment composer */}
              <div className="flex gap-2 border-t border-foreground/15 pt-3">
                <Input
                  value={commentDraft}
                  onChange={(e) => setCommentDraft(e.target.value)}
                  placeholder="Write a comment"
                  className="h-11 flex-1 rounded-lg text-sm"
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      void submitTopComment();
                    }
                  }}
                />
                <Button
                  type="button"
                  disabled={commentBusy || !commentDraft.trim()}
                  onClick={() => void submitTopComment()}
                >
                  {commentBusy ? <Loader2 className="animate-spin" /> : <Send />}
                  Post
                </Button>
              </div>
            </div>
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}

// ─── Document Card (Tile view) ────────────────────────────────────────────────

function DocTile({
  doc,
  currentUid,
  households,
  appUsers,
  onOpen,
  onQuickAck,
}: {
  doc: DocumentStoreRecord;
  currentUid: string | null;
  households: ShareHouseholdOption[];
  appUsers: AppUser[];
  onOpen: () => void;
  onQuickAck: () => void;
}) {
  const meta = CATEGORY_META[doc.category] ?? CATEGORY_META.other;
  const Icon = meta.icon;
  const ShareIcon = shareModeIcon(doc.shareMode);
  const thumb = doc.fileUrl && isImage(doc.fileType) ? doc.fileUrl : null;
  const acknowledged = isAcknowledgedBy(doc, currentUid);
  const commentCount = doc.comments?.length ?? 0;
  const shareLabel = shareSummaryText(doc, currentUid, households, appUsers);

  return (
    <div
      className={`flex flex-col overflow-hidden rounded-xl border border-foreground/20 bg-card shadow-card ${
        acknowledged ? "opacity-80" : ""
      }`}
    >
      <button type="button" onClick={onOpen} className="flex flex-1 flex-col text-left">
        <div
          className="relative flex h-28 w-full items-center justify-center overflow-hidden"
          style={thumb ? undefined : { backgroundColor: meta.tone }}
        >
          {thumb ? (
            <img src={thumb} alt={doc.name} className="h-28 w-full object-cover" />
          ) : (
            <Icon className="h-9 w-9 text-white/90" />
          )}
          <span
            className="absolute left-2 top-2 rounded-md px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.08em] text-white"
            style={{ backgroundColor: thumb ? "rgba(20,33,61,0.86)" : "rgba(0,0,0,0.28)" }}
          >
            {meta.label}
          </span>
          {acknowledged && (
            <span
              className="absolute right-2 top-2 inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-bold text-white"
              style={{ backgroundColor: STATUS_COLOR.good }}
            >
              <CheckCheck className="h-3 w-3" /> Seen
            </span>
          )}
        </div>

        <div className="flex flex-1 flex-col gap-1.5 p-3">
          <p className="line-clamp-2 text-sm font-bold leading-snug text-foreground">
            {doc.name}
          </p>
          <div className="flex items-center gap-1 text-[11px] font-semibold text-foreground/70">
            <ShareIcon className="h-3 w-3 shrink-0" />
            <span className="truncate">{shareLabel}</span>
          </div>
          <div className="mt-auto flex items-center justify-between gap-2 pt-1 text-[11px] text-foreground/65">
            <span>{formatBytes(doc.fileSize) || formatItemDate(doc.createdAt)}</span>
            {commentCount > 0 && (
              <span className="inline-flex items-center gap-1 font-bold text-foreground">
                <MessageSquare className="h-3 w-3" /> {commentCount}
              </span>
            )}
          </div>
        </div>
      </button>

      <div className="border-t border-foreground/15 p-2">
        <button
          type="button"
          onClick={onQuickAck}
          className={`flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-md border text-xs font-bold transition-colors ${
            acknowledged
              ? "border-foreground/25 bg-background text-foreground hover:border-[var(--sec)]"
              : "btn-edge border-[#1F6B4F] bg-[#1F6B4F] text-white hover:brightness-110"
          }`}
        >
          {acknowledged ? <RotateCcw className="h-3.5 w-3.5" /> : <CheckCheck className="h-3.5 w-3.5" />}
          {acknowledged ? "Unacknowledge" : "Acknowledge"}
        </button>
      </div>
    </div>
  );
}

// ─── Document Row (List view) ─────────────────────────────────────────────────

function DocRow({
  doc,
  currentUid,
  households,
  appUsers,
  onOpen,
  onQuickAck,
}: {
  doc: DocumentStoreRecord;
  currentUid: string | null;
  households: ShareHouseholdOption[];
  appUsers: AppUser[];
  onOpen: () => void;
  onQuickAck: () => void;
}) {
  const meta = CATEGORY_META[doc.category] ?? CATEGORY_META.other;
  const Icon = meta.icon;
  const ShareIcon = shareModeIcon(doc.shareMode);
  const thumb = doc.fileUrl && isImage(doc.fileType) ? doc.fileUrl : null;
  const acknowledged = isAcknowledgedBy(doc, currentUid);
  const commentCount = doc.comments?.length ?? 0;
  const shareLabel = shareSummaryText(doc, currentUid, households, appUsers);

  return (
    <div
      className={`flex items-center gap-2.5 rounded-xl border border-foreground/20 bg-card p-3 shadow-card ${
        acknowledged ? "opacity-80" : ""
      }`}
    >
      <button
        type="button"
        onClick={onOpen}
        className="flex min-w-0 flex-1 items-center gap-3 text-left"
      >
        <div
          className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-lg text-white"
          style={thumb ? undefined : { backgroundColor: meta.tone }}
        >
          {thumb ? (
            <img src={thumb} alt={doc.name} className="h-12 w-12 object-cover" />
          ) : (
            <Icon className="h-5 w-5" />
          )}
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-bold text-foreground">{doc.name}</p>
          <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-semibold text-foreground/70">
            <span>{meta.label}</span>
            <span className="inline-flex items-center gap-1">
              <ShareIcon className="h-3 w-3" />
              {shareLabel}
            </span>
            {commentCount > 0 && (
              <span className="inline-flex items-center gap-1 text-foreground">
                <MessageSquare className="h-3 w-3" /> {commentCount}
              </span>
            )}
          </div>
        </div>
      </button>

      <button
        type="button"
        onClick={onQuickAck}
        className={`flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-md border px-2.5 text-xs font-bold transition-colors ${
          acknowledged
            ? "border-foreground/25 bg-background text-foreground"
            : "btn-edge border-[#1F6B4F] bg-[#1F6B4F] text-white"
        }`}
        title={acknowledged ? "Unacknowledge document" : "Acknowledge and hide document"}
      >
        {acknowledged ? <RotateCcw className="h-3.5 w-3.5" /> : <CheckCheck className="h-3.5 w-3.5" />}
        <span className="hidden sm:inline">{acknowledged ? "Restore" : "Acknowledge"}</span>
      </button>
    </div>
  );
}

// ─── Main Documents Section ───────────────────────────────────────────────────

export interface DocumentsSectionProps {
  globalFilters?: HouseholdGlobalFilters;
  onCategoryChange?: (category: HouseholdDocCategory | "all") => void;
  onClearGlobalFilters?: () => void;
}

export default function DocumentsSection({
  globalFilters,
  onCategoryChange,
  onClearGlobalFilters,
}: DocumentsSectionProps = {}) {
  const {
    documents,
    loading,
    currentUid,
    addDocument,
    updateDocument,
    deleteDocument,
    toggleAcknowledge,
    addComment,
    deleteComment,
  } = useUserDocumentStore();
  const { activeHouseholdId, availableHouseholds } = useActiveHousehold();
  const { households: myHouseholds } = useMyHouseholds();
  const appUsers = useAppUsers();

  const householdOptions = useMemo<ShareHouseholdOption[]>(() => {
    const memberMap = new Map(myHouseholds.map((h) => [h.id, h.memberIds]));
    return availableHouseholds.map((h) => ({
      id: h.id,
      name: h.name,
      memberIds: memberMap.get(h.id),
    }));
  }, [availableHouseholds, myHouseholds]);

  const [viewMode, setViewMode] = useState<"tiles" | "list">("tiles");
  const [scope, setScope] = useState<ScopeFilter>("all");
  const [localFilterCat, setLocalFilterCat] = useState<HouseholdDocCategory | "all">("all");
  const [showAcknowledged, setShowAcknowledged] = useState(false);
  const [localSearch, setLocalSearch] = useState("");
  const [addOpen, setAddOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<DocumentStoreRecord | null>(null);
  const [detailKey, setDetailKey] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<DocumentStoreRecord | null>(null);

  const isGloballyControlled = Boolean(globalFilters);
  const filterCat = globalFilters ? globalFilters.category : localFilterCat;
  const search = globalFilters ? globalFilters.query : localSearch;
  const filterUserId = globalFilters ? globalFilters.userId : "all";
  const hasActiveSearch =
    Boolean(search.trim()) || filterCat !== "all" || filterUserId !== "all";

  const setFilterCat = (next: HouseholdDocCategory | "all") => {
    if (onCategoryChange) onCategoryChange(next);
    else setLocalFilterCat(next);
  };

  const clearAllFilters = () => {
    setScope("all");
    if (onClearGlobalFilters) {
      onClearGlobalFilters();
    } else {
      setLocalSearch("");
      setLocalFilterCat("all");
    }
  };

  const detailDoc = useMemo(
    () => (detailKey ? documents.find((d) => d.storeKey === detailKey) ?? null : null),
    [documents, detailKey],
  );

  const acknowledgedCount = useMemo(
    () => documents.filter((d) => isAcknowledgedBy(d, currentUid)).length,
    [documents, currentUid],
  );

  const visibleDocuments = useMemo(() => {
    let list = filterDocumentsByAck(documents, currentUid, showAcknowledged);
    if (scope === "mine") {
      list = list.filter((d) => d.ownerId === currentUid);
    } else if (scope === "shared") {
      list = list.filter((d) => Boolean(d.ownerId) && d.ownerId !== currentUid);
    } else if (scope === "household") {
      list = list.filter((d) => d.shareMode === "household");
    }
    list = list.filter((d) =>
      matchesDocumentSearch(
        d,
        { query: search, category: filterCat, userId: filterUserId },
        { appUsers, households: householdOptions },
      ),
    );
    return list;
  }, [
    documents,
    currentUid,
    showAcknowledged,
    scope,
    search,
    filterCat,
    filterUserId,
    appUsers,
    householdOptions,
  ]);

  const categoryCounts = useMemo(() => {
    const base = filterDocumentsByAck(documents, currentUid, showAcknowledged).filter((d) =>
      matchesDocumentSearch(
        d,
        { query: search, category: "all", userId: filterUserId },
        { appUsers, households: householdOptions },
      ),
    );
    return base.reduce<Record<string, number>>((acc, d) => {
      acc[d.category] = (acc[d.category] ?? 0) + 1;
      return acc;
    }, {});
  }, [documents, currentUid, showAcknowledged, search, filterUserId, appUsers, householdOptions]);

  const handleSave = async (data: DocFormData, files: File[]) => {
    let fileFields: Partial<DocumentStoreRecord> = {};
    if (files.length > 0) {
      const uploaded = await Promise.all(files.map(uploadStoreFile));
      fileFields = {
        fileUrl: uploaded[0].url,
        fileName: uploaded[0].name,
        fileType: uploaded[0].type,
        fileSize: uploaded[0].size,
        fileUrls: uploaded.map((u) => u.url),
        fileNames: uploaded.map((u) => u.name),
        fileTypes: uploaded.map((u) => u.type),
      };
    }

    if (editTarget) {
      await updateDocument(editTarget, {
        name: data.name.trim(),
        category: data.category,
        notes: data.notes.trim(),
        share: data.share,
        ...fileFields,
      });
      toast.success("Document updated");
      setEditTarget(null);
    } else {
      await addDocument({
        name: data.name.trim(),
        category: data.category,
        notes: data.notes.trim(),
        share: data.share,
        ...fileFields,
      });
      toast.success("Document uploaded");
    }
  };

  const handleQuickAck = async (doc: DocumentStoreRecord) => {
    const nextAck = !isAcknowledgedBy(doc, currentUid);
    try {
      await toggleAcknowledge(doc, nextAck);
      toast.success(nextAck ? "Document acknowledged and hidden" : "Document restored");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not update acknowledgement");
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await deleteDocument(deleteTarget);
      toast.success("Document deleted");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not delete document");
    } finally {
      setDeleteTarget(null);
      setDetailKey(null);
    }
  };

  return (
    <div className="space-y-4" style={{ ["--sec" as string]: SEC }}>
      {/* Primary toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Button
          onClick={() => {
            setEditTarget(null);
            setAddOpen(true);
          }}
        >
          <Plus /> Upload document
        </Button>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowAcknowledged((v) => !v)}
            className={`inline-flex min-h-[44px] items-center gap-2 rounded-md border px-3 text-xs font-bold transition-colors ${
              showAcknowledged
                ? "btn-edge border-[#1F6B4F] bg-[#1F6B4F] text-white"
                : "border-foreground/20 bg-card text-foreground hover:border-[var(--sec)]"
            }`}
          >
            {showAcknowledged ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
            Show acknowledged ({acknowledgedCount})
          </button>

          <div className="flex items-center gap-1 rounded-lg border border-foreground/20 bg-card p-1">
            <button
              type="button"
              onClick={() => setViewMode("tiles")}
              className={`flex h-9 w-9 items-center justify-center rounded-md transition-colors ${
                viewMode === "tiles"
                  ? "btn-edge bg-[var(--sec)] text-white"
                  : "text-foreground/70 hover:text-foreground"
              }`}
              title="Tile view"
              aria-label="Tile view"
            >
              <LayoutGrid className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode("list")}
              className={`flex h-9 w-9 items-center justify-center rounded-md transition-colors ${
                viewMode === "list"
                  ? "btn-edge bg-[var(--sec)] text-white"
                  : "text-foreground/70 hover:text-foreground"
              }`}
              title="List view"
              aria-label="List view"
            >
              <List className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Scope & search controls */}
      <div className="space-y-3 rounded-xl border border-foreground/20 bg-card p-3 shadow-card">
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              { id: "all", label: "All visible" },
              { id: "mine", label: "Uploaded by me" },
              { id: "shared", label: "Shared with me" },
              { id: "household", label: "Household" },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setScope(item.id)}
              className={optionBlockClass(scope === item.id)}
            >
              {item.label}
            </button>
          ))}
        </div>

        {!isGloballyControlled && (
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={localSearch}
              onChange={(e) => setLocalSearch(e.target.value)}
              placeholder="Search documents by filename, category or person"
              className="h-10 rounded-lg pl-9 text-sm"
            />
          </div>
        )}

        {Object.keys(categoryCounts).length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setFilterCat("all")}
              className={optionBlockClass(filterCat === "all")}
            >
              All types
            </button>
            {(Object.keys(categoryCounts) as HouseholdDocCategory[]).map((cat) => {
              const meta = CATEGORY_META[cat];
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setFilterCat(cat)}
                  className={optionBlockClass(filterCat === cat)}
                >
                  {meta.label} ({categoryCounts[cat]})
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Document grid / list */}
      {loading ? (
        <div className="flex items-center justify-center gap-2 py-14 text-sm text-foreground/70">
          <Loader2 className="h-5 w-5 animate-spin" />
          <span>Loading documents</span>
        </div>
      ) : visibleDocuments.length === 0 ? (
        <div className="overflow-hidden rounded-xl border border-foreground/20 bg-card shadow-card">
          <div
            className="band flex items-center gap-2.5 px-4 py-3 text-white"
            style={{ backgroundColor: SEC }}
          >
            <FolderOpen className="h-5 w-5" />
            <span className="font-display text-base font-bold">
              {documents.length === 0
                ? "Your document store is ready"
                : hasActiveSearch
                  ? "No matching documents"
                  : acknowledgedCount > 0 && !showAcknowledged
                    ? "All documents acknowledged"
                    : "No matching documents"}
            </span>
          </div>
          <div className="space-y-3 p-4">
            <p className="text-sm text-foreground/85">
              {documents.length === 0
                ? "Upload receipts, warranties, policies or IDs and choose whether to keep them private, share with your household or share with selected people."
                : hasActiveSearch
                  ? "No visible documents match your current search and filter selection. Clear your filters or include acknowledged items to broaden the results."
                  : acknowledgedCount > 0 && !showAcknowledged
                    ? "Every document in this view has been acknowledged. Select Show acknowledged to review them again."
                    : "Adjust your filters or upload a new document."}
            </p>
            <div className="flex flex-wrap gap-2">
              {hasActiveSearch && (
                <Button variant="outline" onClick={clearAllFilters}>
                  <X /> Clear filters
                </Button>
              )}
              <Button
                onClick={() => {
                  setEditTarget(null);
                  setAddOpen(true);
                }}
              >
                <Plus /> Upload document
              </Button>
              {acknowledgedCount > 0 && !showAcknowledged && (
                <Button variant="outline" onClick={() => setShowAcknowledged(true)}>
                  <Eye /> Show acknowledged ({acknowledgedCount})
                </Button>
              )}
            </div>
          </div>
        </div>
      ) : viewMode === "tiles" ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {visibleDocuments.map((d) => (
            <DocTile
              key={d.storeKey}
              doc={d}
              currentUid={currentUid}
              households={householdOptions}
              appUsers={appUsers}
              onOpen={() => setDetailKey(d.storeKey)}
              onQuickAck={() => void handleQuickAck(d)}
            />
          ))}
        </div>
      ) : (
        <div className="space-y-2">
          {visibleDocuments.map((d) => (
            <DocRow
              key={d.storeKey}
              doc={d}
              currentUid={currentUid}
              households={householdOptions}
              appUsers={appUsers}
              onOpen={() => setDetailKey(d.storeKey)}
              onQuickAck={() => void handleQuickAck(d)}
            />
          ))}
        </div>
      )}

      {/* Add / Edit sheet */}
      <AddEditSheet
        open={addOpen}
        existing={editTarget}
        households={householdOptions}
        defaultHouseholdId={activeHouseholdId}
        appUsers={appUsers}
        currentUid={currentUid}
        onClose={() => {
          setAddOpen(false);
          setEditTarget(null);
        }}
        onSave={handleSave}
      />

      {/* Detail sheet */}
      <DetailSheet
        doc={detailDoc}
        currentUid={currentUid}
        households={householdOptions}
        appUsers={appUsers}
        onClose={() => setDetailKey(null)}
        onEdit={() => {
          if (!detailDoc) return;
          setEditTarget(detailDoc);
          setDetailKey(null);
          setAddOpen(true);
        }}
        onDelete={() => {
          setDeleteTarget(detailDoc);
          setDetailKey(null);
        }}
        onToggleAck={toggleAcknowledge}
        onAddComment={addComment}
        onDeleteComment={deleteComment}
      />

      {/* Delete confirmation */}
      <AlertDialog open={Boolean(deleteTarget)} onOpenChange={(o) => !o && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete document?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently remove <strong>{deleteTarget?.name}</strong> and its comments.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => void handleDelete()}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
