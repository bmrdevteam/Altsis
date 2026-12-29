/**
 * 사용자 정의 테마 목록(여러 개) 검증·정리 유틸
 * @namespace Utils.ThemeLibrary
 *
 * @description
 * 한 사용자가 사용자 정의 테마를 여러 개 만들어 두고 골라 쓸 수 있게 한다.
 * 프론트에서 보낸 목록을 그대로 믿지 않고, 여기서 모양·개수·색 값을 모두 확인한다.
 */

export const MAX_CUSTOM_THEMES = 12;
export const MAX_THEME_NAME_LENGTH = 30;

export const THEME_COLOR_KEYS = [
  "primaryColor",
  "backgroundColor",
  "componentColor",
  "textColor",
  "accentColor",
  "successColor",
  "errorColor",
];

/** 처음 테마. 화면(themeContext)의 처음 값과 같게 둔다(#2496: 화면은 고대비, 서버는 라이트라 「테마」를 열기만 해도 바뀌었다). */
export const DEFAULT_SELECTED_THEME = "high-contrast";

export const DEFAULT_THEME_COLORS = Object.freeze({
  primaryColor: "#313775",
  backgroundColor: "#ffffff",
  componentColor: "#f5f5f5",
  textColor: "#000000",
  accentColor: "#007aff",
  successColor: "#52c41a",
  errorColor: "#ff4d4f",
});

/** 예전(테마 하나) 사용자의 색을 목록으로 옮길 때 쓰는 id */
export const LEGACY_THEME_ID = "my-theme";
export const LEGACY_THEME_NAME = "내 테마";

const HEX_COLOR_REGEX = /^#[0-9a-fA-F]{6}$/;
const THEME_ID_REGEX = /^[A-Za-z0-9_-]{1,40}$/;
const RECIPE_BASES = ["light", "dark"];
const RECIPE_TINTS = ["soft", "normal", "strong"];

export const isHexColor = (value) =>
  typeof value === "string" && HEX_COLOR_REGEX.test(value);

/**
 * 색 7개를 확인한다. 하나라도 빠지거나 잘못되면 오류 키를 돌려준다.
 * @param {unknown} colors
 * @returns {{ ok: true, colors: Object } | { ok: false, error: string }}
 */
export const validateThemeColors = (colors) => {
  if (!colors || typeof colors !== "object") {
    return { ok: false, error: "INVALID_THEME_COLORS" };
  }
  const clean = {};
  for (const key of THEME_COLOR_KEYS) {
    if (!isHexColor(colors[key])) {
      return { ok: false, error: `INVALID_COLOR:${key}` };
    }
    clean[key] = colors[key].toLowerCase();
  }
  return { ok: true, colors: clean };
};

/**
 * 간단 설정 값(바탕 밝기·색감 세기). 세부 조정으로 바꾼 테마는 null.
 * 잘못된 값은 오류 대신 null로 떨어뜨린다 — 색 자체는 이미 확인했으므로 테마는 살린다.
 */
const sanitizeRecipe = (recipe) => {
  if (!recipe || typeof recipe !== "object") return null;
  if (!RECIPE_BASES.includes(recipe.base)) return null;
  if (!RECIPE_TINTS.includes(recipe.tint)) return null;
  return { base: recipe.base, tint: recipe.tint };
};

/**
 * 프론트에서 받은 사용자 정의 테마 목록을 확인하고 정리한다.
 * @param {unknown} input
 * @returns {{ ok: true, themes: Array } | { ok: false, error: string }}
 */
export const sanitizeCustomThemes = (input) => {
  if (!Array.isArray(input)) return { ok: false, error: "INVALID_THEME_LIST" };
  if (input.length === 0) return { ok: false, error: "THEME_LIST_EMPTY" };
  if (input.length > MAX_CUSTOM_THEMES) {
    return { ok: false, error: "TOO_MANY_THEMES" };
  }

  const seen = new Set();
  const themes = [];
  for (const raw of input) {
    if (!raw || typeof raw !== "object") {
      return { ok: false, error: "INVALID_THEME" };
    }
    if (typeof raw.id !== "string" || !THEME_ID_REGEX.test(raw.id)) {
      return { ok: false, error: "INVALID_THEME_ID" };
    }
    if (seen.has(raw.id)) return { ok: false, error: "DUPLICATE_THEME_ID" };
    seen.add(raw.id);

    const name = typeof raw.name === "string" ? raw.name.trim() : "";
    if (!name || name.length > MAX_THEME_NAME_LENGTH) {
      return { ok: false, error: "INVALID_THEME_NAME" };
    }

    const colorResult = validateThemeColors(raw.colors);
    if (!colorResult.ok) return colorResult;

    themes.push({
      id: raw.id,
      name,
      colors: colorResult.colors,
      recipe: sanitizeRecipe(raw.recipe),
    });
  }
  return { ok: true, themes };
};

