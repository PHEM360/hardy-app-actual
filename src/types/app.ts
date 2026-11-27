import { ReactNode } from "react";
import type { CalendarMessagePlan } from "@/lib/eventMessages";

export type UserRole = "super_admin" | "admin" | "member";

export type FeatureKey =
  | "finance_personal"
  | "finance_household"
  | "inheritance_tax"
  | "households"
  | "pets"
  | "weight_tracking"
  | "tattersalls"
  | "tasks"
  | "companies"
  | "calendar"
  | "ai_analysis"
  | "annual_leave"
  | "holidays"
  | "notes"
  | "photos"
  | "email"
  | "admin"
  | "softphone";

export type AvatarType = "initials" | "emoji" | "image";

export interface AvatarConfig {
  type: AvatarType;
  emoji?: string;
  imageUrl?: string;
  initials?: string;
  bgColor?: string;
  textColor?: string;
}

export type LanguageStyle = "default" | "sassy" | "loving" | "funny" | "formal";

export interface UserStylePreferences {
  languageStyle: LanguageStyle;
  themeEmojis?: string[]; // e.g. ["🐴", "🌾", "🚜"] for Sarah
  themeKeywords?: string[]; // e.g. ["horses", "farming"]
}

export interface User {
  id: string;
  firstName: string;
  surname: string;
  displayName?: string;
  email: string;
  role: UserRole;
  avatar: AvatarConfig;
  householdId?: string;
  enabledFeatures: FeatureKey[];
  suspended: boolean;
  lastLogin?: Date;
  stylePreferences?: UserStylePreferences;
}

export interface FeatureModule {
  key: FeatureKey;
  label: string;
  description: string;
  icon: string;
  route: string;
  color: "primary" | "secondary" | "success" | "warning" | "info" | "destructive";
}

export const FEATURE_MODULES: FeatureModule[] = [
  {
    key: "finance_personal",
    label: "My Finance",
    description: "Track accounts, balances & spending",
    icon: "wallet",
    route: "/finance",
    color: "primary",
  },
  {
    key: "finance_household",
    label: "Household Finance",
    description: "Shared expenses & budgets",
    icon: "home",
    route: "/household-finance",
    color: "success",
  },
  {
    key: "inheritance_tax",
    label: "IHT Planner",
    description: "Inheritance tax scenario modelling",
    icon: "calculator",
    route: "/inheritance",
    color: "info",
  },
  {
    key: "households",
    label: "Household Bills",
    description: "Bills, renewals and shared household records",
    icon: "users",
    route: "/households",
    color: "secondary",
  },
  {
    key: "pets",
    label: "Pets",
    description: "Pets, health, weight & care",
    icon: "heart",
    route: "/pets",
    color: "warning",
  },
  {
    key: "weight_tracking",
    label: "Weight Tracker",
    description: "Personal weight logging & trends",
    icon: "activity",
    route: "/weight",
    color: "primary",
  },
  {
    key: "tattersalls",
    label: "Flats",
    description: "Rental tracking, yields & tax",
    icon: "building",
    route: "/tattersalls",
    color: "info",
  },
  {
    key: "tasks",
    label: "Tasks",
    description: "Track and manage everything",
    icon: "check-square",
    route: "/tasks",
    color: "primary",
  },
  {
    key: "companies",
    label: "Companies",
    description: "Business logins, services & expenses",
    icon: "briefcase",
    route: "/companies",
    color: "secondary",
  },
  {
    key: "admin",
    label: "Admin",
    description: "Users, security & system settings",
    icon: "shield",
    route: "/admin",
    color: "destructive",
  },
  {
    key: "calendar",
    label: "Calendar",
    description: "Events, reminders & household scheduling",
    icon: "calendar",
    route: "/calendar",
    color: "info",
  },
  {
    key: "ai_analysis",
    label: "AI Analysis",
    description: "Upload a document and ask questions about it",
    icon: "sparkles",
    route: "/ai-analysis",
    color: "secondary",
  },
  {
    key: "annual_leave",
    label: "Annual Leave",
    description: "NHS annual leave tracker & calculator",
    icon: "plane",
    route: "/annual-leave",
    color: "info",
  },
  {
    key: "holidays",
    label: "Holidays",
    description: "Watch travel sites for the best holiday price",
    icon: "palmtree",
    route: "/holidays",
    color: "success",
  },
  {
    key: "notes",
    label: "Notes",
    description: "Notes, checklists & a Notion-style workspace",
    icon: "sticky-note",
    route: "/notes",
    color: "warning",
  },
  {
    key: "photos",
    label: "Photos",
    description: "Albums, Google Drive and photo frames",
    icon: "images",
    route: "/photos",
    color: "secondary",
  },
  {
    key: "email",
    label: "Email",
    description: "Your mailboxes, replies and AI sorting",
    icon: "mail",
    route: "/email",
    color: "info",
  },
  {
    key: "softphone",
    label: "Phone",
    description: "Calls, texts and a family softphone",
    icon: "phone",
    route: "/softphone",
    color: "primary",
  },
];

