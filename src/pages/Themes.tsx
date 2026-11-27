import { useState } from "react";
import FeaturePageShell from "@/components/layout/FeaturePageShell";
import { Palette, Check, PanelTop, Sun, Loader2, CalendarDays, LayoutGrid, Sparkles } from "lucide-react";
import { motion } from "framer-motion";
import { toast } from "sonner";
import { APP_THEMES, LOADER_PRESETS, hexToHsl, hslToHex, type AppTheme } from "@/lib/appThemes";
import { HEADER_COLOR_PRESETS } from "@/lib/chromeScenes";
import { HOME_TILE_PRESETS } from "@/lib/homeLayout";
import { useHomeTilesLayout } from "@/hooks/useHomeTilesLayout";
import { HomeTilesStylePreview } from "@/components/home/HomeTilesStylePreview";
import { HEADER_PICTURE_MODES, normalizeHeaderPictureMode } from "@/lib/headerBackdrop";
import { usePhotos } from "@/hooks/usePhotos";
import { useAppearance } from "@/hooks/useAppearance";
import { ChromeScenePicker, ChromeColorPicker } from "@/components/chrome/ChromeScenePicker";
import { Switch } from "@/components/ui/switch";
import { Input } from "@/components/ui/input";
import { useActiveHousehold } from "@/hooks/useActiveHousehold";
import { useHouseholdPhotos } from "@/hooks/useHouseholdPhotos";
import { useNavigate } from "react-router-dom";

type SectionId = "themes" | "header" | "greeting" | "loader" | "home" | "today";

const SECTIONS: { id: SectionId; label: string; icon: typeof Palette }[] = [
  { id: "themes", label: "Themes", icon: Palette },
  { id: "header", label: "Header", icon: PanelTop },
  { id: "greeting", label: "Greeting", icon: Sun },
  { id: "loader", label: "Loading", icon: Loader2 },
  { id: "home", label: "Home tiles", icon: LayoutGrid },
  { id: "today", label: "Today", icon: CalendarDays },
];

