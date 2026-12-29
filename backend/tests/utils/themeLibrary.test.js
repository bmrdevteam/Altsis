import { readFileSync } from "fs";
import { resolve } from "path";
import {
  DEFAULT_SELECTED_THEME,
  DEFAULT_THEME_COLORS,
  LEGACY_THEME_ID,
  MAX_CUSTOM_THEMES,
  applyCustomThemeUpdate,
  resolveCustomThemes,
  sanitizeCustomThemes,
} from "../../src/utils/themeLibrary.js";

const colors = { ...DEFAULT_THEME_COLORS };
const theme = (id, extra = {}) => ({
  id,
  name: `테마 ${id}`,
  colors,
  ...extra,
});

describe("sanitizeCustomThemes", () => {
  it("keeps valid themes and lowercases colors", () => {
    const result = sanitizeCustomThemes([
      theme("a", {
        name: "  숲  ",
        colors: { ...colors, primaryColor: "#ABCDEF" },
        recipe: { base: "dark", tint: "soft" },
      }),
    ]);
    expect(result.ok).toBe(true);
    expect(result.themes[0]).toEqual({
      id: "a",
      name: "숲",
      colors: { ...colors, primaryColor: "#abcdef" },
      recipe: { base: "dark", tint: "soft" },
    });
  });

  it("drops an unknown recipe but keeps the theme", () => {
    const result = sanitizeCustomThemes([
      theme("a", { recipe: { base: "neon", tint: "soft" } }),
    ]);
    expect(result.themes[0].recipe).toBeNull();
  });

  it.each([
    ["not a list", null, "INVALID_THEME_LIST"],
    ["an empty list", [], "THEME_LIST_EMPTY"],
    [
      "too many themes",
      Array.from({ length: MAX_CUSTOM_THEMES + 1 }, (_, i) => theme(`t${i}`)),
      "TOO_MANY_THEMES",
    ],
    ["duplicate ids", [theme("a"), theme("a")], "DUPLICATE_THEME_ID"],
    ["a bad id", [theme("bad id!")], "INVALID_THEME_ID"],
    ["a blank name", [theme("a", { name: "   " })], "INVALID_THEME_NAME"],
    [
      "a name over 30 chars",
      [theme("a", { name: "가".repeat(31) })],
      "INVALID_THEME_NAME",
    ],
    [
      "a non-hex color",
      [theme("a", { colors: { ...colors, textColor: "red" } })],
      "INVALID_COLOR:textColor",
    ],
    [
      "missing colors",
      [theme("a", { colors: undefined })],
      "INVALID_THEME_COLORS",
    ],
  ])("rejects %s", (_label, input, error) => {
    expect(sanitizeCustomThemes(input)).toEqual({ ok: false, error });
  });
});

describe("resolveCustomThemes", () => {
  it("turns an earlier single-color user into one theme", () => {
    const legacy = { ...colors, primaryColor: "#123456" };
    expect(resolveCustomThemes({ colors: legacy, customThemes: [] })).toEqual({
      customThemes: [
        { id: LEGACY_THEME_ID, name: "내 테마", colors: legacy, recipe: null },
      ],
      activeCustomThemeId: LEGACY_THEME_ID,
    });
  });

  it("falls back to the first theme when the active id is gone", () => {
    const result = resolveCustomThemes({
      customThemes: [theme("a"), theme("b")],
      activeCustomThemeId: "zzz",
    });
    expect(result.activeCustomThemeId).toBe("a");
  });

  it("fills a broken stored color with the default", () => {
    const result = resolveCustomThemes({
      customThemes: [theme("a", { colors: { ...colors, errorColor: "nope" } })],
    });
    expect(result.customThemes[0].colors.errorColor).toBe(
      DEFAULT_THEME_COLORS.errorColor
    );
  });
});

describe("applyCustomThemeUpdate", () => {
  const current = {
    customThemes: [
      theme("a"),
      theme("b", { recipe: { base: "light", tint: "normal" } }),
    ],
    activeCustomThemeId: "a",
  };

  it("changes nothing for an unrelated request", () => {
    expect(applyCustomThemeUpdate(current, { selectedTheme: "dark" })).toEqual({
      ok: true,
      ...current,
    });
  });

  it("selects another theme", () => {
    const result = applyCustomThemeUpdate(current, {
      activeCustomThemeId: "b",
    });
    expect(result.activeCustomThemeId).toBe("b");
  });

  it("refuses an active id that is not in the list", () => {
    expect(
      applyCustomThemeUpdate(current, { activeCustomThemeId: "x" })
    ).toEqual({ ok: false, error: "ACTIVE_THEME_NOT_FOUND" });
  });

  it("moves to the first theme when the active one is deleted", () => {
    const result = applyCustomThemeUpdate(current, {
      customThemes: [theme("b")],
    });
    expect(result.activeCustomThemeId).toBe("b");
    expect(result.customThemes).toHaveLength(1);
  });

  it("applies legacy colors to the active theme and clears its recipe", () => {
    const result = applyCustomThemeUpdate(
      { ...current, activeCustomThemeId: "b" },
      { colors: { primaryColor: "#00FF00" } }
    );
    const b = result.customThemes.find((t) => t.id === "b");
    expect(b.colors.primaryColor).toBe("#00ff00");
    expect(b.recipe).toBeNull();
    expect(result.customThemes[0].colors).toEqual(colors);
  });

  it("rejects a bad legacy color", () => {
    expect(
      applyCustomThemeUpdate(current, { colors: { accentColor: "#12" } })
    ).toEqual({ ok: false, error: "INVALID_COLOR:accentColor" });
  });
});

describe("#2496 처음 테마", () => {
  test("서버의 처음 테마가 화면(themeContext)의 처음 값과 같다", () => {
    const src = readFileSync(resolve(__dirname, "../../../frontend/src/contexts/themeContext.tsx"), "utf8");
    expect(src).toContain(`useState<ThemeMode>("${DEFAULT_SELECTED_THEME}")`);
  });
});