// Helper to get the name to display
export function getDisplayName(user: User): string {
  return user.displayName || user.firstName;
}

// Note: previous demo/mock user has been removed. The app now relies on
// Firebase Auth for the signed-in user.

// ─── Tasks ────────────────────────────────────────────────────────────────────

export type TaskPriority = "critical" | "high" | "medium" | "low";
export type TaskStatus = "todo" | "in_progress" | "done";
export type TaskUrgency = "none" | "amber" | "red";
/**
 * How a task is going, separate from where it is in the workflow: a task can
 * be "in_progress" and "off_track" at once. Optional; unset means not tracked.
 */
export type TaskTracking = "on_track" | "adjusted" | "needs_adjusting" | "off_track";

export interface TaskSubtask {
  id: string;
  title: string;
  done: boolean;
  isToday?: boolean;    // individual subtask added to Today
  status?: TaskStatus;  // mirrors parent task statuses
  priority?: TaskPriority;
  notes?: string;
  dueDate?: string;     // ISO date string
}

export interface Task {
  id?: string;
  title: string;
  description?: string;
  notes?: string;          // free-form notes, separate from description
  priority: TaskPriority;
  status: TaskStatus;
  urgency?: TaskUrgency;   // red/amber dot — separate from priority
  tracking?: TaskTracking; // on track / adjusted / needs adjusting / off track
  trackingNote?: string;   // why that tracking status was chosen; shown on hover
  category: string;       // e.g. "Admin", "Development", "Personal"
  company?: string;       // company ID or name
  dueDate?: string;       // ISO date string
  isToday: boolean;
  tags: string[];
  subtasks?: TaskSubtask[];
  customFields?: Record<string, string>; // keyed by TaskCustomField.id
  createdAt?: any;
  updatedAt?: any;
}

export interface TaskCustomField {
  id: string;       // slug key, e.g. "client_name"
  label: string;    // display name, e.g. "Client"
  options: string[]; // always has "Other" appended at end
  color?: string;   // hex colour for this field group
}

export interface TaskSettings {
  categories: string[];
  companies: string[];
  customFields: TaskCustomField[];
  categoryColors?: Record<string, string>;  // category → hex
  companyColors?: Record<string, string>;   // company → hex
  tileOrder?: string[];                     // task ids in user-defined order (tile view)
  showCompleted?: boolean;                  // default false — hide completed tasks
}

// ─── Marketing ────────────────────────────────────────────────────────────────

export type SocialPlatform =
  | "instagram"
  | "linkedin"
  | "facebook"
  | "x"
  | "tiktok"
  | "youtube"
  | "google";

export interface MarketingCadenceRule {
  postsPerMonth: number;
  articlesPerMonth: number;
  controversialCount: number;
  tone: string;
}
export type ContentStatus =
  | "suggestion"
  | "draft"
  | "awaiting_approval"
  | "approved"
  | "scheduled"
  | "publishing"
  | "published"
  | "rejected"
  | "failed"
  | "cancelled";
export type ContentType = "social_post" | "article" | "campaign_idea" | "advert";
export type MarketingAssetSource = "uploaded" | "ai_generated";
export type MarketingCampaignStatus = "idea" | "planned" | "active" | "completed" | "cancelled";

