import { useState, useEffect } from "react";
import { Bell, Settings, ChevronDown, Home, EyeOff } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { format } from "date-fns";
import { motion } from "framer-motion";
import { useAuth } from "@/auth/AuthContext";
import { useUserProfile } from "@/hooks/useUserProfile";
import { useActiveHousehold } from "@/hooks/useActiveHousehold";
import { useAppearance } from "@/hooks/useAppearance";
import { useDisplayWeather } from "@/hooks/useDisplayWeather";
import { useHeaderBackdrop } from "@/hooks/useHeaderBackdrop";
import { ChromeSceneLayer } from "@/components/chrome/ChromeSceneLayer";
import { ChromePhotoRotator } from "@/components/chrome/ChromePhotoRotator";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { isHeaderCopyBank } from "@/lib/headerCopy";
import { useRotatingHeaderCopy } from "@/hooks/useRotatingHeaderCopy";
import { looksLikeGeneratedId } from "@/lib/householdIds";

const TopBar = () => {
  const navigate = useNavigate();
  const { user, viewAs, stopViewAs } = useAuth();
  const { profile } = useUserProfile();
  const { activeHouseholdId, availableHouseholds, setActiveHouseholdId } = useActiveHousehold();
  const {
    theme, headerScene, headerColor,
    headerShowWeather, headerShowDate, headerShowTime,
  } = useAppearance();
  const { weather } = useDisplayWeather();
  const backdrop = useHeaderBackdrop();
  const quote = useRotatingHeaderCopy(isHeaderCopyBank(backdrop.scene) ? backdrop.scene : null);
  const namedHouseholds = availableHouseholds.filter((h) => !looksLikeGeneratedId(h.name) && h.name !== h.id);
  const displayName = profile?.displayName || profile?.firstName || user?.displayName || user?.email?.split("@")[0] || "";
  const firstName = displayName.split(" ")[0];
  const [now, setNow] = useState(new Date());
  const [householdMenuOpen, setHouseholdMenuOpen] = useState(false);

  useEffect(() => {
    const interval = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(interval);
  }, []);

  const decorations = headerScene === "auto" ? (theme.decorations ?? []) : [];

  const meta = [
    headerShowWeather && weather ? `${weather.temperature}° ${weather.description}` : null,
    backdrop.eventLabel,
  ].filter(Boolean).join(" · ");

  const renderAvatar = () => {
    const avatarType = profile?.avatarType ?? "initials";
    const bgColor = profile?.avatarBgColor ?? "hsl(178, 55%, 36%)";
    const textColor = profile?.avatarTextColor ?? "#fff";

    if (avatarType === "emoji") {
      return (
        <div
          className="w-9 h-9 rounded-full flex items-center justify-center shadow-md ring-1 ring-white/15 text-xl"
          style={{ background: bgColor }}
        >
          {profile?.avatarEmoji ?? "😊"}
        </div>
      );
    }

    const initials = profile?.avatarInitials || (firstName || "?").charAt(0).toUpperCase();
    return (
      <div
        className="w-9 h-9 rounded-full flex items-center justify-center shadow-md ring-1 ring-white/15"
        style={{ background: bgColor }}
      >
        <span className="text-xs font-bold" style={{ color: textColor }}>{initials}</span>
      </div>
    );
  };

  const uiStyle = theme.uiStyle ?? "classic";
  const headerBorderClass =
    uiStyle === "nordic"
      ? "border-b-2 border-[hsl(var(--gold))]"
      : uiStyle === "atelier"
        ? "border-b-[3px] border-double border-[hsl(var(--gold))]"
        : uiStyle === "obsidian"
          ? "border-b border-emerald-300/25 shadow-[0_8px_24px_-12px_rgba(0,0,0,0.5)]"
          : uiStyle === "pop_press"
            ? "border-b-[3px] border-[hsl(var(--gold))]"
            : uiStyle === "aurora_play"
              ? "border-b border-white/20 shadow-[0_10px_28px_-12px_rgba(88,28,135,0.55)]"
              : "border-b border-white/5";

  return (
    <header
      className={`sticky top-0 z-40 overflow-hidden ${headerBorderClass}`}
      style={{
        background: headerColor || "var(--chrome-header, var(--gradient-hero))",
        paddingTop: "env(safe-area-inset-top, 0px)",
      }}
    >
      <ChromePhotoRotator urls={backdrop.urls} />
      <ChromeSceneLayer scene={backdrop.scene} density="compact" />
      {uiStyle === "aurora_play" && (
        <div
          aria-hidden="true"
          className="theme-aurora-banner-sheen pointer-events-none absolute inset-x-0 bottom-0 h-[3px]"
          style={{
            background: "linear-gradient(90deg, #60a5fa, #a855f7, #ec4899, #fbbf24, #2dd4bf)",
          }}
        />
      )}
      {uiStyle === "obsidian" && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-px"
          style={{
            background: "linear-gradient(90deg, transparent, rgba(52,211,153,0.7), rgba(56,189,248,0.6), transparent)",
          }}
        />
      )}
      {decorations.length > 0 && (
        <div className="absolute inset-0 pointer-events-none overflow-hidden opacity-40">
          {decorations.map((emoji, i) => (
            <span
              key={`${emoji}-${i}`}
              className="absolute text-lg"
              style={{ left: `${18 + i * 28}%`, top: `${20 + (i % 2) * 28}%` }}
            >
              {emoji}
            </span>
          ))}
        </div>
      )}
      <div className={`relative flex items-center justify-between px-4 max-w-screen-xl mx-auto w-full ${quote ? "min-h-[4.75rem] py-2" : uiStyle === "nordic" ? "h-14" : "h-16"}`}>
        <div className={`flex items-center gap-3 min-w-0 ${quote ? "max-w-[34%] sm:max-w-[28%]" : ""}`}>
          {renderAvatar()}
          <div className="leading-tight min-w-0">
            <motion.p
              key={firstName || "you"}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, ease: "easeOut" }}
              className="truncate font-display text-base font-semibold tracking-wide text-white sm:text-lg"
            >
              {firstName}
            </motion.p>
            {meta && <p className="text-[10px] text-white/55 font-medium tracking-wide truncate">{meta}</p>}
          </div>
        </div>

        {quote && (
          <p
            key={`${quote.bank}-${quote.index}`}
            className="header-quote-in mx-2 min-w-0 flex-1 font-display text-[15px] font-semibold leading-snug text-white sm:text-[17px]"
            style={{ textShadow: "0 1px 12px rgba(0,0,0,0.45)" }}
          >
            <span className="line-clamp-2">{quote.text}</span>
          </p>
        )}

        <div className="flex items-center gap-1 flex-shrink-0">
          {(headerShowDate || headerShowTime) && (
            <p className="mr-1 whitespace-nowrap font-display text-[1.05rem] font-semibold tracking-[0.04em] text-white sm:text-xl">
              {headerShowDate ? <span>{format(now, "EEE d MMM")}</span> : null}
              {headerShowDate && headerShowTime ? <span className="mx-2 font-light text-white/50">|</span> : null}
              {headerShowTime ? <span className="tabular-nums tracking-[0.08em]">{format(now, "HH:mm")}</span> : null}
            </p>
          )}
          {namedHouseholds.length > 1 && (
            <Popover open={householdMenuOpen} onOpenChange={setHouseholdMenuOpen}>
              <PopoverTrigger asChild>
                <button className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl hover:bg-white/10 transition-colors max-w-[9rem]">
                  <Home className="w-3.5 h-3.5 text-white/60 flex-shrink-0" />
                  <span className="text-xs font-semibold text-white/90 truncate">
                    {namedHouseholds.find((h) => h.id === activeHouseholdId)?.name || "Household"}
                  </span>
                  <ChevronDown className="w-3.5 h-3.5 text-white/60 flex-shrink-0" />
                </button>
              </PopoverTrigger>
              <PopoverContent align="end" className="w-56 p-1.5">
                {namedHouseholds.map((h) => (
                  <button
                    key={h.id}
                    onClick={() => { setActiveHouseholdId(h.id); setHouseholdMenuOpen(false); }}
                    className={`w-full text-left px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
                      h.id === activeHouseholdId ? "bg-primary/10 text-primary" : "text-foreground hover:bg-muted"
                    }`}
                  >
                    {h.name}
                  </button>
                ))}
              </PopoverContent>
            </Popover>
          )}
          <button
            onClick={() => navigate("/notifications")}
            className="relative p-2 rounded-xl hover:bg-white/10 transition-colors"
          >
            <Bell className="w-5 h-5 text-white/60" />
            <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-destructive ring-2 ring-white/10" />
          </button>
          <button
            onClick={() => navigate("/settings")}
            className="p-2 rounded-xl hover:bg-white/10 transition-colors"
          >
            <Settings className="w-5 h-5 text-white/60" />
          </button>
        </div>
      </div>
      {viewAs && (
        <div className="relative flex items-center justify-between gap-3 px-4 py-2 bg-amber-500">
          <p className="text-xs font-semibold text-white truncate">
            Viewing as {viewAs.name}{viewAs.email ? ` · ${viewAs.email}` : ""}
          </p>
          <div className="flex items-center gap-1.5 flex-shrink-0">
            <button
              type="button"
              onClick={() => navigate("/admin")}
              className="px-2.5 py-1 rounded-lg bg-white/15 hover:bg-white/25 text-[11px] font-bold text-white"
            >
              Admin
            </button>
            <button
              type="button"
              onClick={stopViewAs}
              className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/20 hover:bg-white/30 text-[11px] font-bold text-white"
            >
              <EyeOff className="w-3.5 h-3.5" />
              Exit
            </button>
          </div>
        </div>
      )}
    </header>
  );
};

export default TopBar;
