import {
  CustomTheme,
  DEFAULT_THEME_COLORS,
  LEGACY_THEME_ID,
  MAX_CUSTOM_THEMES,
  STARTER_PALETTES,
  canAddTheme,
  duplicateTheme,
  normalizeCustomThemes,
  removeTheme,
  replaceTheme,
  themeFromStarter,
  uniqueThemeName,
} from "./themeLibrary";
import { checkReadability } from "./themeGenerator";

const theme = (id: string, name = id): CustomTheme => ({
  id,
  name,
  colors: { ...DEFAULT_THEME_COLORS },
  recipe: null,
});

describe("normalizeCustomThemes", () => {
  it("moves an earlier single-color user into one theme", () => {
    const legacy = { ...DEFAULT_THEME_COLORS, primaryColor: "#123456" };
    expect(normalizeCustomThemes(undefined, legacy)).toEqual([
      { id: LEGACY_THEME_ID, name: "내 테마", colors: legacy, recipe: null },
    ]);
  });

  it("always gives at least one theme", () => {
    expect(normalizeCustomThemes("broken")).toHaveLength(1);
  });

  it("drops broken and duplicate entries", () => {
    const result = normalizeCustomThemes([
      theme("a"),
      theme("a"),
      { id: "b", name: "b", colors: { primaryColor: "red" } },
      { ...theme("c"), recipe: { base: "dark", tint: "soft" } },
    ]);
    expect(result.map((t) => t.id)).toEqual(["a", "c"]);
    expect(result[1].recipe).toEqual({ base: "dark", tint: "soft" });
  });

  it("caps the list", () => {
    const many = Array.from({ length: MAX_CUSTOM_THEMES + 3 }, (_, i) =>
      theme(`t${i}`)
    );
    expect(normalizeCustomThemes(many)).toHaveLength(MAX_CUSTOM_THEMES);
  });
});

describe("theme list editing", () => {
  it("numbers a repeated name", () => {
    expect(uniqueThemeName("숲", [theme("a", "숲"), theme("b", "숲 2")])).toBe(
      "숲 3"
    );
  });

  it("creates a readable theme from every starter", () => {
    for (const starter of STARTER_PALETTES) {
      const created = themeFromStarter(starter, []);
      expect(created.recipe).toEqual(starter.recipe);
      const textChecks = checkReadability(created.colors).filter(
        (c) => c.id !== "primary-button"
      );
      expect(textChecks.every((c) => c.ok)).toBe(true);
    }
  });

  it("duplicates with a new id and name", () => {
    const list = [theme("a", "바다")];
    const copy = duplicateTheme(list[0], list);
    expect(copy.id).not.toBe("a");
    expect(copy.name).toBe("바다 사본");
    expect(copy.colors).toEqual(list[0].colors);
  });

  it("patches only the matching theme", () => {
    const next = replaceTheme([theme("a"), theme("b")], "b", {
      name: "새 이름",
    });
    expect(next.map((t) => t.name)).toEqual(["a", "새 이름"]);
  });

  it("keeps the last theme", () => {
    const list = [theme("a")];
    expect(removeTheme(list, "a", "a")).toEqual({
      themes: list,
      activeId: "a",
    });
  });

  it("moves to the neighbour when the active theme is removed", () => {
    const list = [theme("a"), theme("b"), theme("c")];
    expect(removeTheme(list, "c", "c").activeId).toBe("b");
    expect(removeTheme(list, "a", "a").activeId).toBe("b");
    expect(removeTheme(list, "b", "a").activeId).toBe("a");
  });

  it("knows when the list is full", () => {
    const full = Array.from({ length: MAX_CUSTOM_THEMES }, (_, i) =>
      theme(`t${i}`)
    );
    expect(canAddTheme(full)).toBe(false);
    expect(canAddTheme(full.slice(1))).toBe(true);
  });
});
