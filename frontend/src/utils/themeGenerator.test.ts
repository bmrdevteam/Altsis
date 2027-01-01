import { contrastRatio, toHex } from "./colorMath";
import {
  CustomThemeColors,
  checkReadability,
  generateCSSVariables,
  generateThemeColors,
  guessRecipe,
  makeReadable,
} from "./themeGenerator";

describe("contrastRatio", () => {
  it("matches the WCAG extremes", () => {
    expect(contrastRatio("#000000", "#ffffff")).toBeCloseTo(21, 0);
    expect(contrastRatio("#777777", "#777777")).toBeCloseTo(1, 5);
  });
});

describe("generateThemeColors", () => {
  const primaries = [
    "#313775",
    "#f9a825",
    "#00e5ff",
    "#c2255c",
    "#111111",
    "#eeeeee",
  ];

  it.each(primaries)(
    "keeps text readable for %s on every recipe",
    (primary) => {
      for (const base of ["light", "dark"] as const) {
        for (const tint of ["soft", "normal", "strong"] as const) {
          const colors = generateThemeColors(primary, { base, tint });
          const failing = checkReadability(colors).filter(
            (c) => !c.ok && c.id !== "primary-button"
          );
          expect(failing).toEqual([]);
        }
      }
    }
  );

  it("keeps the chosen primary color", () => {
    const colors = generateThemeColors("#f9a825", {
      base: "light",
      tint: "soft",
    });
    expect(colors.primaryColor).toBe("#f9a825");
  });

  it("makes a dark background for the dark base", () => {
    const colors = generateThemeColors("#313775", {
      base: "dark",
      tint: "normal",
    });
    expect(guessRecipe(colors).base).toBe("dark");
  });

  it("tints the background more when stronger", () => {
    const soft = generateThemeColors("#2e7d32", {
      base: "light",
      tint: "soft",
    });
    const strong = generateThemeColors("#2e7d32", {
      base: "light",
      tint: "strong",
    });
    expect(contrastRatio(strong.backgroundColor, "#ffffff")).toBeGreaterThan(
      contrastRatio(soft.backgroundColor, "#ffffff")
    );
  });
});

describe("makeReadable", () => {
  const unreadable: CustomThemeColors = {
    primaryColor: "#ffeb3b",
    backgroundColor: "#ffffff",
    componentColor: "#f5f5f5",
    textColor: "#dddddd",
    accentColor: "#bbdefb",
    successColor: "#52c41a",
    errorColor: "#ff4d4f",
  };

  it("fixes every failing check without touching the background", () => {
    const fixed = makeReadable(unreadable);
    expect(checkReadability(fixed).every((c) => c.ok)).toBe(true);
    expect(fixed.backgroundColor).toBe(unreadable.backgroundColor);
    expect(fixed.componentColor).toBe(unreadable.componentColor);
  });

  it("leaves readable colors alone", () => {
    const fine = generateThemeColors("#313775", {
      base: "light",
      tint: "normal",
    });
    expect(makeReadable(fine)).toEqual(fine);
  });
});

describe("연한 바탕 위의 상태 글자", () => {
  it.each(["#313775", "#f9a825", "#00e5ff", "#eeeeee"])("대표 색 %s의 테마에서도 읽힌다", (primary) => {
    for (const base of ["light", "dark"] as const) {
      const colors = generateThemeColors(primary, { base, tint: "normal" });
      const vars = generateCSSVariables(colors);
      for (const kind of ["success", "info", "warning", "error"]) {
        const ink = vars[`--status-${kind}-text`];
        expect(contrastRatio(ink, colors.componentColor)).toBeGreaterThanOrEqual(4.5);
        if (base !== "light") continue;
        const [r, g, b] = vars[`--status-${kind}-bg`].match(/\d+/g)!.map(Number);
        expect(contrastRatio(ink, toHex([r, g, b]))).toBeGreaterThanOrEqual(4.45);
      }
    }
  });
});
