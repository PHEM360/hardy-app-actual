import { motion } from "framer-motion";
import { ChevronLeft, Sparkles } from "lucide-react";
import { useLocation, useNavigate } from "react-router-dom";
import PageShareBar from "@/components/sharing/PageShareBar";
import { useAppearance } from "@/hooks/useAppearance";

interface FeaturePageShellProps {
  title: string;
  subtitle?: string;
  children?: React.ReactNode;
  icon?: React.ReactNode;
  action?: React.ReactNode;
  /** Enables page sharing + "view as" for this page key. Omit on household pages. */
  sharePage?: string;
  /** Replaces the default whole-page share button when this page needs a custom share flow. */
  shareAccess?: React.ReactNode;
  /** Hide the back row (standalone calendar webapp). */
  hideBack?: boolean;
  /** Trim phone side gutters by about 1mm so a month grid can use more width. */
  tightGutter?: boolean;
}

const FeaturePageShell = ({ title, subtitle, children, icon, action, sharePage, shareAccess, hideBack, tightGutter }: FeaturePageShellProps) => {
  const navigate = useNavigate();
  const location = useLocation();
  const { theme } = useAppearance();
  const uiStyle = theme.uiStyle ?? "classic";
  const comparePage = sharePage === "calendar" ? sharePage : null;
  const focusPath = comparePage ? `/${comparePage}-focus` : "";
  const currentPath = comparePage ? `/${comparePage}` : "";
  const focusSelected = !!comparePage && location.pathname === focusPath;

  const switchDesign = (focus: boolean) => {
    if (!comparePage) return;
    navigate({ pathname: focus ? focusPath : currentPath, search: location.search });
  };

  const isBannerDark = uiStyle === "aurora_play";

  const headerContainerClass =
    uiStyle === "nordic"
      ? "relative flex flex-wrap items-center gap-3 border-l-4 border-l-primary border-b border-foreground/20 bg-card px-4 py-3.5 rounded-r-xl shadow-card"
      : uiStyle === "atelier"
        ? "relative flex flex-wrap items-center gap-3 border-y-[3px] border-double border-foreground/25 py-4"
        : uiStyle === "obsidian"
          ? "relative flex flex-wrap items-center gap-3 overflow-hidden rounded-xl border border-primary/30 bg-card px-4 py-4 shadow-card"
          : uiStyle === "pop_press"
            ? "relative flex flex-wrap items-center gap-3 rounded-xl border-2 border-foreground bg-card px-4 py-4 shadow-card"
            : uiStyle === "aurora_play"
              ? "relative flex flex-wrap items-center gap-3 overflow-hidden rounded-2xl border border-white/20 px-4 py-4 text-white shadow-elevated"
              : "relative flex flex-wrap items-center gap-3 border-b border-foreground/20 pb-4 after:absolute after:-bottom-px after:left-0 after:h-[3px] after:w-14 after:bg-gold";

  const iconWrapClass =
    uiStyle === "pop_press"
      ? "btn-edge flex h-12 w-12 flex-shrink-0 items-center justify-center rounded-lg bg-gold text-gold-foreground"
      : uiStyle === "aurora_play"
        ? "flex h-12 w-12 flex-shrink-0 items-center justify-center rounded-lg border border-white/25 bg-white/15 text-white backdrop-blur-sm"
        : "btn-edge flex h-12 w-12 flex-shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground";

  return (
    <div
      className="mx-auto w-full min-w-0 overflow-x-hidden py-4 sm:py-5"
      style={{
        paddingLeft: `max(${tightGutter ? "0.75rem" : "1rem"}, env(safe-area-inset-left, 0px))`,
        paddingRight: `max(${tightGutter ? "0.75rem" : "1rem"}, env(safe-area-inset-right, 0px))`,
      }}
    >
      <motion.div
        initial={{ opacity: 0, y: uiStyle === "aurora_play" ? 12 : 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={
          uiStyle === "aurora_play"
            ? { type: "spring", stiffness: 360, damping: 26 }
            : { duration: 0.2 }
        }
        className="mb-5"
      >
        {!hideBack && (
        <div className="sticky top-0 z-30 -mx-1 mb-3 bg-background/95 px-1 pb-1 backdrop-blur-sm">
          <button
            type="button"
            onClick={() => navigate(-1)}
            className="page-back group text-primary transition-colors hover:bg-card"
          >
            <ChevronLeft className="h-5 w-5 transition-transform group-hover:-translate-x-0.5" strokeWidth={2.5} />
            Back
          </button>
        </div>
        )}
        <div
          className={headerContainerClass}
          style={
            uiStyle === "aurora_play"
              ? { background: "var(--chrome-header, var(--gradient-hero))" }
              : undefined
          }
        >
          {uiStyle === "obsidian" && (
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 top-0 h-[2px]"
              style={{ background: "linear-gradient(90deg, hsl(var(--primary)), hsl(var(--gold)), transparent)" }}
            />
          )}
          {uiStyle === "aurora_play" && (
            <span
              aria-hidden="true"
              className="theme-aurora-banner-sheen pointer-events-none absolute inset-y-0 -left-1/4 w-1/2"
              style={{
                background: "linear-gradient(100deg, transparent, rgba(255,255,255,0.18), transparent)",
              }}
            />
          )}
          {icon && (
            <div className={`relative z-10 ${iconWrapClass}`}>
              {icon}
            </div>
          )}
          <div className="relative z-10 min-w-[60%] flex-1 sm:min-w-0">
            {uiStyle === "atelier" && (
              <p className="mb-1 text-[10px] font-bold uppercase tracking-[0.16em] text-gold">
                Hardy Hub Journal
              </p>
            )}
            <h1
              className={`font-display text-[1.75rem] font-semibold leading-[1.1] ${
                isBannerDark ? "text-white" : "text-foreground"
              }`}
            >
              {title}
            </h1>
            {subtitle && (
              <p className={`mt-1 text-sm ${isBannerDark ? "text-white/80" : "text-foreground/70"}`}>
                {subtitle}
              </p>
            )}
          </div>
          {comparePage && (
            <div className="relative z-10 flex shrink-0 items-center rounded-xl border border-border/60 bg-muted/55 p-1" aria-label={`${comparePage} design`}>
              <button
                type="button"
                onClick={() => switchDesign(false)}
                className={`rounded-lg px-2.5 py-1.5 text-[11px] font-semibold transition sm:text-xs ${!focusSelected ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"}`}
              >
                Current
              </button>
              <button
                type="button"
                onClick={() => switchDesign(true)}
                className={`rounded-lg px-2.5 py-1.5 text-[11px] font-semibold transition sm:text-xs ${focusSelected ? "bg-primary text-primary-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"}`}
              >
                Focus
              </button>
            </div>
          )}
          {(sharePage || action) && (
            <div className="relative z-10 flex-shrink-0">
              {sharePage ? <PageShareBar page={sharePage} extra={action} access={shareAccess} /> : action}
            </div>
          )}
        </div>
      </motion.div>
      {children || (
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
          className="rounded-2xl border-2 border-dashed border-border bg-gradient-card p-10 text-center shadow-soft"
        >
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-accent text-accent-foreground">
            <Sparkles className="h-5 w-5" />
          </div>
          <p className="text-sm text-muted-foreground">
            This feature is coming soon. The module structure is ready for development.
          </p>
        </motion.div>
      )}
    </div>
  );
};

export default FeaturePageShell;