export interface MarketingProfile {
  brandVoice: string;
  targetAudience: string;
  objectives: string[];
  keyMessages: string[];
  requiredPhrases: string[];
  bannedPhrases: string[];
  disclaimers: string[];
  preferredHashtags: string[];
  competitors: string[];
  currentThemes: string;
  platforms: SocialPlatform[];
  tradingNames: string[];
  relatedCompanyIds: string[];
  industry: string;
  website: string;
  /** Freeform: overall PR/marketing approach — who does it, what channels, what the general strategy is. */
  prStrategy?: string;
  /** Freeform: what's been spent on marketing so far, e.g. "£500/mo on Instagram ads, £2k one-off rebrand". */
  marketingSpendSummary?: string;
  /** Visual / verbal style notes: colour, photography, typography, words to lean on. */
  styleNotes?: string;
  /** TikTok is optional per brand. When false it stays off the default generate set. */
  enableTikTok?: boolean;
  /** YouTube is optional per brand. When false it stays off the default generate set. */
  enableYouTube?: boolean;
  defaultPlanDays: number;
  postsPerWeek: number;
  approvalRequired: boolean;
  cadence?: Partial<Record<SocialPlatform, MarketingCadenceRule>>;
  controversialTheme?: string;
  socialUrls?: Partial<Record<SocialPlatform, string>>;
  textProvider?: "auto" | "openai" | "gemini" | "grok";
  textModel?: string;
  imageProvider?: "auto" | "openai" | "gemini" | "grok";
  imageModel?: string;
  /** Fields the last AI audit filled in that the user hasn't reviewed/edited yet — cleared per-field on manual edit. */
  aiSuggestedFields?: string[];
  /** Set once the first-run setup (platforms/website/PR strategy/spend + initial AI inference) has been completed. */
  onboardedAt?: any;
  createdAt?: any;
  updatedAt?: any;
}

export interface MarketingCampaign {
  id?: string;
  name: string;
  objective: string;
  audience: string;
  brief: string;
  startDate: string;
  endDate: string;
  budget?: number;
  status: MarketingCampaignStatus;
  platforms: SocialPlatform[];
  createdAt?: any;
  updatedAt?: any;
}

export interface MarketingAsset {
  id?: string;
  name: string;
  url: string;
  storagePath: string;
  mediaType: "image" | "video" | "document";
  source: MarketingAssetSource;
  tags: string[];
  altText: string;
  usageNotes: string;
  createdAt?: any;
  updatedAt?: any;
}

export interface ContentRevision {
  id: string;
  draft: string;
  hashtags: string[];
  assetIds: string[];
  changedBy: string;
  reason: string;
  createdAt: string;
}

export interface ContentPiece {
  id?: string;
  type: ContentType;
  platform: SocialPlatform | "website";
  topic: string;
  campaignId: string;
  objective: string;
  audience: string;
  trendReason: string;
  draft: string;
  refinedDraft: string;
  hashtags: string[];
  assetIds: string[];
  aiImagePrompt: string;
  scheduledFor: string;
  timezone: string;
  status: ContentStatus;
  approvalVersion: number;
  approvedVersion: number;
  approvedAt: string;
  approvedBy: string;
  rejectedAt: string;
  rejectedBy: string;
  rejectionReason: string;
  publishedAt: string;
  externalPostId: string;
  externalPostUrl: string;
  publishAttempts: number;
  publishError: string;
  aiProvider: string;
  aiModel: string;
  /** Why the router picked this provider/model (override, auto, or fallback). */
  aiRouteReason?: string;
  aiReasoning: string;
  brandChecks: string[];
  engagementSuggestions: string[];
  revisions: ContentRevision[];
  /** Notes from an operator asking for a rewrite before approval. */
  editRequestNotes?: string;
  editRequestedAt?: string;
  editRequestedBy?: string;
  /** Live posting is gated. Phase 1 records dry-run publishes in-app. */
  publishMode?: "live" | "dry_run";
  createdAt?: any;
  updatedAt?: any;
}