function ThemeExperiencePreview({ theme }: { theme: AppTheme }) {
  const style = theme.uiStyle ?? "classic";
  const primary = `hsl(${theme.light.primary})`;
  const gold = `hsl(${theme.light.gold})`;
  const bg = `hsl(${theme.light.background})`;
  const card = `hsl(${theme.light.card})`;
  const fg = `hsl(${theme.light.foreground})`;
  const floatingDock = style === "obsidian" || style === "aurora_play";

  return (
    <div
      aria-hidden="true"
      className="relative mt-3 overflow-hidden rounded-lg border border-foreground/20"
      style={{ background: bg }}
    >
      {/* Subtle pattern layer matching the real theme */}
      {style === "nordic" && (
        <div
          className="pointer-events-none absolute inset-0 opacity-60"
          style={{
            backgroundImage:
              "linear-gradient(to right, rgba(30,45,70,0.06) 1px, transparent 1px), linear-gradient(to bottom, rgba(30,45,70,0.06) 1px, transparent 1px)",
            backgroundSize: "14px 14px",
          }}
        />
      )}
      {style === "pop_press" && (
        <div
          className="pointer-events-none absolute inset-0 opacity-50"
          style={{
            backgroundImage: `radial-gradient(${primary} 0.9px, transparent 0.9px)`,
            backgroundSize: "9px 9px",
          }}
        />
      )}
      {style === "aurora_play" && (
        <div
          className="theme-aurora-banner-sheen pointer-events-none absolute inset-0 opacity-45"
          style={{
            background: "linear-gradient(120deg, rgba(168,85,247,0.35), rgba(45,212,191,0.28), rgba(236,72,153,0.35))",
          }}
        />
      )}

      {/* Mini TopBar */}
      <div
        className="relative flex h-5 items-center justify-between px-2"
        style={{
          background: theme.light["chrome-header"],
          borderBottom:
            style === "atelier"
              ? `2px double ${gold}`
              : style === "pop_press" || style === "nordic"
                ? `2px solid ${gold}`
                : "1px solid rgba(255,255,255,0.18)",
        }}
      >
        <div className="flex items-center gap-1">
          <span className="h-2.5 w-2.5 rounded-full" style={{ background: gold }} />
          <span className="h-1.5 w-10 rounded-[2px] bg-white/85" />
        </div>
        <div className="flex items-center gap-1">
          <span className="h-1.5 w-5 rounded-[2px] bg-white/60" />
          <span className="h-2 w-2 rounded-[2px] bg-white/50" />
        </div>
      </div>

      {/* Mini Body reflecting layout & card style */}
      <div className="relative space-y-1.5 p-2">
        {/* Mini Page Header */}
        <div
          className="flex items-center gap-1.5 px-2 py-1.5"
          style={{
            background: style === "aurora_play" ? theme.light["chrome-header"] : card,
            border:
              style === "pop_press"
                ? `1.5px solid ${fg}`
                : style === "atelier"
                  ? `2px double ${fg}`
                  : style === "nordic"
                    ? `1px solid rgba(30,45,70,0.16)`
                    : `1px solid rgba(15,23,42,0.14)`,
            borderLeft: style === "nordic" ? `3px solid ${primary}` : undefined,
            borderRadius: style === "aurora_play" ? "6px" : "4px",
            boxShadow: style === "pop_press" ? `2px 2px 0 ${fg}` : undefined,
          }}
        >
          <span
            className="h-3.5 w-3.5 shrink-0 rounded-[3px]"
            style={{ background: style === "pop_press" ? gold : primary }}
          />
          <div className="min-w-0 flex-1 space-y-1">
            <span
              className="block h-1.5 w-16 rounded-[2px]"
              style={{ background: style === "aurora_play" ? "#fff" : fg, opacity: 0.85 }}
            />
            <span
              className="block h-1 w-24 rounded-[2px]"
              style={{ background: style === "aurora_play" ? "rgba(255,255,255,0.65)" : fg, opacity: 0.35 }}
            />
          </div>
        </div>

        {/* Mini Tile Grid */}
        {style === "nordic" && (
          <div className="grid grid-cols-4 gap-1">
            {[primary, gold, primary, gold].map((c, idx) => (
              <div key={idx} className="flex flex-col items-center gap-1 rounded-[3px] border border-slate-900/12 bg-white py-1.5">
                <span className="h-2.5 w-2.5 rounded-[2px]" style={{ background: c }} />
                <span className="h-1 w-5 rounded-[1px] bg-slate-800/45" />
              </div>
            ))}
          </div>
        )}
        {style === "atelier" && (
          <div className="grid grid-cols-3 gap-1.5">
            <div className="col-span-2 flex flex-col justify-end rounded-[5px] p-1.5 text-white" style={{ background: primary, minHeight: "34px" }}>
              <span className="h-1.5 w-12 rounded-[1px] bg-white/90" />
              <span className="mt-1 h-1 w-8 rounded-[1px]" style={{ background: gold }} />
            </div>
            <div className="space-y-1">
              <div className="h-3.5 rounded-[3px] border border-stone-900/20" style={{ background: card }} />
              <div className="h-3.5 rounded-[3px] border border-stone-900/20" style={{ background: card }} />
            </div>
          </div>
        )}
        {style === "obsidian" && (
          <div className="grid grid-cols-3 gap-1.5">
            <div
              className="col-span-2 rounded-md border border-emerald-400/40 p-1.5"
              style={{ background: "rgba(14,23,36,0.88)", minHeight: "34px" }}
            >
              <span className="block h-1.5 w-10 rounded-[2px] bg-emerald-300/90" />
              <span className="mt-1.5 block h-1 w-16 rounded-[2px] bg-white/45" />
            </div>
            <div
              className="rounded-md border border-cyan-300/35 p-1.5"
              style={{ background: "rgba(18,32,46,0.82)" }}
            >
              <span className="block h-3 w-3 rounded-[3px]" style={{ background: gold }} />
            </div>
          </div>
        )}
        {style === "pop_press" && (
          <div className="grid grid-cols-3 gap-1.5">
            {[primary, gold, card].map((fill, idx) => (
              <div
                key={idx}
                className="flex h-8 items-center justify-center rounded-[4px]"
                style={{
                  background: fill,
                  border: `1.5px solid ${fg}`,
                  boxShadow: `2px 2px 0 ${fg}`,
                }}
              >
                <span
                  className="h-1.5 w-7 rounded-[1px]"
                  style={{ background: idx === 0 ? "#fff" : fg, opacity: 0.85 }}
                />
              </div>
            ))}
          </div>
        )}
        {style === "aurora_play" && (
          <div className="grid grid-cols-3 gap-1.5">
            {[
              "linear-gradient(135deg, #6d28d9, #db2777)",
              "linear-gradient(135deg, #0d9488, #2563eb)",
              "linear-gradient(135deg, #d97706, #e11d48)",
            ].map((grad, idx) => (
              <div
                key={idx}
                className="flex h-8 flex-col items-center justify-center gap-1 rounded-md border border-white/25"
                style={{ background: grad }}
              >
                <span className="h-2.5 w-2.5 rounded-[3px] bg-white/85" />
                <span className="h-1 w-6 rounded-[1px] bg-white/75" />
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Mini BottomNav (docked vs floating dock) */}
      <div className={floatingDock ? "px-2 pb-1.5 pt-0.5" : ""}>
        <div
          className={`flex h-4 items-center justify-around px-2 ${floatingDock ? "rounded-md border border-white/25" : ""}`}
          style={{
            background: theme.light["chrome-nav"],
            borderTop: !floatingDock ? `1.5px solid ${gold}` : undefined,
          }}
        >
          {[0, 1, 2, 3].map((idx) => (
            <span
              key={idx}
              className="h-2 w-4 rounded-[2px]"
              style={{
                background: idx === 0 ? gold : "rgba(255,255,255,0.45)",
              }}
            />
          ))}
        </div>
      </div>
    </div>
  );
}

function PhotoField({
  value,
  onChange,
}: {
  value: string;
  onChange: (url: string) => void;
}) {
  const { activeHouseholdId } = useActiveHousehold();
  const { photos } = useHouseholdPhotos(activeHouseholdId);

  return (
    <div className="space-y-2">
      <Input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="Picture URL (optional)"
        className="h-10 rounded-xl"
      />
      {photos.length > 0 && (
        <div className="flex gap-2 overflow-x-auto pb-1">
          <button
            type="button"
            onClick={() => onChange("")}
            className={`h-12 w-12 shrink-0 rounded-xl border text-[10px] font-semibold ${!value ? "border-primary" : "border-border"}`}
          >
            None
          </button>
          {photos.slice(0, 12).map((photo) => (
            <button
              key={photo.id}
              type="button"
              onClick={() => onChange(photo.url)}
              className={`h-12 w-12 shrink-0 overflow-hidden rounded-xl border ${value === photo.url ? "border-primary ring-2 ring-primary/30" : "border-border"}`}
            >
              <img src={photo.url} alt="" className="h-full w-full object-cover" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

const Themes = () => {
  const navigate = useNavigate();
  const [section, setSection] = useState<SectionId>("themes");
  const {
    themeId, customPrimary, customAccent, loader,
    theme, setThemeId, setCustomColors, setLoaderPreset, setLoaderEmojis,
    headerScene, headerSceneRotate, headerColor, headerPhotoUrl, headerShowWeather, headerShowDate, headerShowTime,
    headerPictureMode, headerAlbumIds, headerCelebrateToday, setHeaderDisplay,
    greetingScene, greetingColor, greetingPhotoUrl, greetingMatchHeader, setGreetingDisplay,
    loaderPresetRotate,
  } = useAppearance();
  const { layout: homeTiles, setPreset: setHomePreset } = useHomeTilesLayout();

  const photos = usePhotos();
  const pictureMode = normalizeHeaderPictureMode(headerPictureMode, !!headerPhotoUrl);
  const experiences = APP_THEMES.filter((t) => t.kind === "experience");
  const lifestyle = APP_THEMES.filter((t) => t.kind === "lifestyle");
  const colours = APP_THEMES.filter((t) => t.kind === "colour");
  const primaryHex = hslToHex(customPrimary || theme.light.primary);
  const accentHex = hslToHex(customAccent || theme.light.gold);

  const selectExperienceTheme = (selected: AppTheme) => {
    setThemeId(selected.id);
    if (selected.defaultHomePreset) {
      void setHomePreset(selected.defaultHomePreset);
    }
    toast.success(`${selected.name} applied with its matching layout and UI style`);
  };

  return (
    <FeaturePageShell title="Display / Themes" subtitle="Colours, layouts, header, loading icons and Today" icon={<Palette className="w-5 h-5" />}>
      <div className="flex min-w-0 gap-3 lg:gap-4">
        <aside className="w-[3.5rem] shrink-0 sm:w-[10.75rem]">
          <nav aria-label="Display sections" className="sticky top-2 space-y-1 rounded-2xl border border-foreground/20 bg-card p-1.5 shadow-card">
            {SECTIONS.map((item) => {
              const Icon = item.icon;
              const active = section === item.id;
              return (
                <button
                  type="button"
                  key={item.id}
                  onClick={() => setSection(item.id)}
                  aria-label={item.label}
                  aria-current={active ? "page" : undefined}
                  className={`flex min-h-[42px] w-full items-center gap-2 rounded-lg border px-1.5 py-2 text-left transition sm:px-2 ${
                    active ? "border-primary bg-primary text-primary-foreground btn-edge" : "border-transparent text-foreground/80 hover:bg-muted"
                  }`}
                >
                  <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-md ${active ? "bg-black/20 text-primary-foreground" : "bg-muted text-foreground"}`}>
                    <Icon className="h-4 w-4" />
                  </span>
                  <span className="hidden min-w-0 text-xs font-semibold sm:block">{item.label}</span>
                </button>
              );
            })}
          </nav>
        </aside>

        <div className="min-w-0 flex-1">
          {section === "themes" && (
            <>
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2 px-1">
                <div>
                  <h2 className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.12em] text-foreground">
                    <Sparkles className="h-3.5 w-3.5 text-gold" />
                    Full Experience Themes
                  </h2>
                  <p className="mt-0.5 text-xs text-foreground/75">
                    Each theme transforms the layout, navigation bar, page headers, cards, colours and motion from modern professional to fun and animated.
                  </p>
                </div>
              </div>

              <div className="mb-7 space-y-3.5">
                {experiences.map((t, i) => {
                  const isActive = themeId === t.id;
                  return (
                    <motion.button
                      key={t.id}
                      type="button"
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: 0.04 * i }}
                      onClick={() => selectExperienceTheme(t)}
                      className={`w-full rounded-xl border p-4 text-left transition-colors ${
                        isActive
                          ? "border-primary bg-card shadow-card ring-2 ring-primary/35"
                          : "border-foreground/20 bg-card shadow-card hover:border-primary/60"
                      }`}
                    >
                      <div className="flex items-start gap-3">
                        <span
                          className="btn-edge flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-xl"
                          style={{ background: `hsl(${t.light.primary})`, color: "#fff" }}
                        >
                          {t.icon}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <p className="font-display text-base font-semibold text-card-foreground">{t.name}</p>
                            {t.mood && (
                              <span
                                className="rounded-md px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.08em]"
                                style={{
                                  background: `hsl(${t.light.primary})`,
                                  color: `hsl(${t.light["primary-foreground"]})`,
                                }}
                              >
                                {t.mood}
                              </span>
                            )}
                            {t.motionLevel && (
                              <span
                                className="rounded-md px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.08em]"
                                style={{
                                  background: `hsl(${t.light.gold})`,
                                  color: `hsl(${t.light["gold-foreground"]})`,
                                }}
                              >
                                {t.motionLevel}
                              </span>
                            )}
                            {isActive && (
                              <span className="ml-auto inline-flex items-center gap-1 rounded-md bg-primary px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.08em] text-primary-foreground">
                                <Check className="h-3 w-3" /> Active
                              </span>
                            )}
                          </div>
                          <p className="mt-1 text-xs text-foreground/75">{t.description}</p>
                          {t.layoutSummary && (
                            <p className="mt-1 text-[11px] font-semibold text-primary">{t.layoutSummary}</p>
                          )}
                        </div>
                      </div>

                      <ThemeExperiencePreview theme={t} />

                      <div className="mt-3 flex gap-1.5">
                        <div className="h-4 flex-1 rounded-md" style={{ backgroundColor: `hsl(${t.light.primary})` }} />
                        <div className="h-4 flex-1 rounded-md" style={{ backgroundColor: `hsl(${t.light.gold})` }} />
                        <div className="h-4 flex-1 rounded-md border border-foreground/20" style={{ backgroundColor: `hsl(${t.light.background})` }} />
                        <div className="h-4 flex-1 rounded-md border border-foreground/20" style={{ backgroundColor: `hsl(${t.dark.background})` }} />
                      </div>
                    </motion.button>
                  );
                })}
              </div>

              <h2 className="text-[10px] font-bold uppercase tracking-[0.12em] text-foreground/75 mb-2">Lifestyle</h2>
              <div className="space-y-3 mb-6">
                {lifestyle.map((t, i) => {
                  const isActive = themeId === t.id;
                  return (
                    <motion.button
                      key={t.id}
                      type="button"
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: 0.04 * i }}
                      onClick={() => setThemeId(t.id)}
                      className={`w-full p-4 rounded-xl border text-left transition-all ${
                        isActive ? "border-primary shadow-card bg-card ring-2 ring-primary/30" : "border-foreground/20 bg-card shadow-card hover:border-primary/50"
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <span className="text-2xl">{t.icon}</span>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2">
                            <p className="text-sm font-semibold text-card-foreground">{t.name}</p>
                            {isActive && (
                              <span className="flex items-center gap-0.5 text-[10px] font-bold text-primary-foreground bg-primary px-2 py-0.5 rounded-md">
                                <Check className="w-3 h-3" /> Active
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-muted-foreground mt-0.5">{t.description}</p>
                        </div>
                      </div>
                      <div className="flex gap-2 mt-3">
                        <div className="h-6 flex-1 rounded-lg" style={{ backgroundColor: `hsl(${t.light.primary})` }} />
                        <div className="h-6 flex-1 rounded-lg" style={{ backgroundColor: `hsl(${t.light.gold})` }} />
                        <div className="h-6 flex-1 rounded-lg border border-border" style={{ backgroundColor: `hsl(${t.light.background})` }} />
                      </div>
                    </motion.button>
                  );
                })}
              </div>

              <h2 className="text-[10px] font-bold uppercase tracking-[0.12em] text-foreground/75 mb-2">Colours</h2>
              <div className="grid grid-cols-2 gap-2 mb-6">
                {colours.map((t) => {
                  const isActive = themeId === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setThemeId(t.id)}
                      className={`p-3 rounded-xl border text-left transition-all ${
                        isActive ? "border-primary shadow-card bg-card ring-2 ring-primary/30" : "border-foreground/20 bg-card shadow-card hover:border-primary/50"
                      }`}
                    >
                      <div className="flex items-center gap-2 mb-2">
                        <span className="text-lg">{t.icon}</span>
                        <p className="text-sm font-semibold">{t.name}</p>
                        {isActive && <Check className="w-3.5 h-3.5 text-primary ml-auto" />}
                      </div>
                      <div className="flex gap-1.5">
                        <div className="h-5 flex-1 rounded-md" style={{ backgroundColor: `hsl(${t.light.primary})` }} />
                        <div className="h-5 flex-1 rounded-md" style={{ backgroundColor: `hsl(${t.light.gold})` }} />
                      </div>
                    </button>
                  );
                })}
              </div>

              <h2 className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground mb-2">Edit colours</h2>
              <div className="rounded-xl border border-border/50 bg-card p-4 space-y-3">
                <p className="text-xs text-muted-foreground">Fine-tune the active theme. Changes apply everywhere.</p>
                <div className="grid grid-cols-2 gap-3">
                  <label className="flex items-center gap-2 text-sm font-medium">
                    <input
                      type="color"
                      value={primaryHex}
                      onChange={(e) => setCustomColors(hexToHsl(e.target.value), customAccent)}
                      className="w-9 h-9 rounded-lg border border-border cursor-pointer bg-transparent"
                    />
                    Primary
                  </label>
                  <label className="flex items-center gap-2 text-sm font-medium">
                    <input
                      type="color"
                      value={accentHex}
                      onChange={(e) => setCustomColors(customPrimary, hexToHsl(e.target.value))}
                      className="w-9 h-9 rounded-lg border border-border cursor-pointer bg-transparent"
                    />
                    Accent
                  </label>
                </div>
                {(customPrimary || customAccent) && (
                  <button onClick={() => setCustomColors("", "")} className="text-xs font-semibold text-primary hover:underline">
                    Reset to theme defaults
                  </button>
                )}
              </div>
            </>
          )}

          {section === "header" && (
            <div className="space-y-6">
              <p className="text-xs text-muted-foreground">
                Live weather follows what’s outside. Seasons follow the time of year. Text scenes rotate a short line from a large bank — jokes, pep talks, sceptic notes, or quotes.
              </p>
              <div>
                <h2 className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground mb-2">Animation</h2>
                <div className="mb-3 rounded-xl border border-border/50 bg-card p-4">
                  <label className="flex items-center justify-between gap-3 text-sm font-medium">
                    Rotate through the impressive scenes
                    <Switch checked={headerSceneRotate} onCheckedChange={(v) => setHeaderDisplay({ headerSceneRotate: v })} />
                  </label>
                  <p className="mt-1 text-[11px] text-muted-foreground">Cycles aurora, silk, nebula, ocean and a few others every few seconds.</p>
                </div>
                {!headerSceneRotate && (
                  <ChromeScenePicker value={headerScene} includeAuto onChange={(id) => setHeaderDisplay({ headerScene: id })} />
                )}
              </div>
              <div>
                <h2 className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground mb-2">Colour</h2>
                <ChromeColorPicker value={headerColor} presets={HEADER_COLOR_PRESETS} onChange={(value) => setHeaderDisplay({ headerColor: value })} />
              </div>
              <div>
                <h2 className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground mb-2">Pictures behind your name</h2>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {HEADER_PICTURE_MODES.map((option) => {
                    const selected = pictureMode === option.id;
                    return (
                      <button
                        key={option.id}
                        type="button"
                        onClick={() => setHeaderDisplay({ headerPictureMode: option.id })}
                        className={`rounded-xl border p-3 text-left transition-all ${
                          selected ? "border-primary bg-primary/10 shadow-card" : "border-border/50 bg-card hover:bg-muted"
                        }`}
                      >
                        <p className="text-[11px] font-semibold">{option.label}</p>
                        <p className="mt-0.5 text-[10px] leading-snug text-muted-foreground">{option.hint}</p>
                      </button>
                    );
                  })}
                </div>
                {pictureMode === "one" && (
                  <div className="mt-3">
                    <PhotoField value={headerPhotoUrl} onChange={(url) => setHeaderDisplay({ headerPhotoUrl: url, headerPictureMode: "one" })} />
                  </div>
                )}
                {(pictureMode === "album" || pictureMode === "today") && (
                  <div className="mt-3 space-y-2">
                    <p className="text-xs text-muted-foreground">
                      {photos.albums.length ? "Tap albums to include. Leave all off to rotate every photo." : "Add photos in the Photos page first."}
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {photos.albums.map((album) => {
                        const on = headerAlbumIds.includes(album.id);
                        return (
                          <button
                            key={album.id}
                            type="button"
                            onClick={() => {
                              const next = on
                                ? headerAlbumIds.filter((id) => id !== album.id)
                                : [...headerAlbumIds, album.id];
                              setHeaderDisplay({ headerAlbumIds: next, headerPictureMode: pictureMode });
                            }}
                            className={`rounded-md border px-3 py-1.5 text-xs font-semibold ${
                              on ? "border-primary bg-primary/10 text-primary" : "border-border bg-card text-foreground"
                            }`}
                          >
                            {album.name}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
              <div className="rounded-xl border border-border/50 bg-card p-4 space-y-3">
                <label className="flex items-center justify-between gap-3 text-sm font-medium">
                  Celebrate special days
                  <Switch checked={headerCelebrateToday} onCheckedChange={(v) => setHeaderDisplay({ headerCelebrateToday: v })} />
                </label>
                <p className="text-[10px] text-muted-foreground">Silk light or fireworks when the calendar says birthday, anniversary or a party.</p>
                <label className="flex items-center justify-between gap-3 text-sm font-medium">
                  Show date
                  <Switch checked={headerShowDate} onCheckedChange={(v) => setHeaderDisplay({ headerShowDate: v })} />
                </label>
                <label className="flex items-center justify-between gap-3 text-sm font-medium">
                  Show time
                  <Switch checked={headerShowTime} onCheckedChange={(v) => setHeaderDisplay({ headerShowTime: v })} />
                </label>
                <label className="flex items-center justify-between gap-3 text-sm font-medium">
                  Show current weather
                  <Switch checked={headerShowWeather} onCheckedChange={(v) => setHeaderDisplay({ headerShowWeather: v })} />
                </label>
              </div>
            </div>
          )}

          {section === "greeting" && (
            <div className="space-y-6">
              <p className="text-xs text-muted-foreground">
                The Good morning / Good evening box on the dashboard. Same atmospheres as the header — live weather and seasons included.
              </p>
              <div className="rounded-xl border border-border/50 bg-card p-4">
                <label className="flex items-center justify-between gap-3 text-sm font-medium">
                  Match header
                  <Switch checked={greetingMatchHeader} onCheckedChange={(v) => setGreetingDisplay({ greetingMatchHeader: v })} />
                </label>
                <p className="text-xs text-muted-foreground mt-1">Use the same animation, colour and picture as the header.</p>
              </div>
              {!greetingMatchHeader && (
                <>
                  <div>
                    <h2 className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground mb-2">Animation</h2>
                    <ChromeScenePicker value={greetingScene} onChange={(id) => setGreetingDisplay({ greetingScene: id })} />
                  </div>
                  <div>
                    <h2 className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground mb-2">Colour</h2>
                    <ChromeColorPicker value={greetingColor} presets={HEADER_COLOR_PRESETS} onChange={(value) => setGreetingDisplay({ greetingColor: value })} />
                  </div>
                  <div>
                    <h2 className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground mb-2">Picture</h2>
                    <PhotoField value={greetingPhotoUrl} onChange={(url) => setGreetingDisplay({ greetingPhotoUrl: url })} />
                  </div>
                </>
              )}
            </div>
          )}

          {section === "loader" && (
            <>
              <h2 className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground mb-2">Loading icons</h2>
              <p className="text-xs text-muted-foreground mb-3">
                Shown while pages load. Tap a pair, or type your own emojis.
              </p>
              <div className="mb-3 rounded-xl border border-border/50 bg-card p-4">
                <label className="flex items-center justify-between gap-3 text-sm font-medium">
                  Rotate the cinematic loaders
                  <Switch checked={loaderPresetRotate} onCheckedChange={(v) => setHeaderDisplay({ loaderPresetRotate: v })} />
                </label>
                <p className="mt-1 text-[11px] text-muted-foreground">Cycles orbit, bloom, constellation, ripple, silk and aurora.</p>
              </div>
              <div className="relative z-10 grid grid-cols-2 sm:grid-cols-4 gap-2 pb-4">
                {LOADER_PRESETS.map((p) => {
                  const selected = !loaderPresetRotate && loader.id === p.id && loader.left === p.left && loader.right === p.right;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setLoaderPreset(p.id)}
                      className={`relative z-10 p-3 rounded-xl border text-center transition-all cursor-pointer ${
                        selected ? "border-primary bg-primary/10 shadow-card" : "border-border/50 bg-card hover:bg-muted"
                      }`}
                    >
                      <p className="text-2xl leading-none mb-1.5 pointer-events-none">{p.left || p.right ? `${p.left}${p.right}` : "✦"}</p>
                      <p className="text-[11px] font-semibold pointer-events-none">{p.label}</p>
                    </button>
                  );
                })}
              </div>
              <div className="relative z-10 rounded-xl border border-border/50 bg-card p-4 space-y-2">
                <p className="text-xs font-semibold">Custom pair</p>
                <div className="flex items-center gap-2">
                  <input
                    value={loader.left}
                    onChange={(e) => setLoaderEmojis(e.target.value, loader.right)}
                    className="h-12 w-16 rounded-xl border border-border bg-background text-center text-2xl"
                    maxLength={8}
                  />
                  <input
                    value={loader.right}
                    onChange={(e) => setLoaderEmojis(loader.left, e.target.value)}
                    className="h-12 w-16 rounded-xl border border-border bg-background text-center text-2xl"
                    maxLength={8}
                  />
                  <p className="text-xs text-muted-foreground">Tap a preset above, or type any two emojis.</p>
                </div>
              </div>
            </>
          )}

          {section === "home" && (
            <div className="space-y-4">
              <p className="text-xs text-muted-foreground">
                This only changes the Tiles home — colour, icon treatment, motion and layout. Today is a separate page.
              </p>
              {(() => {
                const active = HOME_TILE_PRESETS.find((item) => item.id === (homeTiles.preset ?? "classic")) ?? HOME_TILE_PRESETS[0];
                return (
                  <div className="rounded-2xl border border-primary/25 bg-primary/8 p-3 shadow-card">
                    <div className="mb-2 flex items-center justify-between gap-2">
                      <div>
                        <p className="text-sm font-semibold">Now using {active.label}</p>
                        <p className="text-[11px] text-muted-foreground">{active.hint}</p>
                      </div>
                      <span className="rounded-md bg-background px-2 py-0.5 text-[10px] font-semibold">{active.feel}</span>
                    </div>
                    <HomeTilesStylePreview preset={active.id} large />
                  </div>
                );
              })()}
              <div className="space-y-3">
                {HOME_TILE_PRESETS.map((option) => {
                  const selected = (homeTiles.preset ?? "classic") === option.id;
                  return (
                    <button
                      key={option.id}
                      type="button"
                      onClick={() => void setHomePreset(option.id)}
                      className={`w-full rounded-2xl border p-3 text-left shadow-card transition-all ${
                        selected ? "border-primary bg-primary/10" : "border-border/50 bg-card hover:bg-muted/30"
                      }`}
                    >
                      <div className="mb-2 flex items-center justify-between gap-2">
                        <div>
                          <p className="text-sm font-semibold">{option.label}</p>
                          <p className="mt-0.5 text-[11px] text-muted-foreground">{option.hint}</p>
                        </div>
                        <span className="rounded-md bg-background px-2 py-0.5 text-[10px] font-semibold text-muted-foreground">{option.feel}</span>
                      </div>
                      <HomeTilesStylePreview preset={option.id} />
                    </button>
                  );
                })}
              </div>
              <button
                type="button"
                onClick={() => navigate("/dashboard?view=tiles")}
                className="h-11 w-full rounded-xl bg-gradient-primary text-sm font-semibold text-primary-foreground shadow-card"
              >
                Open Home tiles
              </button>
            </div>
          )}

          {section === "today" && (
            <div className="rounded-2xl border border-border/50 bg-card p-5 shadow-card space-y-3">
              <p className="text-sm font-semibold">Today page</p>
              <p className="text-xs text-muted-foreground leading-relaxed">
                Add, hide and rearrange widgets on Today itself. Edit mode also lets you tint each tile. New widgets include calendar, birthdays, weather, photos, bills and the family message board.
              </p>
              <button
                type="button"
                onClick={() => navigate("/today")}
                className="w-full h-11 rounded-xl bg-gradient-primary text-primary-foreground text-sm font-semibold shadow-card"
              >
                Open Today
              </button>
            </div>
          )}
        </div>
      </div>
    </FeaturePageShell>
  );
};

export default Themes;
