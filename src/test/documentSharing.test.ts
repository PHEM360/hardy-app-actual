import { describe, expect, it } from "vitest";
import {
  canManageItem,
  filterDocumentsByAck,
  getAssociatedUserIds,
  groupCommentThreads,
  isAcknowledgedBy,
  matchesCameraSearch,
  matchesDocumentSearch,
  matchesNoteSearch,
  normalizeSharePayload,
  shareSummaryText,
  type DocumentComment,
} from "@/lib/documentSharing";
import { DEFAULT_HOME_TILE_ORDER, HOME_TILE_BY_ID, mergeHomeTilesState } from "@/lib/homeLayout";

describe("normalizeSharePayload", () => {
  it("clears household and selected users when private", () => {
    expect(normalizeSharePayload("private", "hh-1", ["u2", "u3"], "u1")).toEqual({
      shareMode: "private",
      sharedHouseholdId: null,
      sharedWithUids: [],
    });
  });

  it("keeps household id and clears selected users when household", () => {
    expect(normalizeSharePayload("household", "hh-1", ["u2"], "u1")).toEqual({
      shareMode: "household",
      sharedHouseholdId: "hh-1",
      sharedWithUids: [],
    });
  });

  it("falls back to private when household mode has no household id", () => {
    expect(normalizeSharePayload("household", null, ["u2"], "u1")).toEqual({
      shareMode: "private",
      sharedHouseholdId: null,
      sharedWithUids: [],
    });
  });

  it("deduplicates selected users and strips ownerId", () => {
    expect(normalizeSharePayload("selected", "hh-1", ["u1", "u2", "u2", "u3", ""], "u1")).toEqual({
      shareMode: "selected",
      sharedHouseholdId: null,
      sharedWithUids: ["u2", "u3"],
    });
  });
});

describe("acknowledgements", () => {
  const docs = [
    { id: "d1", acknowledgedBy: { u1: "2026-01-01T10:00:00Z" } },
    { id: "d2", acknowledgedBy: { u2: "2026-01-02T10:00:00Z" } },
    { id: "d3", acknowledgedBy: {} },
  ];

  it("detects per-user acknowledgement", () => {
    expect(isAcknowledgedBy(docs[0], "u1")).toBe(true);
    expect(isAcknowledgedBy(docs[0], "u2")).toBe(false);
    expect(isAcknowledgedBy(docs[1], "u1")).toBe(false);
  });

  it("hides acknowledged documents by default and reveals them when showAcknowledged is true", () => {
    expect(filterDocumentsByAck(docs, "u1", false).map((d) => d.id)).toEqual(["d2", "d3"]);
    expect(filterDocumentsByAck(docs, "u1", true).map((d) => d.id)).toEqual(["d1", "d2", "d3"]);
  });
});

describe("groupCommentThreads", () => {
  it("groups replies beneath their parent comment in chronological order", () => {
    const comments: DocumentComment[] = [
      { id: "r2", authorId: "u1", authorName: "Chris", text: "Thanks!", createdAt: "2026-01-01T12:00:00Z", parentId: "c1" },
      { id: "c2", authorId: "u2", authorName: "Sarah", text: "Second note", createdAt: "2026-01-01T13:00:00Z", parentId: null },
      { id: "c1", authorId: "u1", authorName: "Chris", text: "Please check this", createdAt: "2026-01-01T10:00:00Z", parentId: null },
      { id: "r1", authorId: "u2", authorName: "Sarah", text: "Checked it", createdAt: "2026-01-01T11:00:00Z", parentId: "c1" },
    ];

    const threads = groupCommentThreads(comments);
    expect(threads).toHaveLength(2);
    expect(threads[0].comment.id).toBe("c1");
    expect(threads[0].replies.map((r) => r.id)).toEqual(["r1", "r2"]);
    expect(threads[1].comment.id).toBe("c2");
    expect(threads[1].replies).toEqual([]);
  });

  it("promotes orphaned replies to top level if parent was removed", () => {
    const comments: DocumentComment[] = [
      { id: "r1", authorId: "u2", authorName: "Sarah", text: "Orphan reply", createdAt: "2026-01-01T11:00:00Z", parentId: "missing" },
    ];
    const threads = groupCommentThreads(comments);
    expect(threads).toHaveLength(1);
    expect(threads[0].comment.id).toBe("r1");
  });
});