/** Saved marketing plan + indicative budget for one company. Stored at marketing/plan. */
export interface MarketingPlan {
  summary: string;
  objectives: string[];
  estimatedBudgetGbp: number;
  budgetNotes: string;
  periodDays: number;
  postsPerWeek: number;
  platforms: SocialPlatform[];
  strengths: string[];
  weaknesses: string[];
  recommendations: string[];
  source: "openai" | "gemini" | "grok" | "mock";
  aiProvider?: string;
  aiModel?: string;
  aiRouteReason?: string;
  createdAt?: any;
  updatedAt?: any;
}

/** Strengths / weaknesses snapshot from a presence analysis. Stored at marketing/analysis. */
export interface MarketingAnalysis {
  headline: string;
  summary: string;
  strengths: string[];
  weaknesses: string[];
  opportunities: string[];
  estimatedMonthlyBudgetGbp: number;
  source: "openai" | "gemini" | "grok" | "mock";
  aiProvider?: string;
  aiModel?: string;
  aiRouteReason?: string;
  createdAt?: any;
  updatedAt?: any;
}

export interface MarketingPlanRequest {
  periodDays: number;
  postsPerWeek: number;
  platforms: SocialPlatform[];
  campaignId?: string;
  focus?: string;
  includeImages?: boolean;
  includeArticles?: boolean;
  controversialTheme?: string;
  textProvider?: "auto" | "openai" | "gemini" | "grok";
  textModel?: string;
  imageProvider?: "auto" | "openai" | "gemini" | "grok";
  imageModel?: string;
}

export interface MarketingAuditOpportunity {
  title: string;
  why: string;
  action: string;
  impact: "high" | "medium" | "low";
}

export interface MarketingBrandSuggestion {
  brandVoice: string;
  targetAudience: string;
  industry: string;
  objectives: string[];
  keyMessages: string[];
  preferredHashtags: string[];
}

export interface MarketingAudit {
  id?: string;
  headline: string;
  executiveSummary: string;
  search: { demand: string; match: string; ranking: string; queries: string[] };
  ads: { performance: string; caveats: string };
  social: { performance: string; popularTopics: string[] };
  website: { strengths: string[]; gaps: string[] };
  opportunities: MarketingAuditOpportunity[];
  suggestedBrand?: MarketingBrandSuggestion;
  sources: string[];
  limitations: string[];
  createdBy: string;
  aiProvider?: string;
  aiModel?: string;
  aiRouteReason?: string;
  createdAt?: any;
}

export interface MarketingAuditRequest {
  extraUrls: string;
  searchNotes: string;
  adsNotes: string;
  socialNotes: string;
  otherNotes: string;
}

export interface MarketingPlatformConnection {
  id?: string;
  platform: SocialPlatform;
  accountName: string;
  accountId: string;
  profileUrl?: string;
  kind?: "oauth" | "profile";
  status: "not_connected" | "connected" | "expired" | "error";
  capabilities: string[];
  lastCheckedAt: string;
  error: string;
}

// ─── Companies ────────────────────────────────────────────────────────────────

export interface CompanyLogin {
  id?: string;
  service: string;        // e.g. "Companies House", "Tide"
  username: string;
  password?: string;
  url?: string;
  notes?: string;
}

export interface CompanyService {
  id?: string;
  name: string;
  description?: string;
  price: number;           // per unit
  unit: string;            // e.g. "per month", "per project", "per hour"
  category?: string;
}

// Snapshot of a CompanyExpense's fields immediately before an edit overwrote
// them — same pattern as HouseholdHistoryEntry below.
export interface CompanyExpenseHistoryEntry {
  editedAt: string;         // ISO date string
  description: string;
  amount: number;
  date: string;
  category: string;
  receipts?: string[];
}

