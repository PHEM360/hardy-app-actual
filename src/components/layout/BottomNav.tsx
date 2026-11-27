import { createPortal } from "react-dom";
import { useLocation, useNavigate } from "react-router-dom";
import {
  Home, PiggyBank, Heart, Shield, MoreHorizontal, LogOut,
  CheckSquare, Briefcase, Key, Activity, Users, Wallet, Building2, CalendarDays, Sun, StickyNote, Images,
  MonitorSmartphone, Palmtree, Phone, FolderOpen,
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { signOut } from "firebase/auth";
import { auth } from "@/lib/firebase";
import { cleanupFcmTokenOnSignOut } from "@/lib/fcmDeviceSettings";
import { clearVaultSession } from "@/lib/vaultSession";
import { useEffectiveRole } from "@/auth/useEffectiveRole";
import { useUserProfile } from "@/hooks/useUserProfile";
import { canAccessRoute, DEFAULT_BOTTOM_NAV, MAX_BOTTOM_NAV_ITEMS } from "@/lib/features";
import { useIncomingPageShares } from "@/hooks/usePageShares";
import { useAppearance } from "@/hooks/useAppearance";
import type { ThemeUiStyle } from "@/lib/appThemes";

type NavItemDef = { icon: React.ElementType; label: string; color: string; gradient: string };

const ALL_NAV_ITEMS: Record<string, NavItemDef> = {
  "/dashboard":         { icon: Home,          label: "Home",       color: "hsl(178,55%,36%)",  gradient: "linear-gradient(135deg,hsl(178,58%,42%),hsl(182,55%,46%))" },
  "/finance":           { icon: PiggyBank,     label: "Finance",    color: "hsl(25,62%,55%)",   gradient: "linear-gradient(135deg,hsl(25,65%,58%),hsl(15,58%,52%))" },
  "/pets":              { icon: Heart,         label: "Pets",       color: "hsl(0,65%,50%)",    gradient: "linear-gradient(135deg,hsl(0,68%,55%),hsl(340,60%,48%))" },
  "/admin":             { icon: Shield,        label: "Admin",      color: "hsl(205,55%,48%)",  gradient: "linear-gradient(135deg,hsl(205,58%,52%),hsl(215,53%,45%))" },
  "/more":              { icon: MoreHorizontal,label: "More",       color: "hsl(191,33%,43%)",  gradient: "linear-gradient(135deg,hsl(200,45%,48%),hsl(210,42%,42%))" },
  "/tasks":             { icon: CheckSquare,   label: "Tasks",      color: "hsl(260,55%,55%)",  gradient: "linear-gradient(135deg,hsl(258,62%,60%),hsl(270,55%,52%))" },
  "/companies":         { icon: Briefcase,     label: "Companies",  color: "hsl(210,50%,50%)",  gradient: "linear-gradient(135deg,hsl(210,53%,54%),hsl(220,48%,47%))" },
  "/login-details":     { icon: Key,           label: "Secure Files", color: "hsl(265,55%,55%)",  gradient: "linear-gradient(135deg,hsl(265,58%,58%),hsl(275,53%,50%))" },
  "/weight":            { icon: Activity,      label: "Health",     color: "hsl(152,55%,40%)",  gradient: "linear-gradient(135deg,hsl(152,58%,44%),hsl(160,53%,37%))" },
  "/health":            { icon: Activity,      label: "Health",     color: "hsl(152,55%,40%)",  gradient: "linear-gradient(135deg,hsl(152,58%,44%),hsl(160,53%,37%))" },
  "/households":          { icon: Users,         label: "HH Bills",   color: "hsl(30,60%,50%)",   gradient: "linear-gradient(135deg,hsl(30,65%,54%),hsl(20,58%,47%))" },
  "/household-documents": { icon: FolderOpen,    label: "HH Docs",    color: "#17475C",           gradient: "linear-gradient(135deg,#17475C,#1B5E5A)" },
  "/household-finance":   { icon: Wallet,        label: "HH Finance", color: "hsl(140,55%,40%)",  gradient: "linear-gradient(135deg,hsl(140,58%,44%),hsl(150,53%,37%))" },
  "/tattersalls":       { icon: Building2,     label: "Flats",      color: "hsl(195,50%,45%)",  gradient: "linear-gradient(135deg,hsl(195,53%,48%),hsl(205,48%,42%))" },
  "/calendar":          { icon: CalendarDays,  label: "Calendar",   color: "hsl(220,60%,55%)",  gradient: "linear-gradient(135deg,hsl(218,63%,58%),hsl(230,58%,50%))" },
  "/notes":             { icon: StickyNote,    label: "Notes",      color: "hsl(42,85%,48%)",   gradient: "linear-gradient(135deg,hsl(42,92%,52%),hsl(28,85%,48%))" },
  "/photos":            { icon: Images,        label: "Photos",     color: "hsl(330,55%,48%)",  gradient: "linear-gradient(135deg,hsl(330,58%,52%),hsl(345,52%,44%))" },
  "/today":             { icon: Sun,           label: "Today",      color: "hsl(38,92%,50%)",   gradient: "linear-gradient(135deg,hsl(38,95%,54%),hsl(25,88%,47%))" },
  "/remote-displays":   { icon: MonitorSmartphone, label: "Remote Displays", color: "hsl(198,60%,46%)", gradient: "linear-gradient(135deg,hsl(198,65%,50%),hsl(210,60%,44%))" },
  "/holidays":          { icon: Palmtree,      label: "Holidays",   color: "hsl(172,48%,38%)",  gradient: "linear-gradient(135deg,hsl(172,52%,42%),hsl(188,48%,36%))" },
  "/softphone":         { icon: Phone,         label: "Phone",      color: "hsl(152,48%,38%)",  gradient: "linear-gradient(135deg,hsl(152,52%,42%),hsl(168,48%,36%))" },
};

const DEFAULT_NAV = DEFAULT_BOTTOM_NAV;

function NavButton({
  path,
  item,
  isActive,
  uiStyle,
  onClick,
}: {
  path: string;
  item: NavItemDef;
  isActive: boolean;
  uiStyle: ThemeUiStyle;
  onClick: () => void;
}) {
  const Icon = item.icon;
  const indicatorClass =
    uiStyle === "nordic"
      ? "rounded-md border border-white/25"
      : uiStyle === "atelier"
        ? "rounded-md border border-[hsl(var(--gold))]/70"
        : uiStyle === "obsidian"
          ? "rounded-lg border border-emerald-200/35"
          : uiStyle === "pop_press"
            ? "rounded-md border-[1.5px] border-black/80 shadow-[2px_2px_0_rgba(0,0,0,0.65)]"
            : uiStyle === "aurora_play"
              ? "rounded-lg border border-white/30"
              : "rounded-full";

  const activeBg =
    uiStyle === "nordic"
      ? "hsl(var(--gold))"
      : uiStyle === "atelier"
        ? "hsl(var(--gold))"
        : uiStyle === "obsidian"
          ? "linear-gradient(135deg, hsl(168 70% 36%), hsl(194 74% 42%))"
          : uiStyle === "pop_press"
            ? "hsl(var(--gold))"
            : uiStyle === "aurora_play"
              ? "linear-gradient(135deg, hsl(264 78% 58%), hsl(338 78% 56%))"
              : item.gradient;

  const activeIconColor = uiStyle === "pop_press" ? "hsl(228, 44%, 13%)" : "#fff";

  return (
    <button
      onClick={onClick}
      className="relative flex flex-col items-center justify-center gap-0.5 flex-1 h-full transition-colors min-w-0"
    >
      {uiStyle === "nordic" && isActive && (
        <span
          aria-hidden="true"
          className="absolute inset-x-2 top-0 h-[3px] bg-[hsl(var(--gold))]"
        />
      )}
      <div className="relative flex items-center justify-center w-10 h-7">
        <AnimatePresence>
          {isActive && (
            <motion.div
              key={`pill-${path}`}
              layoutId="nav-pill"
              className={`absolute inset-0 ${indicatorClass}`}
              style={{ background: activeBg }}
              initial={{ opacity: 0, scale: 0.78 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.78 }}
              transition={
                uiStyle === "aurora_play"
                  ? { type: "spring", stiffness: 520, damping: 22 }
                  : { type: "spring", stiffness: 420, damping: 32 }
              }
            />
          )}
        </AnimatePresence>
        <Icon
          className={`relative w-4 h-4 transition-transform duration-150 z-10 ${
            uiStyle === "aurora_play" && isActive ? "-translate-y-0.5 scale-110" : ""
          }`}
          style={isActive ? { color: activeIconColor } : { color: "rgba(255,255,255,0.74)" }}
        />
      </div>
      <span
        className={`text-[10px] transition-colors truncate max-w-full px-0.5 ${
          uiStyle === "atelier" && isActive ? "font-display tracking-wide" : ""
        }`}
        style={isActive ? { color: "#fff", fontWeight: 700 } : { color: "rgba(255,255,255,0.72)", fontWeight: 500 }}
      >
        {item.label}
      </span>
      {uiStyle === "atelier" && isActive && (
        <span
          aria-hidden="true"
          className="mt-0.5 h-[2px] w-5 bg-[hsl(var(--gold))]"
        />
      )}
    </button>
  );
}

const BottomNav = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const { role, loading: roleLoading, isViewAs } = useEffectiveRole();
  const { profile, loading: profileLoading } = useUserProfile();
  const { pages: sharedPages, loading: sharesLoading } = useIncomingPageShares();
  const { theme } = useAppearance();
  const uiStyle: ThemeUiStyle = theme.uiStyle ?? "classic";
  const floatingDock = uiStyle === "obsidian" || uiStyle === "aurora_play";
  const loading = roleLoading || profileLoading || sharesLoading;

  const features = profile?.enabledFeatures ?? [];
  const usingCustomNav = Boolean(profile?.navItems && profile.navItems.length > 0);
  const rawPaths = usingCustomNav ? profile!.navItems! : DEFAULT_NAV;

  const navItems = rawPaths
    .filter((path) => path !== "/more")
    .filter((path) => {
      // Admin nav access is role-based only — the per-member "Admin" feature
      // toggle doesn't actually grant the admin role, so it can't gate this.
      if (path === "/admin") return !isViewAs && !loading && (role === "admin" || role === "superadmin");
      if (loading) return path === "/dashboard" || path === "/today";
      return canAccessRoute(role, features, path, sharedPages);
    })
    .slice(0, usingCustomNav ? undefined : MAX_BOTTOM_NAV_ITEMS)
    .map((path) => ({ path, ...ALL_NAV_ITEMS[path] }))
    .filter((item) => Boolean(item.icon));

  const isMoreActive = location.pathname === "/more" || location.pathname.startsWith("/more");
  const moreItem = ALL_NAV_ITEMS["/more"];

  const barContent = (
    <div className={`mx-auto flex w-full max-w-screen-xl items-center justify-around px-1 ${floatingDock ? "h-[3.75rem]" : "h-16"}`}>
      {navItems.map((item) => {
        const isActive =
          location.pathname === item.path ||
          (item.path !== "/" && location.pathname.startsWith(item.path)) ||
          (item.path === "/health" && location.pathname === "/weight");
        return (
          <NavButton
            key={item.path}
            path={item.path}
            item={item}
            isActive={isActive}
            uiStyle={uiStyle}
            onClick={() => navigate(item.path)}
          />
        );
      })}

      <NavButton
        path="/more"
        item={moreItem}
        isActive={isMoreActive}
        uiStyle={uiStyle}
        onClick={() => navigate("/more")}
      />

      <button
        onClick={async () => {
          await clearVaultSession();
          await cleanupFcmTokenOnSignOut(auth.currentUser?.uid);
          await signOut(auth);
          navigate("/", { replace: true });
        }}
        className="flex h-full min-w-0 flex-1 flex-col items-center justify-center gap-0.5"
        aria-label="Sign out"
        title="Sign out"
      >
        <div className="flex h-7 w-10 items-center justify-center">
          <LogOut className="h-4 w-4" style={{ color: "rgba(255,255,255,0.72)" }} />
        </div>
        <span className="text-[10px] font-medium" style={{ color: "rgba(255,255,255,0.72)" }}>Sign out</span>
      </button>
    </div>
  );

  if (floatingDock) {
    return createPortal(
      <div
        className="pointer-events-none fixed inset-x-0 bottom-0 z-50 px-2.5 pt-1"
        style={{ paddingBottom: "max(0.5rem, env(safe-area-inset-bottom, 0px))" }}
      >
        <nav
          className={`pointer-events-auto mx-auto w-full max-w-screen-md overflow-hidden rounded-2xl border shadow-elevated ${
            uiStyle === "obsidian"
              ? "border-emerald-300/25"
              : "border-white/25"
          }`}
          style={{
            background: "var(--chrome-nav, var(--gradient-hero))",
            backdropFilter: "blur(18px)",
            WebkitBackdropFilter: "blur(18px)",
          }}
        >
          {barContent}
        </nav>
      </div>,
      document.body,
    );
  }

  const dockedBorder =
    uiStyle === "nordic"
      ? "border-t border-white/15"
      : uiStyle === "atelier"
        ? "border-t-[3px] border-double border-[hsl(var(--gold))]"
        : uiStyle === "pop_press"
          ? "border-t-[3px] border-[hsl(var(--gold))]"
          : "border-t border-white/5";

  return createPortal(
    <nav
      className={`z-50 w-full ${dockedBorder}`}
      style={{
        position: "fixed",
        left: 0,
        right: 0,
        bottom: 0,
        width: "100%",
        paddingBottom: "env(safe-area-inset-bottom, 0px)",
        background: "var(--chrome-nav, var(--gradient-hero))",
        backgroundColor: "hsl(215, 32%, 18%)",
        backdropFilter: "blur(16px)",
        boxShadow: "0 1px 0 0 hsl(215, 32%, 18%)",
      }}
    >
      {/* Paint below the nav so iOS/Android overscroll never flashes page mint through the home-indicator gap */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-full"
        style={{ height: "100vh", background: "hsl(215, 32%, 18%)" }}
      />
      {barContent}
    </nav>,
    document.body,
  );
};

export default BottomNav;