describe("shareSummaryText and permissions", () => {
  const households = [{ id: "hh-1", name: "Ash Grove" }];
  const users = [
    { id: "u1", name: "Chris" },
    { id: "u2", name: "Sarah" },
    { id: "u3", name: "Alex" },
  ];

  it("formats owner labels for private, household and selected users", () => {
    expect(
      shareSummaryText(
        { ownerId: "u1", shareMode: "private", sharedHouseholdId: null, sharedWithUids: [] },
        "u1",
        households,
        users,
      ),
    ).toBe("Only you");

    expect(
      shareSummaryText(
        { ownerId: "u1", shareMode: "household", sharedHouseholdId: "hh-1", sharedWithUids: [] },
        "u1",
        households,
        users,
      ),
    ).toBe("Household · Ash Grove");

    expect(
      shareSummaryText(
        { ownerId: "u1", shareMode: "selected", sharedHouseholdId: null, sharedWithUids: ["u2"] },
        "u1",
        households,
        users,
      ),
    ).toBe("Shared with Sarah");

    expect(
      shareSummaryText(
        { ownerId: "u1", shareMode: "selected", sharedHouseholdId: null, sharedWithUids: ["u2", "u3"] },
        "u1",
        households,
        users,
      ),
    ).toBe("Shared with 2 people");
  });

  it("formats recipient labels and enforces owner management", () => {
    expect(
      shareSummaryText(
        { ownerId: "u2", ownerName: "Sarah", shareMode: "selected", sharedHouseholdId: null, sharedWithUids: ["u1"] },
        "u1",
        households,
        users,
      ),
    ).toBe("Shared by Sarah");

    expect(canManageItem({ ownerId: "u1", source: "store" }, "u1")).toBe(true);
    expect(canManageItem({ ownerId: "u2", source: "store" }, "u1")).toBe(false);
    expect(canManageItem({ ownerId: "", source: "legacy-household" }, "u1")).toBe(true);
  });
});

describe("Home tiles configuration", () => {
  it("renames households to Household Bills and includes Household Documents", () => {
    expect(HOME_TILE_BY_ID.households?.label).toBe("Household Bills");
    expect(HOME_TILE_BY_ID.households?.route).toBe("/households");
    expect(HOME_TILE_BY_ID.household_documents?.label).toBe("Household Documents");
    expect(HOME_TILE_BY_ID.household_documents?.route).toBe("/household-documents");
    expect(DEFAULT_HOME_TILE_ORDER).toContain("household_documents");

    const merged = mergeHomeTilesState({ order: ["households"] });
    expect(merged.order).toContain("household_documents");
  });
});

