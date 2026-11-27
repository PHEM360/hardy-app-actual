import type { HouseholdDocument, HouseholdNote } from "@/types/app";
import type { Camera } from "@/hooks/useCameras";

export type ShareMode = "private" | "household" | "selected";

export type StoreSource = "store" | "legacy-household";

export interface DocumentComment {
  id: string;
  authorId: string;
  authorName: string;
  text: string;
  createdAt: string;
  parentId?: string | null;
}

export interface ShareConfig {
  shareMode: ShareMode;
  sharedHouseholdId: string | null;
  sharedWithUids: string[];
}

export const DEFAULT_SHARE_CONFIG: ShareConfig = {
  shareMode: "private",
  sharedHouseholdId: null,
  sharedWithUids: [],
};

export interface ShareFields extends ShareConfig {
  ownerId: string;
  ownerName?: string;
}

export interface SharedDocumentItem extends HouseholdDocument, ShareFields {
  id: string;
  source: StoreSource;
  legacyHouseholdId?: string;
  acknowledgedBy?: Record<string, string>;
  comments?: DocumentComment[];
}

export interface SharedNoteItem extends HouseholdNote, ShareFields {
  id: string;
  source: StoreSource;
  legacyHouseholdId?: string;
}

export interface SharedCameraItem extends Camera, ShareFields {
  id: string;
  source: StoreSource;
  legacyHouseholdId?: string;
}

export interface CommentThread {
  comment: DocumentComment;
  replies: DocumentComment[];
}

/**
 * Normalises sharing fields so Firestore rules and queries remain strictly
 * consistent across documents, notes and cameras.
 */
export function normalizeSharePayload(
  shareMode: ShareMode,
  sharedHouseholdId: string | null | undefined,
  sharedWithUids: string[] | undefined,
  ownerId: string,
): ShareConfig {
  const cleanHouseholdId = sharedHouseholdId?.trim() || null;
  if (shareMode === "household") {
    if (!cleanHouseholdId) {
      return { shareMode: "private", sharedHouseholdId: null, sharedWithUids: [] };
    }
    return {
      shareMode: "household",
      sharedHouseholdId: cleanHouseholdId,
      sharedWithUids: [],
    };
  }
  if (shareMode === "selected") {
    const unique = Array.from(
      new Set((sharedWithUids ?? []).map((u) => u.trim()).filter((u) => Boolean(u) && u !== ownerId)),
    );
    return {
      shareMode: "selected",
      sharedHouseholdId: null,
      sharedWithUids: unique,
    };
  }
  return {
    shareMode: "private",
    sharedHouseholdId: null,
    sharedWithUids: [],
  };
}

export function isAcknowledgedBy(
  doc: Pick<SharedDocumentItem, "acknowledgedBy">,
  uid: string | null | undefined,
): boolean {
  if (!uid) return false;
  return Boolean(doc.acknowledgedBy && doc.acknowledgedBy[uid]);
}

export function filterDocumentsByAck<T extends Pick<SharedDocumentItem, "acknowledgedBy">>(
  docs: T[],
  uid: string | null | undefined,
  showAcknowledged: boolean,
): T[] {
  if (showAcknowledged || !uid) return docs;
  return docs.filter((d) => !isAcknowledgedBy(d, uid));
}

export function groupCommentThreads(comments: DocumentComment[] | undefined): CommentThread[] {
  if (!comments?.length) return [];
  const sorted = [...comments].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const byId = new Map(sorted.map((c) => [c.id, c]));
  const topLevel: DocumentComment[] = [];
  const repliesByParent = new Map<string, DocumentComment[]>();

  for (const c of sorted) {
    if (c.parentId && byId.has(c.parentId)) {
      const list = repliesByParent.get(c.parentId) ?? [];
      list.push(c);
      repliesByParent.set(c.parentId, list);
    } else {
      topLevel.push(c);
    }
  }

  return topLevel.map((comment) => ({
    comment,
    replies: repliesByParent.get(comment.id) ?? [],
  }));
}

export function canManageItem(
  item: Pick<ShareFields, "ownerId"> & { source?: StoreSource },
  currentUid: string | null | undefined,
): boolean {
  if (!currentUid) return false;
  if (item.source === "legacy-household") return true;
  if (!item.ownerId) return true;
  return item.ownerId === currentUid;
}

