export type SecurityRequirement = "none" | "passkey" | "password";
export type AppUnlockMode = "every_open" | "interval" | "passkey_freshness";
export type AppUnlockMethod = "passkey" | "password" | "either";

export interface AppSecuritySettings {
  version: 2;
  appUnlockMode: AppUnlockMode;
  appUnlockMethod: AppUnlockMethod;
  appUnlockIntervalDays: number;
  moduleRequirements: Record<string, SecurityRequirement>;
}

export const SECURITY_MODULES = [
  { id: "dashboard", label: "Home", routes: ["/dashboard", "/today"] },
  { id: "personal_finance", label: "Personal Finance", routes: ["/finance"] },
  { id: "passwords", label: "Secure Files", routes: ["/login-details", "/secure-files"] },
  { id: "health", label: "Health", routes: ["/health", "/weight"] },
  { id: "notes", label: "Notes", routes: ["/notes"] },
  { id: "photos", label: "Photos", routes: ["/photos"] },
  { id: "email", label: "Email", routes: ["/email"] },
  { id: "companies", label: "Companies", routes: ["/companies", "/companies/social", "/companies/business-modeller", "/companies/business-hub"] },
  { id: "households", label: "Household Bills & Documents", routes: ["/households", "/household-documents", "/household-finance"] },
  { id: "pets", label: "Pets", routes: ["/pets"] },
  { id: "tasks", label: "Tasks", routes: ["/tasks"] },
  { id: "calendar", label: "Calendar", routes: ["/calendar", "/calendar-app", "/calendar-focus"] },
  { id: "inheritance", label: "IHT Planner", routes: ["/inheritance"] },
  { id: "freezer", label: "Freezer", routes: ["/freezer"] },
  { id: "tattersalls", label: "Flats", routes: ["/tattersalls"] },
  { id: "annual_leave", label: "Annual Leave", routes: ["/annual-leave"] },
  { id: "holidays", label: "Holidays", routes: ["/holidays"] },
  { id: "ai_analysis", label: "AI Analysis", routes: ["/ai-analysis"] },
  { id: "qr_codes", label: "QR Codes", routes: ["/qr-codes"] },
  { id: "remote_displays", label: "Remote Displays", routes: ["/remote-displays"] },
  { id: "softphone", label: "Phone", routes: ["/softphone"] },
  { id: "admin", label: "Admin", routes: ["/admin"] },
  { id: "more", label: "More", routes: ["/more"] },
  { id: "settings", label: "Settings", routes: ["/settings", "/themes", "/notifications"] },
] as const;

export const DEFAULT_SECURITY_SETTINGS: AppSecuritySettings = {
  version: 2,
  appUnlockMode: "passkey_freshness",
  appUnlockMethod: "passkey",
  appUnlockIntervalDays: 7,
  moduleRequirements: {
    personal_finance: "none",
    // Log Ins uses the vault PIN / Face ID gate instead of a page passkey.
    passwords: "none",
    // Remote Displays only needs a signed-in account — no extra page passkey.
    remote_displays: "none",
  },
};

export function moduleForPath(pathname: string) {
  return SECURITY_MODULES.find((module) =>
    module.routes.some((route) => pathname === route || pathname.startsWith(`${route}/`)),
  )?.id ?? null;
}

type StoredSecuritySettings = Partial<Omit<AppSecuritySettings, "version">> & { version?: number };

export function normalizeSecuritySettings(value?: StoredSecuritySettings | null): AppSecuritySettings {
  const savedInterval = Number(value?.appUnlockIntervalDays);
  const intervalDays = Number(value?.version || 0) < 2 && savedInterval === 30 ? 7 : savedInterval || 7;
  return {
    ...DEFAULT_SECURITY_SETTINGS,
    ...value,
    version: 2,
    appUnlockIntervalDays: Math.min(365, Math.max(1, intervalDays)),
    moduleRequirements: {
      ...DEFAULT_SECURITY_SETTINGS.moduleRequirements,
      ...(value?.moduleRequirements || {}),
      // Always vault-gated — never stack a page passkey in front of Log Ins.
      passwords: "none",
      // Finance opens after sign in. A second phone passkey was blocking the page.
      personal_finance: "none",
      // Logged-in family members can open Remote Displays without a second check.
      remote_displays: "none",
    },
  };
}
