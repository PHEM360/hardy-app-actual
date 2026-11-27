import { useMemo, useState } from "react";
import {
  FileDown,
  Home,
  Loader2,
  Lock,
  Mail,
  Pin,
  Plus,
  Printer,
  StickyNote,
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
import { JEWEL } from "@/lib/brandPalette";
import { useHouseholdSettings } from "@/hooks/useHousehold";
import { useActiveHousehold } from "@/hooks/useActiveHousehold";
import { useMyHouseholds } from "@/hooks/useHouseholds";
import { useAppUsers } from "@/hooks/useAppUsers";
import { useUserNotesStore, type NoteStoreRecord } from "@/hooks/useDocumentStore";
import {
  canManageItem,
  formatItemDate,
  matchesNoteSearch,
  shareSummaryText,
  type HouseholdGlobalFilters,
  type ShareConfig,
} from "@/lib/documentSharing";
import { DEFAULT_NOTE_TYPES, type HouseholdNote } from "@/types/app";
import {
  buildHouseholdNotesPdf,
  downloadBlob,
  printNotesPdf,
  shareOrDownloadNotesPdf,
} from "@/lib/householdNotesPdf";
import ShareSelector, { type ShareHouseholdOption } from "@/components/household/ShareSelector";

const SEC = JEWEL.bronze;

type ScopeFilter = "all" | "mine" | "shared";

function optionBlockClass(active: boolean) {
  return `min-h-[40px] rounded-md border px-3 py-1.5 text-xs font-bold transition-colors ${
    active
      ? "btn-edge border-[var(--sec)] bg-[var(--sec)] text-white"
      : "border-foreground/20 bg-card text-foreground hover:border-[var(--sec)]"
  }`;
}

function previewText(body: string) {
  const cleaned = body.replace(/\s+/g, " ").trim();
  if (!cleaned) return "Empty note";
  return cleaned.length > 130 ? `${cleaned.slice(0, 127)}...` : cleaned;
}

function shareModeIcon(mode: NoteStoreRecord["shareMode"]) {
  if (mode === "private") return Lock;
  if (mode === "household") return Home;
  return Users;
}

export type NotesSectionPreview = {
  householdName?: string;
  notes: HouseholdNote[];
  noteTypes?: string[];
};

function toPreviewRecord(note: HouseholdNote, index: number): NoteStoreRecord {
  const id = note.id || `preview-${index}`;
  return {
    ...note,
    id,
    storeKey: `preview:${id}`,
    source: "store",
    ownerId: note.ownerId || "preview-user",
    shareMode: note.shareMode || "household",
    sharedHouseholdId: note.sharedHouseholdId ?? "preview-house",
    sharedWithUids: note.sharedWithUids ?? [],
  };
}

export default function NotesSection({
  preview,
  globalFilters,
  onClearGlobalFilters,
}: {
  preview?: NotesSectionPreview;
  globalFilters?: Pick<HouseholdGlobalFilters, "query" | "userId">;
  onClearGlobalFilters?: () => void;
} = {}) {
  const isPreview = Boolean(preview);
  const liveNotes = useUserNotesStore(isPreview);
  const liveSettings = useHouseholdSettings();
  const { activeHouseholdId, availableHouseholds } = useActiveHousehold();
  const { households: myHouseholds } = useMyHouseholds();
  const appUsers = useAppUsers();

  const [previewNotes, setPreviewNotes] = useState<NoteStoreRecord[]>(() =>
    (preview?.notes ?? []).map(toPreviewRecord),
  );

  const notes = isPreview ? previewNotes : liveNotes.notes;
  const loading = isPreview ? false : liveNotes.loading;
  const currentUid = isPreview ? "preview-user" : liveNotes.currentUid;

  const householdOptions = useMemo<ShareHouseholdOption[]>(() => {
    if (isPreview) {
      return [{ id: "preview-house", name: preview?.householdName || "Household" }];
    }
    const memberMap = new Map(myHouseholds.map((h) => [h.id, h.memberIds]));
    return availableHouseholds.map((h) => ({
      id: h.id,
      name: h.name,
      memberIds: memberMap.get(h.id),
    }));
  }, [isPreview, preview?.householdName, availableHouseholds, myHouseholds]);

  const householdName =
    preview?.householdName ||
    availableHouseholds.find((h) => h.id === activeHouseholdId)?.name ||
    "Household";

  const noteTypes =
    preview?.noteTypes?.length
      ? preview.noteTypes
      : liveSettings.settings.noteTypes?.length
        ? liveSettings.settings.noteTypes
        : DEFAULT_NOTE_TYPES;

  const [scope, setScope] = useState<ScopeFilter>("all");
  const [filter, setFilter] = useState<string>("all");
  const [editorOpen, setEditorOpen] = useState(false);
  const [editing, setEditing] = useState<NoteStoreRecord | null>(null);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [noteType, setNoteType] = useState("");
  const [pinned, setPinned] = useState(false);
  const [share, setShare] = useState<ShareConfig>({
    shareMode: "private",
    sharedHouseholdId: activeHouseholdId ?? null,
    sharedWithUids: [],
  });
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<NoteStoreRecord | null>(null);
  const [summaryBusy, setSummaryBusy] = useState(false);

  const hasGlobalFilter = Boolean(
    globalFilters && (globalFilters.query.trim() || globalFilters.userId !== "all"),
  );

  const filtered = useMemo(() => {
    let list = notes;
    if (scope === "mine") {
      list = list.filter((n) => !n.ownerId || n.ownerId === currentUid);
    } else if (scope === "shared") {
      list = list.filter((n) => Boolean(n.ownerId) && n.ownerId !== currentUid);
    }
    if (filter === "untyped") list = list.filter((n) => !n.noteType?.trim());
    else if (filter !== "all") list = list.filter((n) => n.noteType === filter);

    if (globalFilters) {
      list = list.filter((n) =>
        matchesNoteSearch(n, globalFilters, { appUsers, households: householdOptions }),
      );
    }
    return list;
  }, [notes, scope, filter, currentUid, globalFilters, appUsers, householdOptions]);

  const openNew = () => {
    setEditing(null);
    setTitle("");
    setBody("");
    setNoteType(noteTypes[0] || "");
    setPinned(false);
    setShare({
      shareMode: "private",
      sharedHouseholdId: activeHouseholdId ?? householdOptions[0]?.id ?? null,
      sharedWithUids: [],
    });
    setEditorOpen(true);
  };

  const openEdit = (note: NoteStoreRecord) => {
    setEditing(note);
    setTitle(note.title || "");
    setBody(note.body || "");
    setNoteType(note.noteType || "");
    setPinned(Boolean(note.pinned));
    setShare({
      shareMode: note.shareMode,
      sharedHouseholdId: note.sharedHouseholdId ?? activeHouseholdId ?? householdOptions[0]?.id ?? null,
      sharedWithUids: note.sharedWithUids ?? [],
    });
    setEditorOpen(true);
  };

  const editingReadOnly = Boolean(editing && !canManageItem(editing, currentUid));

  const save = async () => {
    if (editingReadOnly) return;
    if (share.shareMode === "household" && !share.sharedHouseholdId) {
      toast.error("Please choose a household or switch to Don't share.");
      return;
    }
    if (share.shareMode === "selected" && share.sharedWithUids.length === 0) {
      toast.error("Please select at least one person to share with.");
      return;
    }

    const nextTitle = title.trim() || "Untitled note";
    setSaving(true);
    try {
      if (isPreview) {
        const next: NoteStoreRecord = {
          id: editing?.id || `preview-${Date.now()}`,
          storeKey: editing?.storeKey || `preview:preview-${Date.now()}`,
          source: "store",
          ownerId: "preview-user",
          title: nextTitle,
          body,
          noteType,
          pinned,
          ...share,
          updatedAt: new Date().toISOString(),
          createdAt: editing?.createdAt || new Date().toISOString(),
        };
        setPreviewNotes((current) => {
          if (editing?.id) return current.map((n) => (n.id === editing.id ? next : n));
          return [next, ...current];
        });
        toast.success(editing ? "Note saved" : "Note added");
      } else if (editing) {
        await liveNotes.updateNote(editing, {
          title: nextTitle,
          body,
          noteType,
          pinned,
          share,
        });
        toast.success("Note saved");
      } else {
        await liveNotes.addNote({
          title: nextTitle,
          body,
          noteType,
          pinned,
          share,
        });
        toast.success("Note added");
      }
      setEditorOpen(false);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not save note");
    } finally {
      setSaving(false);
    }
  };

  const runSummary = async (mode: "download" | "print" | "share") => {
    if (!filtered.length) {
      toast.message("Add a few notes first");
      return;
    }
    setSummaryBusy(true);
    try {
      const blob = buildHouseholdNotesPdf(filtered, { householdName, noteTypes });
      const filename = `${householdName.replace(/[^\w\- ]+/g, "").trim() || "household"}-notes.pdf`;
      if (mode === "print") {
        printNotesPdf(blob);
        toast.success("Opening print preview");
      } else if (mode === "share") {
        const result = await shareOrDownloadNotesPdf(blob, filename, { householdName });
        toast.success(
          result === "shared" ? "Ready to send" : "PDF downloaded and ready to attach",
        );
      } else {
        downloadBlob(blob, filename);
        toast.success("PDF downloaded");
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not build the PDF");
    } finally {
      setSummaryBusy(false);
    }
  };

  return (
    <div className="space-y-4" style={{ ["--sec" as string]: SEC }}>
      {/* Action bar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Button onClick={openNew}>
          <Plus /> New note
        </Button>
        <div className="flex flex-wrap items-center gap-1.5">
          <Button
            size="sm"
            variant="outline"
            className="min-h-[40px]"
            disabled={summaryBusy || !filtered.length}
            onClick={() => void runSummary("download")}
          >
            {summaryBusy ? <Loader2 className="animate-spin" /> : <FileDown />}
            Summary PDF
          </Button>
          <Button
            size="icon"
            variant="outline"
            disabled={summaryBusy || !filtered.length}
            onClick={() => void runSummary("print")}
            title="Print summary"
            aria-label="Print summary"
          >
            <Printer />
          </Button>
          <Button
            size="icon"
            variant="outline"
            disabled={summaryBusy || !filtered.length}
            onClick={() => void runSummary("share")}
            title="Email or share summary"
            aria-label="Email or share summary"
          >
            <Mail />
          </Button>
        </div>
      </div>

      {/* Filters */}
      <div className="space-y-2.5 rounded-xl border border-foreground/20 bg-card p-3 shadow-card">
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              { id: "all", label: "All notes" },
              { id: "mine", label: "My notes" },
              { id: "shared", label: "Shared with me" },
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

        <div className="flex flex-wrap gap-1.5">
          {[
            { id: "all", label: "All types" },
            ...noteTypes.map((t) => ({ id: t, label: t })),
            { id: "untyped", label: "Untyped" },
          ].map((chip) => (
            <button
              key={chip.id}
              type="button"
              onClick={() => setFilter(chip.id)}
              className={optionBlockClass(filter === chip.id)}
            >
              {chip.label}
            </button>
          ))}
        </div>
      </div>

      {/* Notes grid */}
      {loading ? (
        <div className="flex items-center justify-center gap-2 py-12 text-sm text-foreground/70">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading notes
        </div>
      ) : filtered.length === 0 ? (
        <div className="overflow-hidden rounded-xl border border-foreground/20 bg-card shadow-card">
          <div
            className="band flex items-center gap-2.5 px-4 py-3 text-white"
            style={{ backgroundColor: SEC }}
          >
            <StickyNote className="h-5 w-5" />
            <span className="font-display text-base font-bold">
              {notes.length === 0 ? "No notes yet" : "No notes match this filter"}
            </span>
          </div>
          <div className="space-y-3 p-4">
            <p className="text-sm text-foreground/85">
              {notes.length === 0
                ? "Keep private notes or share house details, bin days and codes with your household or selected people."
                : "Choose a different tag, clear your search filters or add a new note."}
            </p>
            <div className="flex flex-wrap gap-2">
              {hasGlobalFilter && onClearGlobalFilters && (
                <Button variant="outline" onClick={onClearGlobalFilters}>
                  <X /> Clear filters
                </Button>
              )}
              <Button onClick={openNew}>
                <Plus /> Write a note
              </Button>
            </div>
          </div>
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {filtered.map((note) => {
            const canManage = canManageItem(note, currentUid);
            const ShareIcon = shareModeIcon(note.shareMode);
            const shareLabel = shareSummaryText(note, currentUid, householdOptions, appUsers);
            return (
              <div
                key={note.storeKey}
                role="button"
                tabIndex={0}
                onClick={() => openEdit(note)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    openEdit(note);
                  }
                }}
                className="flex cursor-pointer flex-col rounded-xl border border-foreground/20 border-l-4 border-l-[var(--sec)] bg-card p-4 text-left shadow-card transition-colors hover:border-[var(--sec)]"
              >
                <div className="flex items-start gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      {note.pinned && <Pin className="h-3.5 w-3.5 shrink-0 text-[var(--sec)]" />}
                      <p className="truncate font-bold text-foreground">
                        {note.title || "Untitled note"}
                      </p>
                    </div>
                    <p className="mt-1 line-clamp-3 text-sm text-foreground/75">
                      {previewText(note.body)}
                    </p>
                  </div>
                  {canManage && (
                    <button
                      type="button"
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md text-foreground/60 hover:bg-destructive/10 hover:text-destructive"
                      onClick={(e) => {
                        e.stopPropagation();
                        setDeleteTarget(note);
                      }}
                      aria-label="Delete note"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>

                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-foreground/10 pt-2.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {note.noteType && (
                      <span
                        className="rounded-md px-2 py-0.5 text-[11px] font-bold text-white"
                        style={{ backgroundColor: SEC }}
                      >
                        {note.noteType}
                      </span>
                    )}
                    <span className="inline-flex items-center gap-1 rounded-md border border-foreground/20 bg-background px-2 py-0.5 text-[11px] font-semibold text-foreground">
                      <ShareIcon className="h-3 w-3" />
                      {shareLabel}
                    </span>
                  </div>
                  <span className="shrink-0 text-[11px] text-foreground/60">
                    {formatItemDate(note.updatedAt || note.createdAt)}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Note editor / viewer sheet */}
      <Sheet open={editorOpen} onOpenChange={(o) => !o && setEditorOpen(false)}>
        <SheetContent
          side="bottom"
          className="safe-bottom max-h-[92dvh] overflow-y-auto rounded-t-2xl"
          style={{ ["--sec" as string]: SEC }}
        >
          <SheetHeader className="pb-2">
            <SheetTitle className="font-display text-left">
              {editingReadOnly ? editing?.title || "Shared note" : editing ? "Edit note" : "New note"}
            </SheetTitle>
          </SheetHeader>

          {editingReadOnly && editing ? (
            <div className="space-y-4 pb-6 pt-2">
              <div className="flex flex-wrap items-center gap-2">
                {editing.noteType && (
                  <span
                    className="rounded-md px-2 py-0.5 text-xs font-bold text-white"
                    style={{ backgroundColor: SEC }}
                  >
                    {editing.noteType}
                  </span>
                )}
                <span className="rounded-md border border-foreground/20 bg-card px-2 py-0.5 text-xs font-semibold text-foreground">
                  {shareSummaryText(editing, currentUid, householdOptions, appUsers)}
                </span>
              </div>
              <div className="rounded-xl border border-foreground/20 bg-card p-4">
                <p className="whitespace-pre-wrap text-sm leading-relaxed text-foreground">
                  {editing.body || "Empty note"}
                </p>
              </div>
              <Button variant="outline" className="w-full" onClick={() => setEditorOpen(false)}>
                Close
              </Button>
            </div>
          ) : (
            <div className="space-y-4 pb-6 pt-2">
              <div className="space-y-1.5">
                <Label htmlFor="hh-note-title" className="text-[10px] font-bold uppercase tracking-[0.12em] text-foreground/70">
                  Title
                </Label>
                <Input
                  id="hh-note-title"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Bin day and recycling"
                  className="h-11 rounded-lg"
                  autoFocus
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-[10px] font-bold uppercase tracking-[0.12em] text-foreground/70">
                  Type
                </Label>
                <Select
                  value={noteType || "__none__"}
                  onValueChange={(v) => setNoteType(v === "__none__" ? "" : v)}
                >
                  <SelectTrigger className="h-11 rounded-lg">
                    <SelectValue placeholder="Choose a type" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__none__">No type</SelectItem>
                    {noteTypes.map((t) => (
                      <SelectItem key={t} value={t}>
                        {t}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <ShareSelector
                value={share}
                onChange={setShare}
                households={householdOptions}
                appUsers={appUsers}
                currentUid={currentUid}
                accentColor={SEC}
              />

              <div className="space-y-1.5">
                <Label htmlFor="hh-note-body" className="text-[10px] font-bold uppercase tracking-[0.12em] text-foreground/70">
                  Note
                </Label>
                <Textarea
                  id="hh-note-body"
                  rows={8}
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                  placeholder="Write your note here"
                  className="rounded-lg"
                />
              </div>

              <label className="flex min-h-[40px] cursor-pointer items-center gap-2.5 text-sm font-semibold text-foreground">
                <input
                  type="checkbox"
                  checked={pinned}
                  onChange={(e) => setPinned(e.target.checked)}
                  className="h-4 w-4 rounded border-foreground/30"
                />
                Pin to top
              </label>

              <div className="flex gap-2">
                <Button variant="outline" className="flex-1" onClick={() => setEditorOpen(false)}>
                  Cancel
                </Button>
                <Button className="flex-1" disabled={saving} onClick={() => void save()}>
                  {saving ? <Loader2 className="animate-spin" /> : <Plus />}
                  Save note
                </Button>
              </div>
            </div>
          )}
        </SheetContent>
      </Sheet>

      {/* Delete confirmation */}
      <AlertDialog open={Boolean(deleteTarget)} onOpenChange={(o) => !o && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this note?</AlertDialogTitle>
            <AlertDialogDescription>
              "{deleteTarget?.title || "Untitled note"}" will be permanently removed.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={async () => {
                if (!deleteTarget) return;
                try {
                  if (isPreview) {
                    setPreviewNotes((current) =>
                      current.filter((n) => n.storeKey !== deleteTarget.storeKey),
                    );
                  } else {
                    await liveNotes.deleteNote(deleteTarget);
                  }
                  toast.success("Note deleted");
                } catch (error) {
                  toast.error(error instanceof Error ? error.message : "Could not delete");
                } finally {
                  setDeleteTarget(null);
                }
              }}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