describe("global search and associated user filtering", () => {
  const ctx = {
    appUsers: [
      { id: "u1", name: "Chris Hardy", email: "chris@hardy.example" },
      { id: "u2", name: "Sarah Hardy", email: "sarah@hardy.example" },
      { id: "u3", name: "Alex Reid", email: "alex@reid.example" },
      { id: "u4", name: "Maya Patel", email: "maya@patel.example" },
    ],
    households: [
      { id: "hh-1", name: "Ash Grove", memberIds: ["u1", "u2"] },
    ],
  };

  const docs = [
    {
      name: "Boiler Service 2026",
      category: "certificate" as const,
      notes: "Annual gas safety inspection",
      fileName: "boiler-gas-cert-2026.pdf",
      fileNames: ["boiler-gas-cert-2026.pdf", "engineer-invoice.pdf"],
      ownerId: "u1",
      ownerName: "Chris Hardy",
      shareMode: "household" as const,
      sharedHouseholdId: "hh-1",
      sharedWithUids: [],
      acknowledgedBy: { u2: "2026-02-01T09:00:00Z" },
      comments: [
        {
          id: "c1",
          authorId: "u3",
          authorName: "Alex Reid",
          text: "Filed for next year",
          createdAt: "2026-02-02T10:00:00Z",
          parentId: null,
        },
      ],
    },
    {
      name: "Dishwasher Cover",
      category: "warranty" as const,
      notes: "5 year extended protection",
      fileName: "bosch-warranty.pdf",
      fileNames: ["bosch-warranty.pdf"],
      ownerId: "u2",
      ownerName: "Sarah Hardy",
      shareMode: "selected" as const,
      sharedHouseholdId: null,
      sharedWithUids: ["u4"],
      acknowledgedBy: {},
      comments: [],
    },
    {
      name: "Private Tax Return",
      category: "other" as const,
      notes: "Personal copy",
      fileName: "hmrc-sa100.pdf",
      fileNames: ["hmrc-sa100.pdf"],
      ownerId: "u1",
      ownerName: "Chris Hardy",
      shareMode: "private" as const,
      sharedHouseholdId: null,
      sharedWithUids: [],
      acknowledgedBy: {},
      comments: [],
    },
  ];

  it("collects owner, shared recipients, household members, acknowledgers, and comment authors", () => {
    const boilerUsers = getAssociatedUserIds(docs[0], ctx.households);
    expect(Array.from(boilerUsers).sort()).toEqual(["u1", "u2", "u3"]);

    const warrantyUsers = getAssociatedUserIds(docs[1], ctx.households);
    expect(Array.from(warrantyUsers).sort()).toEqual(["u2", "u4"]);

    const privateUsers = getAssociatedUserIds(docs[2], ctx.households);
    expect(Array.from(privateUsers)).toEqual(["u1"]);
  });

  it("filters documents by primary filename and multi-file attachment names", () => {
    expect(
      docs
        .filter((d) => matchesDocumentSearch(d, { query: "engineer-invoice", category: "all", userId: "all" }, ctx))
        .map((d) => d.name),
    ).toEqual(["Boiler Service 2026"]);

    expect(
      docs
        .filter((d) => matchesDocumentSearch(d, { query: "BOSCH-WARRANTY.PDF", category: "all", userId: "all" }, ctx))
        .map((d) => d.name),
    ).toEqual(["Dishwasher Cover"]);
  });

  it("filters documents by category selector and by typing the category name", () => {
    expect(
      docs
        .filter((d) => matchesDocumentSearch(d, { query: "", category: "warranty", userId: "all" }, ctx))
        .map((d) => d.name),
    ).toEqual(["Dishwasher Cover"]);

    expect(
      docs
        .filter((d) => matchesDocumentSearch(d, { query: "certificate", category: "all", userId: "all" }, ctx))
        .map((d) => d.name),
    ).toEqual(["Boiler Service 2026"]);
  });

  it("filters documents by associated user selector, typed user name or email, and combined tokens", () => {
    expect(
      docs
        .filter((d) => matchesDocumentSearch(d, { query: "", category: "all", userId: "u4" }, ctx))
        .map((d) => d.name),
    ).toEqual(["Dishwasher Cover"]);

    expect(
      docs
        .filter((d) => matchesDocumentSearch(d, { query: "", category: "all", userId: "u2" }, ctx))
        .map((d) => d.name),
    ).toEqual(["Boiler Service 2026", "Dishwasher Cover"]);

    expect(
      docs
        .filter((d) => matchesDocumentSearch(d, { query: "alex@reid.example", category: "all", userId: "all" }, ctx))
        .map((d) => d.name),
    ).toEqual(["Boiler Service 2026"]);

    expect(
      docs
        .filter((d) => matchesDocumentSearch(d, { query: "warranty maya", category: "all", userId: "all" }, ctx))
        .map((d) => d.name),
    ).toEqual(["Dishwasher Cover"]);
  });

  it("filters notes and cameras by text and associated user", () => {
    const note = {
      title: "Bins and recycling",
      body: "Blue bin every alternate Thursday",
      noteType: "household" as const,
      ownerId: "u1",
      ownerName: "Chris Hardy",
      shareMode: "household" as const,
      sharedHouseholdId: "hh-1",
      sharedWithUids: [],
      createdBy: "u1",
      updatedBy: "u2",
    };

    expect(matchesNoteSearch(note, { query: "thursday sarah", userId: "u2" }, ctx)).toBe(true);
    expect(matchesNoteSearch(note, { query: "thursday", userId: "u4" }, ctx)).toBe(false);

    const camera = {
      name: "Front Porch",
      location: "Driveway",
      streamType: "hls" as const,
      notes: "Motion alerts on",
      ownerId: "u2",
      ownerName: "Sarah Hardy",
      shareMode: "selected" as const,
      sharedHouseholdId: null,
      sharedWithUids: ["u3"],
    };

    expect(matchesCameraSearch(camera, { query: "driveway alex", userId: "u3" }, ctx)).toBe(true);
    expect(matchesCameraSearch(camera, { query: "garden", userId: "all" }, ctx)).toBe(false);
    expect(matchesCameraSearch(camera, { query: "", userId: "u1" }, ctx)).toBe(false);
  });
});