export interface CompanyExpense {
  id?: string;
  date: string;
  description: string;
  amount: number;
  category: string;        // e.g. "Software", "Marketing", "Payroll"
  receipts?: string[];     // Storage download URLs
  receiptNames?: string[]; // Display names, parallel to receipts
  createdAt?: any;
  updatedAt?: any;
  history?: CompanyExpenseHistoryEntry[];
  /** Every company this one real-world expense is assigned to, including this copy's own company. */
  companyIds?: string[];
  /** Shared id linking this expense's copy in each assigned company — same value across all copies. */
  groupId?: string;
  /** Present on the ORIGINAL expense that started a recurring series — it's the
   *  ongoing "template" a scheduled Cloud Function reads to generate future
   *  occurrences. Set active:false to cancel the subscription (existing
   *  occurrences are left alone; no more are generated). */
  recurrence?: {
    frequency: "monthly" | "yearly";
    active: boolean;
  };
  /** Present on an AUTO-GENERATED occurrence — the id of the template expense
   *  (in the same company's expenses subcollection) it was generated from. */
  recurringSourceId?: string;
  /** Dedupe key for a generated occurrence, e.g. "2026-03" (monthly) or "2026" (yearly). */
  recurrencePeriod?: string;
}

export interface CompanyInsurance {
  id?: string;
  type: string;            // e.g. "Public Liability", "Professional Indemnity"
  provider: string;
  policyNumber?: string;
  coverAmount?: number;    // £ amount insured
  coverDetails?: string;   // What it covers (free text)
  premium?: number;
  premiumPeriod?: "monthly" | "annually";
  startDate?: string;
  renewalDate?: string;
  notes?: string;
  createdAt?: any;
}

export interface CompanyIncome {
  id?: string;
  date: string;
  description: string;
  amount: number;
  category: string;
  invoiceRef?: string;
  createdAt?: any;
}

export interface CompanyTaxReturn {
  id?: string;
  taxYear: string;       // e.g. "2024/25"
  taxPaid?: number;
  filingDate?: string;
  pdfUrl?: string;
  notes?: string;
  createdAt?: any;
}

export interface CompanyContactDetails {
  phone?: string;
  email?: string;
  website?: string;
  address?: string;
  vatNumber?: string;
  companyNumber?: string;
}

export interface CompanySettings {
  incomeCategories: string[];
  expenseCategories: string[];
  corporateTaxRate: number;       // default 19
}

export const DEFAULT_COMPANY_SETTINGS: CompanySettings = {
  incomeCategories: ["Consulting", "Software", "Services", "Products", "Licences", "Other"],
  expenseCategories: ["Software", "Marketing", "Payroll", "Equipment", "Travel", "Legal", "Accountancy", "Office", "Other"],
  corporateTaxRate: 19,
};

export const DEFAULT_DOCUMENT_CATEGORIES = [
  "Invoice",
  "Receipt",
  "Contract",
  "Certificate",
  "Statement",
  "ID",
  "Other",
];

// Not "__family__" — Firestore rejects any document ID matching /^__.*__$/ as
// reserved, which silently broke every read/write here (writes threw an
// "is invalid because it is reserved" error, reads swallowed it and fell
// back to defaults, making edits look like they were never saved).
export const SHARED_CATEGORY_SETTINGS_ID = "shared_family";

export interface SharedCategorySettings {
  incomeCategories: string[];
  expenseCategories: string[];
  documentCategories: string[];
}

export const DEFAULT_SHARED_CATEGORY_SETTINGS: SharedCategorySettings = {
  incomeCategories: DEFAULT_COMPANY_SETTINGS.incomeCategories,
  expenseCategories: [
    "Groceries",
    "Household",
    "Travel",
    "Utilities",
    "Eating out",
    "Kids",
    "Health",
    ...DEFAULT_COMPANY_SETTINGS.expenseCategories.filter((item) => item !== "Travel" && item !== "Other"),
    "Other",
  ],
  documentCategories: DEFAULT_DOCUMENT_CATEGORIES,
};

// Keeps category lists in the order the user set, but "Other" always sorts last.
export function sortCategoriesOtherLast(categories: string[]): string[] {
  return [...categories].sort((a, b) => {
    const aOther = a.trim().toLowerCase() === "other";
    const bOther = b.trim().toLowerCase() === "other";
    if (aOther === bOther) return 0;
    return aOther ? 1 : -1;
  });
}

export interface Company {
  id?: string;
  name: string;
  description?: string;
  color: string;           // e.g. "#6366f1"
  emoji?: string;          // e.g. "🏢"
  logoUrl?: string;        // optional uploaded company logo
  taxYearStart: string;    // ISO date, e.g. "2025-04-06"
  isRegistered?: boolean;  // Companies House registered
  companyType?: "registered" | "sole_trader" | "trading_name" | "other";
  parentCompanyId?: string; // for trading_name: ID of the registered parent company
  contact: CompanyContactDetails;
  ownerId?: string;        // uid of the creator — legacy (ownerless) companies stay visible to all during migration
  sharedWith?: string[];   // uids of other users granted access
  createdAt?: any;
  updatedAt?: any;
}