export function shareSummaryText(
  item: Pick<ShareFields, "ownerId" | "ownerName" | "shareMode" | "sharedHouseholdId" | "sharedWithUids">,
  currentUid: string | null | undefined,
  households: { id: string; name: string }[],
  appUsers: { id: string; name: string }[],
): string {
  const isOwner = !item.ownerId || item.ownerId === currentUid;
  const householdName = item.sharedHouseholdId
    ? households.find((h) => h.id === item.sharedHouseholdId)?.name || "Household"
    : "Household";

  if (!isOwner) {
    const sender =
      item.ownerName ||
      appUsers.find((u) => u.id === item.ownerId)?.name ||
      "Family member";
    if (item.shareMode === "household") {
      return `From ${sender} · ${householdName}`;
    }
    return `Shared by ${sender}`;
  }

  if (item.shareMode === "private") return "Only you";
  if (item.shareMode === "household") return `Household · ${householdName}`;

  const count = item.sharedWithUids.length;
  if (count === 0) return "Only you";
  if (count === 1) {
    const person = appUsers.find((u) => u.id === item.sharedWithUids[0])?.name || "1 person";
    return `Shared with ${person}`;
  }
  return `Shared with ${count} people`;
}

export function extractTimeMs(value: unknown): number {
  if (!value) return 0;
  if (typeof value === "number") return Number.isFinite(value) ? value : 0;
  if (typeof value === "string") {
    const t = new Date(value).getTime();
    return Number.isFinite(t) ? t : 0;
  }
  const obj = value as { toMillis?: () => number; seconds?: number };
  if (typeof obj.toMillis === "function") return obj.toMillis();
  if (typeof obj.seconds === "number") return obj.seconds * 1000;
  return 0;
}

