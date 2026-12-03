import type { ChromeSceneId } from "@/lib/chromeScenes";
import type { HomeTilesPresetId } from "@/lib/homeLayout";

/** HSL components as used by the app's CSS variables, e.g. "178 62% 30%". */
export type Hsl = string;

export interface ThemeVars {
  background: Hsl;
  foreground: Hsl;
  card: Hsl;
  "card-foreground": Hsl;
  popover: Hsl;
  "popover-foreground": Hsl;
  primary: Hsl;
  "primary-foreground": Hsl;
  secondary: Hsl;
  "secondary-foreground": Hsl;
  muted: Hsl;
  "muted-foreground": Hsl;
  accent: Hsl;
  "accent-foreground": Hsl;
  border: Hsl;
  input: Hsl;
  ring: Hsl;
  gold: Hsl;
  "gold-foreground": Hsl;
  "chart-1": Hsl;
  "chart-2": Hsl;
  "gradient-primary": string;
  "gradient-warm": string;
  "gradient-accent": string;
  "gradient-hero": string;
  "chrome-header": string;
  "chrome-nav": string;
  "shadow-glow": string;
  "shadow-accent": string;
}

export type ThemeAtmosphere = "none" | "stars" | "farm" | "sea" | "celestial";

export type ThemeUiStyle =
  | "classic"
  | "nordic"
  | "atelier"
  | "obsidian"
  | "pop_press"
  | "aurora_play";

export interface AppTheme {
  id: string;
  name: string;
  description: string;
  icon: string;
  kind: "lifestyle" | "colour" | "experience";
  atmosphere: ThemeAtmosphere;
  decorations: string[];
  defaultLoader: string;
  uiStyle?: ThemeUiStyle;
  mood?: string;
  layoutSummary?: string;
  motionLevel?: "Calm" | "Refined" | "Ambient" | "Lively" | "Animated";
  defaultHomePreset?: HomeTilesPresetId;
  defaultHeaderScene?: ChromeSceneId;
  light: ThemeVars;
  dark: ThemeVars;
}

function palette(p: {
  primary: Hsl;
  primaryFg: Hsl;
  gold: Hsl;
  goldFg: Hsl;
  bg: Hsl;
  fg: Hsl;
  card: Hsl;
  muted: Hsl;
  mutedFg: Hsl;
  accent: Hsl;
  accentFg: Hsl;
  border: Hsl;
  secondary: Hsl;
  heroFrom: string;
  heroMid: string;
  heroTo: string;
}): ThemeVars {
  const [ph, ps, pl] = p.primary.split(" ");
  const [gh, gs, gl] = p.gold.split(" ");
  return {
    background: p.bg,
    foreground: p.fg,
    card: p.card,
    "card-foreground": p.fg,
    popover: p.card,
    "popover-foreground": p.fg,
    primary: p.primary,
    "primary-foreground": p.primaryFg,
    secondary: p.secondary,
    "secondary-foreground": p.fg,
    muted: p.muted,
    "muted-foreground": p.mutedFg,
    accent: p.accent,
    "accent-foreground": p.accentFg,
    border: p.border,
    input: p.border,
    ring: p.primary,
    gold: p.gold,
    "gold-foreground": p.goldFg,
    "chart-1": p.primary,
    "chart-2": p.gold,
    "gradient-primary": `linear-gradient(135deg, hsl(${ph} ${ps} ${Math.max(parseInt(pl) - 8, 12)}%), hsl(${p.primary}))`,
    "gradient-warm": `linear-gradient(135deg, hsl(${p.gold}), hsl(${gh} ${gs} ${Math.min(parseInt(gl) + 6, 62)}%))`,
    "gradient-accent": `linear-gradient(135deg, hsl(${p.primary}), hsl(${p.gold}))`,
    "gradient-hero": `linear-gradient(160deg, ${p.heroFrom} 0%, ${p.heroMid} 50%, ${p.heroTo} 100%)`,
    "chrome-header": `linear-gradient(135deg, ${p.heroFrom} 0%, ${p.heroMid} 40%, ${p.heroTo} 100%)`,
    "chrome-nav": `linear-gradient(135deg, ${p.heroTo} 0%, ${p.heroMid} 50%, ${p.heroFrom} 100%)`,
    "shadow-glow": `0 0 24px hsl(${p.primary} / 0.35)`,
    "shadow-accent": `0 6px 20px -4px hsl(${p.gold} / 0.30)`,
  };
}