export interface CompanyDocument {
  id?: string;
  name: string;
  category: string;    // free-form — see SharedCategorySettings.documentCategories
  notes?: string;
  fileUrl?: string;
  fileName?: string;
  fileType?: string;   // MIME type e.g. "image/jpeg", "application/pdf"
  fileSize?: number;   // bytes
  fileUrls?: string[]; // all uploaded file URLs, in page order (including fileUrl as first)
  fileNames?: string[];
  fileTypes?: string[];
  createdAt?: any;
  updatedAt?: any;
  createdBy?: string;
}

// ─── Household ────────────────────────────────────────────────────────────────

export interface HouseholdMember {
  id: string;
  name: string;
  role: "admin" | "member";
  emoji?: string;
  userId?: string;   // links to a registered app user (optional)
}

export interface HouseholdReminder {
  amount: number;              // e.g. 7
  unit: "hours" | "days" | "weeks" | "months";
  via: "push" | "email" | "sms";
}

export type CostPeriod = "days" | "weeks" | "months" | "years" | "one-off" | "other";

export interface HouseholdHistoryEntry {
  archivedAt: string;          // ISO date string
  costAmount?: number;
  costPeriod?: CostPeriod;
  costPeriodCustom?: string;
  startDate?: string;
  endDate?: string;
  provider?: string;
  policyNumber?: string;
  carReg?: string;
  notes?: string;
}

export interface HouseholdItem {
  id?: string;
  type: string;                // category key or custom label
  provider: string;
  policyNumber?: string;
  /** @deprecated use costAmount + costPeriod */
  monthlyPremium?: number;
  costAmount?: number;
  costPeriod?: CostPeriod;
  costPeriodCustom?: string;   // shown when costPeriod === "other"
  startDate?: string;
  endDate?: string;            // renewal / expiry date
  assignedTo?: string;         // HouseholdMember.id or ""
  notes?: string;
  documents?: string[];        // storage URLs
  reminders?: HouseholdReminder[];
  pushEnabled?: boolean;
  history?: HouseholdHistoryEntry[];
  tileBg?: string;             // key into TILE_BACKGROUNDS catalogue
  tileIcon?: string;           // key into TILE_ICONS catalogue
  carReg?: string;             // vehicle registration (Car Insurance / Car Tax)
  createdAt?: any;
}

export interface HouseholdSettings {
  members: HouseholdMember[];
  categories: string[];        // customisable list of item types
  noteTypes?: string[];        // tags for household notes (managed in settings)
}

// ─── Household Notes ──────────────────────────────────────────────────────────

export interface HouseholdNote {
  id?: string;
  title: string;
  body: string;
  /** Tag from settings.noteTypes — empty string = untyped */
  noteType: string;
  pinned?: boolean;
  ownerId?: string;
  ownerName?: string;
  shareMode?: "private" | "household" | "selected";
  sharedHouseholdId?: string | null;
  sharedWithUids?: string[];
  createdAt?: any;
  updatedAt?: any;
  createdBy?: string;
  updatedBy?: string;
}

// ─── Household Documents ──────────────────────────────────────────────────────

export type HouseholdDocCategory =
  | "receipt"
  | "warranty"
  | "certificate"
  | "manual"
  | "insurance"
  | "contract"
  | "other";

export interface HouseholdDocument {
  id?: string;
  name: string;
  category: HouseholdDocCategory;
  notes?: string;
  fileUrl?: string;
  fileName?: string;
  fileType?: string;   // MIME type e.g. "image/jpeg", "application/pdf"
  fileSize?: number;   // bytes
  fileUrls?: string[]; // all uploaded file URLs (including fileUrl as first)
  fileNames?: string[];
  fileTypes?: string[];
  ownerId?: string;
  ownerName?: string;
  shareMode?: "private" | "household" | "selected";
  sharedHouseholdId?: string | null;
  sharedWithUids?: string[];
  acknowledgedBy?: Record<string, string>;
  comments?: Array<{
    id: string;
    authorId: string;
    authorName: string;
    text: string;
    createdAt: string;
    parentId?: string | null;
  }>;
  createdAt?: any;
  updatedAt?: any;
}