export function formatItemDate(value: unknown): string {
  const ms = extractTimeMs(value);
  if (!ms) return "";
  return new Date(ms).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export function formatCommentTime(iso: string): string {
  const ms = extractTimeMs(iso);
  if (!ms) return "";
  return new Date(ms).toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export const DOC_CATEGORY_LABELS: Record<HouseholdDocument["category"], string> = {
  receipt: "Receipt",
  warranty: "Warranty",
  certificate: "Certificate",
  manual: "Manual",
  insurance: "Insurance",
  contract: "Contract",
  other: "Other",
};

export interface HouseholdSearchUser {
  id: string;
  name: string;
  email?: string;
}

export interface HouseholdSearchHousehold {
  id: string;
  name: string;
  memberIds?: string[];
}

export interface HouseholdSearchContext {
  appUsers: HouseholdSearchUser[];
  households?: HouseholdSearchHousehold[];
}

export interface HouseholdGlobalFilters {
  query: string;
  category: HouseholdDocument["category"] | "all";
  userId: string | "all";
}

function tokenizeQuery(query: string): string[] {
  return query
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean);
}

/**
 * Returns every user ID associated with a shared document, note or camera:
 * owner, explicitly shared recipients, household members (for household-shared items),
 * plus document acknowledgers and comment authors.
 */
export function getAssociatedUserIds(
  item: Pick<ShareFields, "ownerId" | "shareMode" | "sharedHouseholdId" | "sharedWithUids"> & {
    acknowledgedBy?: Record<string, string>;
    comments?: DocumentComment[];
    createdBy?: string;
    updatedBy?: string;
  },
  households?: HouseholdSearchHousehold[],
): Set<string> {
  const ids = new Set<string>();
  if (item.ownerId) ids.add(item.ownerId);
  if (item.createdBy) ids.add(item.createdBy);
  if (item.updatedBy) ids.add(item.updatedBy);
  for (const uid of item.sharedWithUids ?? []) {
    if (uid) ids.add(uid);
  }
  if (item.shareMode === "household" && item.sharedHouseholdId && households?.length) {
    const hh = households.find((h) => h.id === item.sharedHouseholdId);
    for (const memberId of hh?.memberIds ?? []) {
      if (memberId) ids.add(memberId);
    }
  }
  if (item.acknowledgedBy) {
    for (const uid of Object.keys(item.acknowledgedBy)) {
      if (uid) ids.add(uid);
    }
  }
  for (const c of item.comments ?? []) {
    if (c.authorId) ids.add(c.authorId);
  }
  return ids;
}

function collectAssociatedUserSearchTokens(
  item: Pick<ShareFields, "ownerId" | "ownerName" | "shareMode" | "sharedHouseholdId" | "sharedWithUids"> & {
    acknowledgedBy?: Record<string, string>;
    comments?: DocumentComment[];
    createdBy?: string;
    updatedBy?: string;
  },
  ctx: HouseholdSearchContext,
): string[] {
  const tokens: string[] = [];
  if (item.ownerName) tokens.push(item.ownerName);

  const userById = new Map(ctx.appUsers.map((u) => [u.id, u]));
  const ids = getAssociatedUserIds(item, ctx.households);
  for (const uid of ids) {
    const user = userById.get(uid);
    if (user?.name) tokens.push(user.name);
    if (user?.email) tokens.push(user.email);
  }

  for (const c of item.comments ?? []) {
    if (c.authorName) tokens.push(c.authorName);
  }

  if (item.shareMode === "household" && item.sharedHouseholdId && ctx.households?.length) {
    const hh = ctx.households.find((h) => h.id === item.sharedHouseholdId);
    if (hh?.name) tokens.push(hh.name);
  }

  return tokens;
}

function matchesAllTokens(haystackParts: (string | undefined | null)[], tokens: string[]): boolean {
  if (tokens.length === 0) return true;
  const haystack = haystackParts.filter(Boolean).join(" ").toLowerCase();
  return tokens.every((token) => haystack.includes(token));
}

export function matchesDocumentSearch(
  doc: Pick<
    SharedDocumentItem,
    | "name"
    | "category"
    | "notes"
    | "fileName"
    | "fileNames"
    | "ownerId"
    | "ownerName"
    | "shareMode"
    | "sharedHouseholdId"
    | "sharedWithUids"
    | "acknowledgedBy"
    | "comments"
  >,
  filters: HouseholdGlobalFilters,
  ctx: HouseholdSearchContext,
): boolean {
  if (filters.category !== "all" && doc.category !== filters.category) {
    return false;
  }
  if (filters.userId !== "all") {
    const associated = getAssociatedUserIds(doc, ctx.households);
    if (!associated.has(filters.userId)) return false;
  }
  const tokens = tokenizeQuery(filters.query);
  if (tokens.length === 0) return true;

  const userTokens = collectAssociatedUserSearchTokens(doc, ctx);
  const categoryLabel = DOC_CATEGORY_LABELS[doc.category] ?? doc.category;
  return matchesAllTokens(
    [
      doc.name,
      doc.fileName,
      ...(doc.fileNames ?? []),
      doc.category,
      categoryLabel,
      doc.notes,
      ...userTokens,
    ],
    tokens,
  );
}

export function matchesNoteSearch(
  note: Pick<
    SharedNoteItem,
    | "title"
    | "body"
    | "noteType"
    | "ownerId"
    | "ownerName"
    | "shareMode"
    | "sharedHouseholdId"
    | "sharedWithUids"
    | "createdBy"
    | "updatedBy"
  >,
  filters: Pick<HouseholdGlobalFilters, "query" | "userId">,
  ctx: HouseholdSearchContext,
): boolean {
  if (filters.userId !== "all") {
    const associated = getAssociatedUserIds(note, ctx.households);
    if (!associated.has(filters.userId)) return false;
  }
  const tokens = tokenizeQuery(filters.query);
  if (tokens.length === 0) return true;

  const userTokens = collectAssociatedUserSearchTokens(note, ctx);
  return matchesAllTokens(
    [note.title, note.body, note.noteType, ...userTokens],
    tokens,
  );
}

export function matchesCameraSearch(
  camera: Pick<
    SharedCameraItem,
    | "name"
    | "location"
    | "streamType"
    | "notes"
    | "ownerId"
    | "ownerName"
    | "shareMode"
    | "sharedHouseholdId"
    | "sharedWithUids"
  >,
  filters: Pick<HouseholdGlobalFilters, "query" | "userId">,
  ctx: HouseholdSearchContext,
): boolean {
  if (filters.userId !== "all") {
    const associated = getAssociatedUserIds(camera, ctx.households);
    if (!associated.has(filters.userId)) return false;
  }
  const tokens = tokenizeQuery(filters.query);
  if (tokens.length === 0) return true;

  const userTokens = collectAssociatedUserSearchTokens(camera, ctx);
  return matchesAllTokens(
    [camera.name, camera.location, camera.streamType, camera.notes, ...userTokens],
    tokens,
  );
}