export const APP_THEMES: AppTheme[] = [
  {
    id: "default",
    name: "Hardy Hub",
    description: "Deep teal, brass and warm stone. The signature look",
    icon: "🏠",
    kind: "lifestyle",
    atmosphere: "stars",
    decorations: [],
    defaultLoader: "dogs",
    // Premium register: a deep teal that sits close to ink, a brass accent
    // (not a bright orange gold), and ivory cards on a warm stone canvas. The
    // canvas is 12 points darker than the cards so boxes never blend in.
    light: palette({
      primary: "176 58% 21%", primaryFg: "40 40% 97%",
      gold: "40 52% 50%", goldFg: "32 45% 12%",
      bg: "38 20% 87%", fg: "222 42% 13%", card: "42 45% 99%",
      muted: "38 16% 82%", mutedFg: "222 16% 34%",
      accent: "176 28% 88%", accentFg: "176 62% 16%",
      border: "36 16% 72%", secondary: "40 28% 94%",
      heroFrom: "hsl(176, 58%, 16%)", heroMid: "hsl(200, 45%, 17%)", heroTo: "hsl(222, 45%, 14%)",
    }),
    dark: palette({
      primary: "176 45% 42%", primaryFg: "222 40% 9%",
      gold: "40 58% 58%", goldFg: "32 45% 10%",
      bg: "222 38% 9%", fg: "40 30% 94%", card: "222 32% 14%",
      muted: "222 22% 19%", mutedFg: "222 14% 66%",
      accent: "176 32% 18%", accentFg: "176 50% 74%",
      border: "222 22% 25%", secondary: "222 24% 20%",
      heroFrom: "hsl(176, 42%, 13%)", heroMid: "hsl(205, 38%, 12%)", heroTo: "hsl(222, 38%, 9%)",
    }),
  },
  {
    id: "sailing",
    name: "Sailing",
    description: "Navy hull, brass fittings, salt-spray skies",
    icon: "⛵",
    kind: "lifestyle",
    atmosphere: "sea",
    decorations: ["⛵", "🌊", "⚓"],
    defaultLoader: "sea",
    light: palette({
      primary: "210 52% 28%", primaryFg: "40 40% 98%",
      gold: "38 48% 48%", goldFg: "28 40% 14%",
      bg: "198 28% 92%", fg: "214 40% 14%", card: "0 0% 100%",
      muted: "198 18% 84%", mutedFg: "214 18% 38%",
      accent: "198 40% 88%", accentFg: "210 50% 24%",
      border: "200 20% 76%", secondary: "198 22% 94%",
      heroFrom: "hsl(210, 55%, 18%)", heroMid: "hsl(198, 40%, 22%)", heroTo: "hsl(190, 35%, 20%)",
    }),
    dark: palette({
      primary: "200 55% 48%", primaryFg: "210 40% 8%",
      gold: "38 55% 58%", goldFg: "28 35% 10%",
      bg: "214 38% 9%", fg: "198 20% 94%", card: "214 32% 13%",
      muted: "214 24% 18%", mutedFg: "200 16% 68%",
      accent: "210 30% 18%", accentFg: "198 50% 78%",
      border: "214 22% 22%", secondary: "214 26% 16%",
      heroFrom: "hsl(214, 45%, 8%)", heroMid: "hsl(200, 40%, 12%)", heroTo: "hsl(190, 30%, 10%)",
    }),
  },
  {
    id: "farming",
    name: "Farming",
    description: "Hedgerow green, soil brown, harvest gold",
    icon: "🚜",
    kind: "lifestyle",
    atmosphere: "farm",
    decorations: ["🌾", "🚜", "🐄"],
    defaultLoader: "orbit",
    light: palette({
      primary: "95 38% 28%", primaryFg: "42 50% 97%",
      gold: "38 62% 44%", goldFg: "28 40% 12%",
      bg: "42 32% 93%", fg: "30 28% 14%", card: "40 40% 98%",
      muted: "42 22% 86%", mutedFg: "30 16% 38%",
      accent: "88 30% 88%", accentFg: "95 40% 22%",
      border: "40 18% 76%", secondary: "42 24% 94%",
      heroFrom: "hsl(95, 40%, 18%)", heroMid: "hsl(40, 35%, 22%)", heroTo: "hsl(28, 30%, 18%)",
    }),
    dark: palette({
      primary: "95 35% 46%", primaryFg: "30 30% 8%",
      gold: "38 70% 56%", goldFg: "28 35% 10%",
      bg: "30 22% 9%", fg: "42 25% 94%", card: "30 18% 13%",
      muted: "30 14% 18%", mutedFg: "40 14% 68%",
      accent: "95 22% 16%", accentFg: "88 40% 72%",
      border: "30 14% 22%", secondary: "30 16% 16%",
      heroFrom: "hsl(95, 30%, 10%)", heroMid: "hsl(40, 25%, 12%)", heroTo: "hsl(28, 22%, 9%)",
    }),
  },
  {
    id: "god",
    name: "Celestial",
    description: "Stained-glass purple, incense ivory, sacred gold",
    icon: "✨",
    kind: "lifestyle",
    atmosphere: "celestial",
    decorations: ["✨", "🕯️", "🌙"],
    defaultLoader: "birds",
    light: palette({
      primary: "272 42% 32%", primaryFg: "42 50% 97%",
      gold: "42 78% 48%", goldFg: "30 50% 12%",
      bg: "40 28% 94%", fg: "272 28% 14%", card: "0 0% 100%",
      muted: "40 18% 86%", mutedFg: "272 12% 40%",
      accent: "272 35% 92%", accentFg: "272 45% 28%",
      border: "40 16% 78%", secondary: "40 22% 95%",
      heroFrom: "hsl(272, 45%, 18%)", heroMid: "hsl(280, 35%, 22%)", heroTo: "hsl(42, 40%, 22%)",
    }),
    dark: palette({
      primary: "272 48% 62%", primaryFg: "272 30% 10%",
      gold: "42 80% 58%", goldFg: "30 40% 10%",
      bg: "272 28% 8%", fg: "40 30% 95%", card: "272 24% 13%",
      muted: "272 18% 18%", mutedFg: "40 16% 70%",
      accent: "272 28% 18%", accentFg: "42 70% 78%",
      border: "272 18% 22%", secondary: "272 20% 16%",
      heroFrom: "hsl(272, 40%, 8%)", heroMid: "hsl(280, 30%, 12%)", heroTo: "hsl(42, 30%, 12%)",
    }),
  },
  {
    id: "forest",
    name: "Forest",
    description: "Deep moss and fern",
    icon: "🌲",
    kind: "colour",
    atmosphere: "none",
    decorations: [],
    defaultLoader: "wildlife",
    light: palette({
      primary: "152 42% 28%", primaryFg: "0 0% 100%",
      gold: "88 40% 42%", goldFg: "90 30% 10%",
      bg: "140 18% 93%", fg: "150 25% 12%", card: "0 0% 100%",
      muted: "140 12% 86%", mutedFg: "150 12% 38%",
      accent: "152 30% 90%", accentFg: "152 45% 22%",
      border: "140 12% 78%", secondary: "140 14% 95%",
      heroFrom: "hsl(152, 40%, 16%)", heroMid: "hsl(160, 30%, 18%)", heroTo: "hsl(140, 25%, 14%)",
    }),
    dark: palette({
      primary: "152 40% 48%", primaryFg: "150 30% 8%",
      gold: "88 45% 55%", goldFg: "90 25% 8%",
      bg: "150 22% 8%", fg: "140 15% 94%", card: "150 18% 12%",
      muted: "150 14% 16%", mutedFg: "140 12% 68%",
      accent: "152 22% 16%", accentFg: "152 40% 72%",
      border: "150 14% 20%", secondary: "150 16% 14%",
      heroFrom: "hsl(152, 30%, 8%)", heroMid: "hsl(160, 22%, 10%)", heroTo: "hsl(140, 20%, 8%)",
    }),
  },
  {
    id: "rose",
    name: "Rose",
    description: "Blush pink and berry",
    icon: "🌹",
    kind: "colour",
    atmosphere: "none",
    decorations: [],
    defaultLoader: "birds",
    light: palette({
      primary: "340 55% 42%", primaryFg: "0 0% 100%",
      gold: "18 70% 55%", goldFg: "15 40% 12%",
      bg: "350 30% 95%", fg: "340 30% 14%", card: "0 0% 100%",
      muted: "350 18% 88%", mutedFg: "340 12% 40%",
      accent: "340 40% 92%", accentFg: "340 50% 32%",
      border: "350 16% 80%", secondary: "350 22% 95%",
      heroFrom: "hsl(340, 45%, 22%)", heroMid: "hsl(350, 35%, 24%)", heroTo: "hsl(18, 40%, 28%)",
    }),
    dark: palette({
      primary: "340 55% 62%", primaryFg: "340 30% 10%",
      gold: "18 75% 62%", goldFg: "15 35% 10%",
      bg: "340 22% 9%", fg: "350 20% 95%", card: "340 18% 13%",
      muted: "340 14% 18%", mutedFg: "350 12% 68%",
      accent: "340 22% 16%", accentFg: "340 50% 78%",
      border: "340 14% 22%", secondary: "340 16% 16%",
      heroFrom: "hsl(340, 30%, 8%)", heroMid: "hsl(350, 22%, 10%)", heroTo: "hsl(18, 25%, 12%)",
    }),
  },
  {
    id: "slate",
    name: "Slate",
    description: "Cool stone and steel",
    icon: "🪨",
    kind: "colour",
    atmosphere: "none",
    decorations: [],
    defaultLoader: "dogs",
    light: palette({
      primary: "215 18% 32%", primaryFg: "0 0% 100%",
      gold: "32 20% 48%", goldFg: "30 20% 12%",
      bg: "210 14% 93%", fg: "220 20% 12%", card: "0 0% 100%",
      muted: "210 10% 86%", mutedFg: "220 10% 40%",
      accent: "210 14% 90%", accentFg: "215 20% 28%",
      border: "210 10% 78%", secondary: "210 12% 95%",
      heroFrom: "hsl(215, 22%, 16%)", heroMid: "hsl(210, 16%, 20%)", heroTo: "hsl(220, 18%, 14%)",
    }),
    dark: palette({
      primary: "210 16% 62%", primaryFg: "220 20% 8%",
      gold: "32 25% 58%", goldFg: "30 15% 8%",
      bg: "220 16% 8%", fg: "210 12% 94%", card: "220 14% 12%",
      muted: "220 10% 16%", mutedFg: "210 8% 68%",
      accent: "215 12% 16%", accentFg: "210 14% 78%",
      border: "220 10% 20%", secondary: "220 12% 14%",
      heroFrom: "hsl(220, 18%, 7%)", heroMid: "hsl(215, 14%, 10%)", heroTo: "hsl(210, 12%, 8%)",
    }),
  },
  {
    id: "coral",
    name: "Coral",
    description: "Warm reef orange",
    icon: "🪸",
    kind: "colour",
    atmosphere: "sea",
    decorations: [],
    defaultLoader: "sea",
    light: palette({
      primary: "16 72% 48%", primaryFg: "0 0% 100%",
      gold: "38 80% 52%", goldFg: "25 40% 12%",
      bg: "24 40% 95%", fg: "16 30% 14%", card: "0 0% 100%",
      muted: "24 22% 88%", mutedFg: "16 12% 40%",
      accent: "16 50% 92%", accentFg: "16 60% 32%",
      border: "24 18% 80%", secondary: "24 28% 95%",
      heroFrom: "hsl(16, 55%, 28%)", heroMid: "hsl(24, 45%, 30%)", heroTo: "hsl(200, 30%, 22%)",
    }),
    dark: palette({
      primary: "16 70% 58%", primaryFg: "16 30% 8%",
      gold: "38 80% 60%", goldFg: "25 30% 8%",
      bg: "16 22% 8%", fg: "24 20% 95%", card: "16 18% 12%",
      muted: "16 14% 16%", mutedFg: "24 12% 68%",
      accent: "16 24% 16%", accentFg: "16 60% 78%",
      border: "16 14% 20%", secondary: "16 16% 14%",
      heroFrom: "hsl(16, 35%, 8%)", heroMid: "hsl(24, 28%, 10%)", heroTo: "hsl(200, 22%, 10%)",
    }),
  },
  // ── 5 Full-Experience Themes: Modern Professional -> Fun & Animated ──
  {
    id: "nordic",
    name: "Nordic Studio",
    description: "Crisp architectural grid, cool alabaster surfaces and precision hairline chrome",
    icon: "🏛️",
    kind: "experience",
    atmosphere: "none",
    decorations: [],
    defaultLoader: "ripple",
    uiStyle: "nordic",
    mood: "Modern Professional",
    layoutSummary: "Compact grid, hairline rail and crisp flat cards",
    motionLevel: "Calm",
    defaultHomePreset: "compact",
    defaultHeaderScene: "glass",
    light: palette({
      primary: "218 52% 24%", primaryFg: "210 40% 98%",
      gold: "194 56% 36%", goldFg: "0 0% 100%",
      bg: "216 20% 89%", fg: "220 34% 12%", card: "0 0% 100%",
      muted: "216 16% 83%", mutedFg: "218 16% 36%",
      accent: "210 28% 92%", accentFg: "218 52% 22%",
      border: "216 18% 74%", secondary: "214 22% 95%",
      heroFrom: "hsl(220, 40%, 14%)", heroMid: "hsl(216, 36%, 18%)", heroTo: "hsl(212, 32%, 15%)",
    }),
    dark: palette({
      primary: "204 64% 58%", primaryFg: "220 38% 9%",
      gold: "190 54% 52%", goldFg: "220 38% 9%",
      bg: "220 26% 9%", fg: "214 22% 95%", card: "220 22% 14%",
      muted: "220 18% 19%", mutedFg: "216 14% 68%",
      accent: "216 26% 20%", accentFg: "204 64% 78%",
      border: "218 18% 25%", secondary: "220 20% 17%",
      heroFrom: "hsl(220, 32%, 9%)", heroMid: "hsl(218, 28%, 12%)", heroTo: "hsl(214, 28%, 10%)",
    }),
  },
  {
    id: "atelier",
    name: "Atelier Editorial",
    description: "Warm gallery parchment, espresso ink, copper rules and magazine layout rhythm",
    icon: "📰",
    kind: "experience",
    atmosphere: "none",
    decorations: [],
    defaultLoader: "silkspin",
    uiStyle: "atelier",
    mood: "Warm Editorial",
    layoutSummary: "Magazine grid, double rules and gallery spacing",
    motionLevel: "Refined",
    defaultHomePreset: "magazine",
    defaultHeaderScene: "rainglass",
    light: palette({
      primary: "22 26% 18%", primaryFg: "38 42% 97%",
      gold: "18 58% 42%", goldFg: "38 45% 98%",
      bg: "34 24% 87%", fg: "24 30% 12%", card: "38 42% 98%",
      muted: "34 18% 81%", mutedFg: "24 16% 36%",
      accent: "26 32% 89%", accentFg: "22 34% 18%",
      border: "32 18% 70%", secondary: "36 28% 93%",
      heroFrom: "hsl(22, 28%, 15%)", heroMid: "hsl(20, 24%, 19%)", heroTo: "hsl(16, 30%, 16%)",
    }),
    dark: palette({
      primary: "26 52% 62%", primaryFg: "24 30% 10%",
      gold: "22 64% 56%", goldFg: "24 30% 10%",
      bg: "24 22% 9%", fg: "38 30% 94%", card: "24 18% 14%",
      muted: "24 15% 19%", mutedFg: "32 14% 68%",
      accent: "22 24% 20%", accentFg: "26 58% 76%",
      border: "24 16% 26%", secondary: "24 16% 17%",
      heroFrom: "hsl(22, 24%, 10%)", heroMid: "hsl(20, 22%, 13%)", heroTo: "hsl(16, 26%, 10%)",
    }),
  },
  {
    id: "obsidian",
    name: "Obsidian Glass",
    description: "Frosted smoked glass panels, emerald accents and a floating navigation dock",
    icon: "💎",
    kind: "experience",
    atmosphere: "stars",
    decorations: [],
    defaultLoader: "orbit",
    uiStyle: "obsidian",
    mood: "Sleek Tech",
    layoutSummary: "Bento glass panels, aurora bar and floating dock",
    motionLevel: "Ambient",
    defaultHomePreset: "bento",
    defaultHeaderScene: "aurora",
    light: palette({
      primary: "168 62% 27%", primaryFg: "168 30% 98%",
      gold: "194 66% 42%", goldFg: "0 0% 100%",
      bg: "220 22% 87%", fg: "222 36% 12%", card: "216 32% 98%",
      muted: "220 18% 81%", mutedFg: "220 16% 35%",
      accent: "172 34% 89%", accentFg: "168 62% 22%",
      border: "218 20% 72%", secondary: "218 24% 93%",
      heroFrom: "hsl(222, 34%, 11%)", heroMid: "hsl(198, 42%, 15%)", heroTo: "hsl(172, 46%, 14%)",
    }),
    dark: palette({
      primary: "168 70% 48%", primaryFg: "222 40% 8%",
      gold: "194 74% 58%", goldFg: "222 40% 8%",
      bg: "224 34% 7%", fg: "210 28% 95%", card: "222 28% 13%",
      muted: "222 22% 18%", mutedFg: "214 16% 68%",
      accent: "176 32% 18%", accentFg: "168 70% 74%",
      border: "220 22% 24%", secondary: "222 24% 16%",
      heroFrom: "hsl(224, 38%, 8%)", heroMid: "hsl(200, 44%, 12%)", heroTo: "hsl(172, 46%, 11%)",
    }),
  },
  {
    id: "pop_press",
    name: "Pop Press",
    description: "Bold print poster framing, crisp ink offset shadows and tactile press bounce",
    icon: "🎨",
    kind: "experience",
    atmosphere: "none",
    decorations: [],
    defaultLoader: "bees",
    uiStyle: "pop_press",
    mood: "Playful Print",
    layoutSummary: "Mosaic tiles, offset shadows and crisp ink borders",
    motionLevel: "Lively",
    defaultHomePreset: "mosaic",
    defaultHeaderScene: "silk",
    light: palette({
      primary: "226 68% 36%", primaryFg: "0 0% 100%",
      gold: "38 88% 48%", goldFg: "28 45% 12%",
      bg: "44 42% 89%", fg: "228 44% 13%", card: "46 60% 99%",
      muted: "42 28% 82%", mutedFg: "228 22% 34%",
      accent: "38 68% 88%", accentFg: "226 68% 28%",
      border: "228 38% 26%", secondary: "44 45% 94%",
      heroFrom: "hsl(226, 68%, 26%)", heroMid: "hsl(232, 62%, 30%)", heroTo: "hsl(218, 66%, 24%)",
    }),
    dark: palette({
      primary: "222 82% 62%", primaryFg: "228 45% 9%",
      gold: "42 94% 58%", goldFg: "28 45% 10%",
      bg: "228 34% 9%", fg: "44 40% 95%", card: "228 28% 15%",
      muted: "228 22% 20%", mutedFg: "44 18% 70%",
      accent: "228 30% 22%", accentFg: "42 94% 72%",
      border: "42 62% 52%", secondary: "228 24% 18%",
      heroFrom: "hsl(228, 46%, 14%)", heroMid: "hsl(236, 44%, 18%)", heroTo: "hsl(220, 48%, 13%)",
    }),
  },
  {
    id: "aurora_play",
    name: "Aurora Play",
    description: "Drifting twilight ribbons, floating geometric accents and playful spring motion",
    icon: "🚀",
    kind: "experience",
    atmosphere: "celestial",
    decorations: [],
    defaultLoader: "aurora",
    uiStyle: "aurora_play",
    mood: "Fun & Animated",
    layoutSummary: "Orbit layout, animated ribbons and spring dock",
    motionLevel: "Animated",
    defaultHomePreset: "orbit",
    defaultHeaderScene: "galaxy",
    light: palette({
      primary: "258 58% 40%", primaryFg: "0 0% 100%",
      gold: "338 68% 48%", goldFg: "0 0% 100%",
      bg: "252 30% 89%", fg: "256 38% 14%", card: "252 45% 99%",
      muted: "252 22% 83%", mutedFg: "256 18% 36%",
      accent: "268 42% 91%", accentFg: "258 58% 34%",
      border: "256 26% 74%", secondary: "254 34% 94%",
      heroFrom: "hsl(258, 62%, 24%)", heroMid: "hsl(284, 52%, 26%)", heroTo: "hsl(214, 62%, 24%)",
    }),
    dark: palette({
      primary: "264 78% 68%", primaryFg: "256 42% 9%",
      gold: "338 82% 64%", goldFg: "256 42% 9%",
      bg: "256 38% 8%", fg: "252 30% 96%", card: "256 30% 14%",
      muted: "256 24% 19%", mutedFg: "254 18% 72%",
      accent: "268 32% 21%", accentFg: "338 82% 78%",
      border: "262 28% 28%", secondary: "256 26% 17%",
      heroFrom: "hsl(258, 56%, 12%)", heroMid: "hsl(286, 48%, 15%)", heroTo: "hsl(214, 54%, 13%)",
    }),
  },
];