export const DEFAULT_NOTE_TYPES = [
  "General",
  "Utilities",
  "Maintenance",
  "Keys & Access",
  "Neighbours",
  "Appliances",
  "Handover",
  "Other",
];

export const DEFAULT_HOUSEHOLD_SETTINGS: HouseholdSettings = {
  members: [],
  categories: [
    "Home Insurance", "Car Insurance", "Life Insurance",
    "Utilities", "Council Tax", "Mortgage",
    "Phone Contract", "TV / Broadband", "Pet Insurance", "Other"
  ],
  noteTypes: [...DEFAULT_NOTE_TYPES],
};

// ─── QR Codes ─────────────────────────────────────────────────────────────────

export interface QRCodeItem {
  id?: string;
  name: string;
  category?: string;
  contentType: "url" | "text" | "image" | "phone";
  content: string;
  fgColor: string;
  bgColor: string;
  showName?: boolean;
  sendLocation?: boolean;
  /** Identifier used at hardyapp.co.uk/l/:slug when this is a URL-type code — either a
   *  random one assigned automatically, or a friendly one the user claimed. Only ever
   *  set for `contentType === "url"` (not `sendLocation`) codes; irrelevant otherwise. */
  slug?: string;
  /** True once the user has explicitly claimed a friendly slug (vs the auto-generated default). */
  slugIsCustom?: boolean;
  labelDesign?: LabelDesign;
  createdAt?: any;
  updatedAt?: any;
}

// ─── Label Designer types ─────────────────────────────────────────────────────

export interface LabelElement {
  id: string;
  type: "qr" | "text" | "image" | "shape";
  xCm: number;
  yCm: number;
  wCm: number;
  hCm: number;
  zIndex: number;
  opacity?: number;
  // QR
  qrItemId?: string;     // "self" or item.id
  qrFgColor?: string;
  qrBgColor?: string;
  // Text
  html?: string;
  fontSizePt?: number;
  fontFamily?: string;
  // Image
  src?: string;
  objectFit?: "contain" | "cover" | "fill";
  imgRadius?: number;
  // Shape
  shape?: "rect" | "ellipse";
  fillColor?: string;
  strokeColor?: string;
  strokeWidth?: number;
  shapeRadius?: number;
}

export interface LabelDesign {
  widthCm: number;
  heightCm: number;
  bgColor: string;
  elements: LabelElement[];
}

export interface QRCodeSettings {
  fgColor: string;
  bgColor: string;
  categories: string[];
  updatedAt?: any;
}

export const DEFAULT_QR_SETTINGS: QRCodeSettings = {
  fgColor: "#000000",
  bgColor: "#ffffff",
  categories: ["Marketing", "Business Card", "Website", "Social Media", "Product", "Event", "Other"],
};

// ─── Calendar ─────────────────────────────────────────────────────────────────

export type CalendarEventCategory =
  | "personal"
  | "family"
  | "work"
  | "health"
  | "social"
  | "other"
  | "birthday";

export interface CalendarNotificationPref {
  id: string;
  via: "push" | "email" | "sms";
  amount: number;
  unit: "minutes" | "hours" | "days";
}

export interface CalendarEvent {
  id?: string;
  title: string;
  description?: string;
  location?: string;
  category: CalendarEventCategory;
  memberId?: string;           // HouseholdMember.id | "all" — drives colour on calendar
  priority?: "normal" | "urgent"; // urgent events are highlighted
  startDate: string;           // ISO datetime string
  endDate: string;             // ISO datetime string
  allDay?: boolean;
  invitees?: string[];         // household member names
  createdBy?: string;          // user UID
  notifications?: CalendarNotificationPref[];
  /** Messages to send at a chosen time (text, WhatsApp, email, iMessage). */
  messagePlans?: CalendarMessagePlan[];
  source?: "local" | "google" | "import" | "birthday";
  feedId?: string;
  googleEventId?: string;
  googleCalendarId?: string;
  /** Id of the birthdays/{id} doc this was synced from, when source is "birthday". */
  birthdayId?: string;
  createdAt?: any;
  updatedAt?: any;
}

