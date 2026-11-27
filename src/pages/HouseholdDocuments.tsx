import { useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { FileText, Search, StickyNote, Tag, Users, Video, X } from "lucide-react";
import FeaturePageShell from "@/components/layout/FeaturePageShell";
import DocumentsSection from "@/components/household/DocumentsSection";
import NotesSection from "@/components/household/NotesSection";
import CamerasSection from "@/components/household/CamerasSection";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { JEWEL } from "@/lib/brandPalette";
import {
  DOC_CATEGORY_LABELS,
  isAcknowledgedBy,
  matchesCameraSearch,
  matchesDocumentSearch,
  matchesNoteSearch,
  type HouseholdGlobalFilters,
} from "@/lib/documentSharing";
import { useActiveHousehold } from "@/hooks/useActiveHousehold";
import { useMyHouseholds } from "@/hooks/useHouseholds";
import { useAppUsers } from "@/hooks/useAppUsers";
import {
  useSharedCameras,
  useUserDocumentStore,
  useUserNotesStore,
} from "@/hooks/useDocumentStore";
import type { HouseholdDocCategory } from "@/types/app";

const SECTIONS = [
  {
    id: "documents" as const,
    label: "Documents",
    description: "Upload files, control who can view them, acknowledge items and reply to comments.",
    icon: FileText,
    color: JEWEL.petrol,
  },
  {
    id: "notes" as const,
    label: "Notes",
    description: "Keep private notes or share details with your household or selected people.",
    icon: StickyNote,
    color: JEWEL.bronze,
  },
  {
    id: "cameras" as const,
    label: "Cameras",
    description: "Watch live camera feeds and control sharing per camera.",
    icon: Video,
    color: JEWEL.cobalt,
  },
];

const DOC_CATEGORIES = Object.keys(DOC_CATEGORY_LABELS) as HouseholdDocCategory[];

type SectionId = (typeof SECTIONS)[number]["id"];

function isValidSection(value: string | null): value is SectionId {
  return value === "documents" || value === "notes" || value === "cameras";
}

export default function HouseholdDocuments() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialTab = searchParams.get("tab");
  const [activeSection, setActiveSection] = useState<SectionId>(
    isValidSection(initialTab) ? initialTab : "documents",
  );
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<HouseholdDocCategory | "all">("all");
  const [userId, setUserId] = useState<string | "all">("all");

  const { documents, currentUid } = useUserDocumentStore();
  const { notes } = useUserNotesStore();
  const { cameras } = useSharedCameras();
  const { availableHouseholds } = useActiveHousehold();
  const { households: myHouseholds } = useMyHouseholds();
  const appUsers = useAppUsers();

  const households = useMemo(() => {
    const memberMap = new Map(myHouseholds.map((h) => [h.id, h.memberIds]));
    return availableHouseholds.map((h) => ({
      id: h.id,
      name: h.name,
      memberIds: memberMap.get(h.id),
    }));
  }, [availableHouseholds, myHouseholds]);

  const globalFilters = useMemo<HouseholdGlobalFilters>(
    () => ({ query, category, userId }),
    [query, category, userId],
  );

  const searchContext = useMemo(
    () => ({ appUsers, households }),
    [appUsers, households],
  );

  const hasFilters = Boolean(query.trim()) || category !== "all" || userId !== "all";

  const clearFilters = () => {
    setQuery("");
    setCategory("all");
    setUserId("all");
  };

  const matchingDocs = useMemo(
    () => documents.filter((d) => matchesDocumentSearch(d, globalFilters, searchContext)),
    [documents, globalFilters, searchContext],
  );

  const unacknowledgedCount = useMemo(
    () => matchingDocs.filter((d) => !isAcknowledgedBy(d, currentUid)).length,
    [matchingDocs, currentUid],
  );

  const matchingNotesCount = useMemo(
    () => notes.filter((n) => matchesNoteSearch(n, globalFilters, searchContext)).length,
    [notes, globalFilters, searchContext],
  );

  const matchingCamerasCount = useMemo(
    () => cameras.filter((c) => matchesCameraSearch(c, globalFilters, searchContext)).length,
    [cameras, globalFilters, searchContext],
  );

  const current = SECTIONS.find((s) => s.id === activeSection) ?? SECTIONS[0];
  const CurrentIcon = current.icon;

  const selectSection = (id: SectionId) => {
    setActiveSection(id);
    const next = new URLSearchParams(searchParams);
    if (id === "documents") next.delete("tab");
    else next.set("tab", id);
    setSearchParams(next, { replace: true });
  };

  const handleCategoryChange = (nextCat: HouseholdDocCategory | "all") => {
    setCategory(nextCat);
    if (nextCat !== "all" && activeSection !== "documents") {
      selectSection("documents");
    }
  };

  const sectionCount = (id: SectionId) => {
    if (id === "documents") return matchingDocs.length;
    if (id === "notes") return matchingNotesCount;
    return matchingCamerasCount;
  };

  return (
    <FeaturePageShell
      title="Household Documents"
      subtitle="Your personal and shared documents, notes and cameras"
    >
      <div className="space-y-4">
        {/* Global search & filter bar */}
        <section
          aria-label="Global search"
          className="overflow-hidden rounded-xl border border-foreground/20 bg-card shadow-card"
        >
          <div
            className="band flex items-center justify-between gap-2 px-4 py-2.5 text-white"
            style={{ backgroundColor: JEWEL.ink }}
          >
            <div className="flex items-center gap-2">
              <Search className="h-4 w-4 shrink-0" />
              <span className="text-[11px] font-bold uppercase tracking-[0.12em]">
                Global search
              </span>
            </div>
            {hasFilters && (
              <button
                type="button"
                onClick={clearFilters}
                className="inline-flex min-h-[32px] items-center gap-1 rounded-md bg-black/25 px-2.5 text-[11px] font-bold text-white hover:bg-black/40"
              >
                <X className="h-3.5 w-3.5" />
                Clear all
              </button>
            )}
          </div>

          <div className="space-y-2.5 p-3">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-foreground/60" />
              <Input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search by filename, category or person"
                aria-label="Search household documents by filename, category or person"
                className="h-11 rounded-lg pl-9 pr-11 text-sm"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery("")}
                  aria-label="Clear search text"
                  className="absolute right-1 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-md text-foreground/70 hover:text-foreground"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <div className="space-y-1">
                <label className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.12em] text-foreground/70">
                  <Tag className="h-3 w-3" />
                  Category
                </label>
                <Select
                  value={category}
                  onValueChange={(value) =>
                    handleCategoryChange(value as HouseholdDocCategory | "all")
                  }
                >
                  <SelectTrigger
                    aria-label="Filter by category"
                    className="h-11 rounded-lg border-foreground/20 bg-background text-sm font-medium"
                  >
                    <SelectValue placeholder="All categories" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All categories</SelectItem>
                    {DOC_CATEGORIES.map((cat) => (
                      <SelectItem key={cat} value={cat}>
                        {DOC_CATEGORY_LABELS[cat]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1">
                <label className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.12em] text-foreground/70">
                  <Users className="h-3 w-3" />
                  Associated user
                </label>
                <Select
                  value={userId}
                  onValueChange={(value) => setUserId(value)}
                >
                  <SelectTrigger
                    aria-label="Filter by associated user"
                    className="h-11 rounded-lg border-foreground/20 bg-background text-sm font-medium"
                  >
                    <SelectValue placeholder="All users" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All users</SelectItem>
                    {appUsers.map((person) => (
                      <SelectItem key={person.id} value={person.id}>
                        {person.id === currentUid ? `${person.name} (You)` : person.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            {hasFilters && (
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-foreground/15 pt-2.5 text-xs">
                <p className="font-semibold text-foreground">
                  Matches: {matchingDocs.length}{" "}
                  {matchingDocs.length === 1 ? "document" : "documents"},{" "}
                  {matchingNotesCount} {matchingNotesCount === 1 ? "note" : "notes"} and{" "}
                  {matchingCamerasCount}{" "}
                  {matchingCamerasCount === 1 ? "camera" : "cameras"}.
                </p>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="min-h-[36px]"
                  onClick={clearFilters}
                >
                  <X /> Clear filters
                </Button>
              </div>
            )}
          </div>
        </section>

        {/* Solid jewel stat blocks */}
        <div className="grid grid-cols-3 gap-2">
          <button
            type="button"
            onClick={() => selectSection("documents")}
            className="btn-edge rounded-lg p-3 text-left text-white"
            style={{ backgroundColor: JEWEL.petrol }}
          >
            <p className="text-[10px] font-bold uppercase tracking-[0.12em] opacity-85">
              {hasFilters ? "Matching docs" : "To review"}
            </p>
            <p className="mt-1 font-display text-2xl font-bold leading-none tabular-nums">
              {hasFilters ? matchingDocs.length : unacknowledgedCount}
            </p>
          </button>

          <button
            type="button"
            onClick={() => selectSection("notes")}
            className="btn-edge rounded-lg p-3 text-left text-white"
            style={{ backgroundColor: JEWEL.bronze }}
          >
            <p className="text-[10px] font-bold uppercase tracking-[0.12em] opacity-85">
              Notes
            </p>
            <p className="mt-1 font-display text-2xl font-bold leading-none tabular-nums">
              {matchingNotesCount}
            </p>
          </button>

          <button
            type="button"
            onClick={() => selectSection("cameras")}
            className="btn-edge rounded-lg p-3 text-left text-white"
            style={{ backgroundColor: JEWEL.cobalt }}
          >
            <p className="text-[10px] font-bold uppercase tracking-[0.12em] opacity-85">
              Cameras
            </p>
            <p className="mt-1 font-display text-2xl font-bold leading-none tabular-nums">
              {matchingCamerasCount}
            </p>
          </button>
        </div>

        {/* Section switcher option blocks */}
        <div className="grid grid-cols-3 gap-2">
          {SECTIONS.map((sec) => {
            const Icon = sec.icon;
            const active = sec.id === activeSection;
            const count = sectionCount(sec.id);
            return (
              <button
                key={sec.id}
                type="button"
                onClick={() => selectSection(sec.id)}
                style={active ? { backgroundColor: sec.color, borderColor: sec.color } : undefined}
                className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-md border px-2.5 py-2 text-xs font-bold transition-colors ${
                  active
                    ? "btn-edge text-white"
                    : "border-foreground/20 bg-card text-foreground hover:border-foreground/50"
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="truncate">{sec.label}</span>
                {hasFilters && (
                  <span
                    className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold tabular-nums ${
                      active ? "bg-black/25 text-white" : "bg-foreground/10 text-foreground"
                    }`}
                  >
                    {count}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Active section card with jewel band header */}
        <section
          className="overflow-hidden rounded-xl border border-foreground/20 bg-card shadow-card"
          style={{ ["--sec" as string]: current.color }}
        >
          <div
            className="band flex items-center gap-3 px-4 py-3 text-white"
            style={{ backgroundColor: current.color }}
          >
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-black/20">
              <CurrentIcon className="h-5 w-5" />
            </div>
            <div className="min-w-0 flex-1">
              <h2 className="font-display text-lg font-bold leading-tight">{current.label}</h2>
              <p className="mt-0.5 text-xs text-white/85">{current.description}</p>
            </div>
          </div>

          <div className="p-4">
            {activeSection === "documents" && (
              <DocumentsSection
                globalFilters={globalFilters}
                onCategoryChange={handleCategoryChange}
                onClearGlobalFilters={clearFilters}
              />
            )}
            {activeSection === "notes" && (
              <NotesSection
                globalFilters={globalFilters}
                onClearGlobalFilters={clearFilters}
              />
            )}
            {activeSection === "cameras" && (
              <CamerasSection
                globalFilters={globalFilters}
                onClearGlobalFilters={clearFilters}
              />
            )}
          </div>
        </section>
      </div>
    </FeaturePageShell>
  );
}