export type LoaderMotion = "pair" | "trail" | "orbit" | "bloom" | "constellation" | "ripple" | "silkspin" | "aurora";

export const LOADER_PRESETS: { id: string; label: string; left: string; right: string; motion?: LoaderMotion }[] = [
  { id: "dogs", label: "Dogs", left: "🐕", right: "🐶" },
  { id: "cats", label: "Cats", left: "🐈", right: "🐱" },
  { id: "boats", label: "Boats", left: "⛵", right: "🛥️" },
  { id: "sea", label: "Sea", left: "🐟", right: "🐙" },
  { id: "space", label: "Space", left: "🚀", right: "🪐" },
  { id: "wildlife", label: "Wildlife", left: "🦊", right: "🦉" },
  { id: "birds", label: "Birds", left: "🐦", right: "🦜" },
  { id: "penguins", label: "Penguins", left: "🐧", right: "❄️" },
  { id: "orbit", label: "Orbit", left: "", right: "", motion: "orbit" },
  { id: "bloom", label: "Bloom", left: "", right: "", motion: "bloom" },
  { id: "constellation", label: "Constellation", left: "", right: "", motion: "constellation" },
  { id: "ripple", label: "Ripple", left: "", right: "", motion: "ripple" },
  { id: "silkspin", label: "Silk", left: "", right: "", motion: "silkspin" },
  { id: "aurora", label: "Aurora", left: "", right: "", motion: "aurora" },
  { id: "paws", label: "Paw prints", left: "🐾", right: "🐾", motion: "trail" },
  { id: "bees", label: "Bees", left: "🐝", right: "🌻" },
];

