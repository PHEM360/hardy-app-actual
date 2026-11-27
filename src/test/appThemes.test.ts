import { describe, expect, it } from "vitest";
import { APP_THEMES, applyThemeVars, clearThemeVars, getTheme, LOADER_PRESETS } from "@/lib/appThemes";
import { CHROME_SCENES, resolveChromeScene } from "@/lib/chromeScenes";
import { HOME_TILE_PRESETS } from "@/lib/homeLayout";

const EXPERIENCE_IDS = ["nordic", "atelier", "obsidian", "pop_press", "aurora_play"] as const;

describe("app themes catalog", () => {
  it("preserves all 8 existing themes and adds 5 full-experience themes", () => {
    expect(APP_THEMES).toHaveLength(13);
    const ids = APP_THEMES.map((t) => t.id);
    expect(new Set(ids).size).toBe(13);
    expect(ids).toEqual(
      expect.arrayContaining([
        "default", "sailing", "farming", "god", "forest", "rose", "slate", "coral",
        ...EXPERIENCE_IDS,
      ]),
    );
  });

  it("gives each of the 5 experience themes a distinct UI style, layout preset, header scene and loader", () => {
    const experiences = APP_THEMES.filter((t) => t.kind === "experience");
    expect(experiences).toHaveLength(5);

    const validPresets = new Set(HOME_TILE_PRESETS.map((p) => p.id));
    const validScenes = new Set(CHROME_SCENES.map((s) => s.id));
    const validLoaders = new Set(LOADER_PRESETS.map((l) => l.id));

    const uiStyles = new Set<string>();
    const homePresets = new Set<string>();

    for (const theme of experiences) {
      expect(theme.uiStyle).toBeTruthy();
      expect(theme.uiStyle).not.toBe("classic");
      uiStyles.add(theme.uiStyle!);

      expect(theme.defaultHomePreset).toBeTruthy();
      expect(validPresets.has(theme.defaultHomePreset!)).toBe(true);
      homePresets.add(theme.defaultHomePreset!);

      expect(theme.defaultHeaderScene).toBeTruthy();
      expect(validScenes.has(theme.defaultHeaderScene!)).toBe(true);

      expect(validLoaders.has(theme.defaultLoader)).toBe(true);
      expect(theme.light.primary).toBeTruthy();
      expect(theme.dark.primary).toBeTruthy();
      expect(theme.light.background).not.toBe(theme.light.card);
      expect(theme.dark.background).not.toBe(theme.dark.card);
    }

    expect(uiStyles.size).toBe(5);
    expect(homePresets.size).toBe(5);
  });

  it("resolves auto header scene to each experience theme default while preserving explicit overrides", () => {
    const obsidian = getTheme("obsidian");
    expect(
      resolveChromeScene("auto", {
        atmosphere: obsidian.atmosphere,
        defaultScene: obsidian.defaultHeaderScene,
      }),
    ).toBe("aurora");

    expect(
      resolveChromeScene("ocean", {
        atmosphere: obsidian.atmosphere,
        defaultScene: obsidian.defaultHeaderScene,
      }),
    ).toBe("ocean");
  });

  it("applies and clears data-theme and data-ui-style on documentElement", () => {
    const popPress = getTheme("pop_press");
    applyThemeVars(popPress);
    expect(document.documentElement.getAttribute("data-theme")).toBe("pop_press");
    expect(document.documentElement.getAttribute("data-ui-style")).toBe("pop_press");
    expect(document.documentElement.style.getPropertyValue("--primary")).toBe(popPress.light.primary);

    const classic = getTheme("default");
    applyThemeVars(classic);
    expect(document.documentElement.getAttribute("data-theme")).toBe("default");
    expect(document.documentElement.getAttribute("data-ui-style")).toBe("classic");

    clearThemeVars();
    expect(document.documentElement.getAttribute("data-theme")).toBeNull();
    expect(document.documentElement.getAttribute("data-ui-style")).toBeNull();
  });
});