export interface GoogleCalendarLink {
  connected?: boolean;
  email?: string;
  calendarId?: string;
  selectedCalendarIds?: string[];
  lastSyncAt?: string | null;
  lastError?: string | null;
}

export interface CalendarFeed {
  id: string;
  name: string;
  url: string;
  kind: "ics" | "icloud" | "exchange" | "google" | "other";
  enabled: boolean;
  color?: string;
  lastSyncAt?: string | null;
  lastError?: string | null;
}

export interface CalendarMergeRules {
  hideSources?: Array<"local" | "google" | "import" | "birthday">;
  hideFeedIds?: string[];
  hideTitleContains?: string[];
  hideDuplicates?: boolean;
  hideAllDayHolidays?: boolean;
}

export interface CalendarSettings {
  defaultView: "month" | "week" | "agenda";
  canManage?: string[];        // user UIDs allowed to manage settings (empty = admins only)
  memberColors?: Record<string, string>; // HouseholdMember.id → hex; "all" → shared colour
  google?: GoogleCalendarLink;
  feeds?: CalendarFeed[];
  mergeRules?: CalendarMergeRules;
  mergeShareToken?: string;
  autoImport?: {
    pets?: boolean;            // show pet flea/worming due dates
    petInsurance?: boolean;    // show pet insurance renewal dates
    household?: boolean;       // show household item renewal dates
    tasks?: boolean;           // show task due dates
    companies?: boolean;       // show company insurance/tax renewal dates
    notes?: boolean;           // show dated notes from the Notes workspace
    birthdays?: boolean;       // show birthdays synced from the Birthdays widget
  };
  updatedAt?: any;
}

// ─── Annual Leave (NHS trainee/resident doctor tracker) ────────────────────────

export type AnnualLeaveStatus = "planned" | "requested" | "approved" | "rejected" | "taken";
export type AnnualLeavePool = "annual" | "bank_holiday";
export type NhsServiceBand = "under5" | "5plus";

// Entitlement, LTFT %, carry-over etc. are all scoped to a user-defined rotation
// period rather than a fixed leave year, since trainee rotations change dates.
export interface AnnualLeavePeriod {
  id?: string;
  label?: string;                 // e.g. "ST4 Cardiology — Aug 2025"
  startDate: string;              // ISO date
  endDate: string;                // ISO date
  yearsOfService: NhsServiceBand; // drives 27 vs 32 day base (England 2016 TCS), unless overridden
  baseDaysOverride?: number;      // skip band calc entirely if set
  ltftPercentage: number;         // 1-100, 100 = full time
  bankHolidayDaysPerYear: number; // default 8
  includeBankHolidays: boolean;   // default true
  carriedForwardDays: number;     // brought over from the previous period, set when this one starts
  daysInLieu: number;             // TOIL-style days owed, editable any time
  isActive: boolean;              // exactly one active period at a time
  createdAt?: any;
  updatedAt?: any;
}

export interface AnnualLeaveEntry {
  id?: string;
  periodId: string;
  startDate: string;              // ISO date
  endDate: string;                // ISO date
  days: number;                   // leave days consumed; defaults to weekday count, editable
  pool: AnnualLeavePool;
  status: AnnualLeaveStatus;
  requestedDate?: string;         // when the request was made
  requestMethod?: string;         // free text, e.g. "Email", "e-Roster"
  notes?: string;
  calendarEventId?: string;       // linked calendar/{uid}/events doc, present when status is requested/approved/taken
  createdAt?: any;
  updatedAt?: any;
}

export const DEFAULT_ANNUAL_LEAVE_PERIOD: Omit<AnnualLeavePeriod, "startDate" | "endDate"> = {
  yearsOfService: "under5",
  ltftPercentage: 100,
  bankHolidayDaysPerYear: 8,
  includeBankHolidays: true,
  carriedForwardDays: 0,
  daysInLieu: 0,
  isActive: true,
};