export const ROTATE_LOADER_PRESETS = ["orbit", "bloom", "constellation", "ripple", "silkspin", "aurora"];

export function getTheme(id: string | undefined): AppTheme {
  return APP_THEMES.find((t) => t.id === id) ?? APP_THEMES[0];
}

export function getLoaderPreset(id: string | undefined) {
  return LOADER_PRESETS.find((p) => p.id === id) ?? LOADER_PRESETS[0];
}

export function hslToHex(hsl: Hsl): string {
  const [hStr, sStr, lStr] = hsl.trim().split(/\s+/);
  const h = parseFloat(hStr) / 360;
  const s = parseFloat(sStr) / 100;
  const l = parseFloat(lStr) / 100;
  const hue2rgb = (p: number, q: number, t: number) => {
    if (t < 0) t += 1;
    if (t > 1) t -= 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  };
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const r = Math.round(hue2rgb(p, q, h + 1 / 3) * 255);
  const g = Math.round(hue2rgb(p, q, h) * 255);
  const b = Math.round(hue2rgb(p, q, h - 1 / 3) * 255);
  return `#${[r, g, b].map((n) => n.toString(16).padStart(2, "0")).join("")}`;
}

export function hexToHsl(hex: string): Hsl {
  const clean = hex.replace("#", "");
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  let h = 0;
  let s = 0;
  const l = (max + min) / 2;
  const d = max - min;
  if (d !== 0) {
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case r: h = ((g - b) / d + (g < b ? 6 : 0)) / 6; break;
      case g: h = ((b - r) / d + 2) / 6; break;
      default: h = ((r - g) / d + 4) / 6;
    }
  }
  return `${Math.round(h * 360)} ${Math.round(s * 100)}% ${Math.round(l * 100)}%`;
}