const plainColors = (colors) => {
  const source = colors?.toObject ? colors.toObject() : colors || {};
  const out = {};
  for (const key of THEME_COLOR_KEYS) {
    out[key] = isHexColor(source[key])
      ? source[key]
      : DEFAULT_THEME_COLORS[key];
  }
  return out;
};

/**
 * 저장된 설정에서 테마 목록과 지금 쓰는 테마 id를 꺼낸다.
 * 목록이 없는 예전 사용자는 기존 colors를 「내 테마」 하나로 보여 준다.
 *
 * @param {{ customThemes?: Array, activeCustomThemeId?: string, colors?: Object }} setting
 * @returns {{ customThemes: Array, activeCustomThemeId: string }}
 */
export const resolveCustomThemes = (setting) => {
  const stored = Array.isArray(setting?.customThemes)
    ? setting.customThemes
    : [];

  const customThemes =
    stored.length > 0
      ? stored.map((t) => ({
          id: t.id,
          name: t.name,
          colors: plainColors(t.colors),
          recipe: sanitizeRecipe(
            t.recipe?.toObject ? t.recipe.toObject() : t.recipe
          ),
        }))
      : [
          {
            id: LEGACY_THEME_ID,
            name: LEGACY_THEME_NAME,
            colors: plainColors(setting?.colors),
            recipe: null,
          },
        ];

  const activeExists = customThemes.some(
    (t) => t.id === setting?.activeCustomThemeId
  );
  return {
    customThemes,
    activeCustomThemeId: activeExists
      ? setting.activeCustomThemeId
      : customThemes[0].id,
  };
};

/**
 * 테마 설정 수정 요청 중 사용자 정의 테마 부분을 반영한다.
 * - customThemes: 목록 전체를 바꾼다
 * - activeCustomThemeId: 쓸 테마를 고른다 (목록에 있어야 함)
 * - colors: (예전 화면 호환) 지금 쓰는 테마의 색 일부를 바꾼다
 *
 * @param {{ customThemes: Array, activeCustomThemeId: string }} current - resolveCustomThemes 결과
 * @param {Object} body - 요청 본문
 * @returns {{ ok: true, customThemes: Array, activeCustomThemeId: string } | { ok: false, error: string }}
 */
export const applyCustomThemeUpdate = (current, body = {}) => {
  let { customThemes, activeCustomThemeId } = current;

  if (body.customThemes !== undefined) {
    const result = sanitizeCustomThemes(body.customThemes);
    if (!result.ok) return result;
    customThemes = result.themes;
  }

  if (body.activeCustomThemeId !== undefined) {
    if (!customThemes.some((t) => t.id === body.activeCustomThemeId)) {
      return { ok: false, error: "ACTIVE_THEME_NOT_FOUND" };
    }
    activeCustomThemeId = body.activeCustomThemeId;
  } else if (!customThemes.some((t) => t.id === activeCustomThemeId)) {
    // 쓰던 테마가 목록에서 지워졌으면 첫 테마로
    activeCustomThemeId = customThemes[0].id;
  }

  if (body.colors) {
    const active = customThemes.find((t) => t.id === activeCustomThemeId);
    const nextColors = { ...active.colors };
    for (const key of THEME_COLOR_KEYS) {
      if (key in body.colors) {
        if (!isHexColor(body.colors[key])) {
          return { ok: false, error: `INVALID_COLOR:${key}` };
        }
        nextColors[key] = body.colors[key].toLowerCase();
      }
    }
    customThemes = customThemes.map((t) =>
      t.id === activeCustomThemeId
        ? { ...t, colors: nextColors, recipe: null }
        : t
    );
  }

  return { ok: true, customThemes, activeCustomThemeId };
};