function luminance(hsl: Hsl): number {
  const hex = hslToHex(hsl).replace("#", "");
  const channel = (i: number) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * channel(0) + 0.7152 * channel(2) + 0.0722 * channel(4);
}

export function readableTextOn(hsl: Hsl): Hsl {
  return luminance(hsl) > 0.179 ? "222 40% 9%" : "40 40% 97%";
}

/** Darkens a custom primary just enough for the light primary text to stay readable on it. */
export function deepenForLightText(hsl: Hsl): Hsl {
  const [h, s, l] = hsl.split(" ");
  let lightness = parseInt(l);
  while (lightness > 0 && luminance(`${h} ${s} ${lightness}%`) > 0.179) lightness -= 1;
  return `${h} ${s} ${lightness}%`;
}

export function applyThemeVars(theme: AppTheme, customPrimary?: Hsl, customAccent?: Hsl) {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  const isDark = root.classList.contains("dark");
  const vars = { ...(isDark ? theme.dark : theme.light) };
  if (customPrimary) {
    customPrimary = isDark ? customPrimary : deepenForLightText(customPrimary);
    vars.primary = customPrimary;
    vars["primary-foreground"] = readableTextOn(customPrimary);
    vars.ring = customPrimary;
    vars["chart-1"] = customPrimary;
    const [ph, ps, pl] = customPrimary.split(" ");
    vars["gradient-primary"] = `linear-gradient(135deg, hsl(${ph} ${ps} ${Math.max(parseInt(pl) - 8, 12)}%), hsl(${customPrimary}))`;
    vars["shadow-glow"] = `0 0 24px hsl(${customPrimary} / 0.35)`;
  }
  if (customAccent) {
    vars.gold = customAccent;
    vars["gold-foreground"] = readableTextOn(customAccent);
    vars["chart-2"] = customAccent;
    vars["gradient-warm"] = `linear-gradient(135deg, hsl(${customAccent}), hsl(${customAccent}))`;
    vars["shadow-accent"] = `0 6px 20px -4px hsl(${customAccent} / 0.30)`;
  }
  if (customPrimary && customAccent) {
    vars["gradient-accent"] = `linear-gradient(135deg, hsl(${customPrimary}), hsl(${customAccent}))`;
  }
  root.setAttribute("data-theme", theme.id);
  root.setAttribute("data-ui-style", theme.uiStyle ?? "classic");
  (Object.entries(vars) as [keyof ThemeVars, string][]).forEach(([key, value]) => {
    root.style.setProperty(`--${key}`, value);
  });
  root.style.setProperty("--chrome-header", vars["chrome-header"]);
  root.style.setProperty("--chrome-nav", vars["chrome-nav"]);
}

export function clearThemeVars() {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  root.removeAttribute("data-theme");
  root.removeAttribute("data-ui-style");
  const keys: (keyof ThemeVars)[] = [
    "background", "foreground", "card", "card-foreground", "popover", "popover-foreground",
    "primary", "primary-foreground", "secondary", "secondary-foreground",
    "muted", "muted-foreground", "accent", "accent-foreground",
    "border", "input", "ring", "gold", "gold-foreground", "chart-1", "chart-2",
    "gradient-primary", "gradient-warm", "gradient-accent", "gradient-hero",
    "chrome-header", "chrome-nav",
    "shadow-glow", "shadow-accent",
  ];
  keys.forEach((key) => root.style.removeProperty(`--${key}`));
}
