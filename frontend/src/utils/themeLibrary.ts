/**
 * 사용자 정의 테마 목록(여러 개)을 다루는 순수 함수 모음.
 * 서버(backend/src/utils/themeLibrary.js)와 같은 규칙을 쓴다.
 */
import i18n from "i18n";
import {
  CustomThemeColors,
  ThemeRecipe,
  generateThemeColors,
} from "./themeGenerator";

export interface CustomTheme {
  id: string;
  name: string;
  colors: CustomThemeColors;
  /** 간단 설정 값. 세부 조정으로 색을 직접 바꾸면 null */
  recipe: ThemeRecipe | null;
}

export const MAX_CUSTOM_THEMES = 12;
export const MAX_THEME_NAME_LENGTH = 30;

export const DEFAULT_THEME_COLORS: CustomThemeColors = {
  primaryColor: "#313775",
  backgroundColor: "#ffffff",
  componentColor: "#f5f5f5",
  textColor: "#000000",
  accentColor: "#007aff",
  successColor: "#52c41a",
  errorColor: "#ff4d4f",
};

/** 예전(테마 하나) 사용자의 색을 옮길 때 쓰는 id — 서버와 같음 */
export const LEGACY_THEME_ID = "my-theme";
export const LEGACY_THEME_NAME = "내 테마";

const COLOR_KEYS = Object.keys(
  DEFAULT_THEME_COLORS
) as (keyof CustomThemeColors)[];
const HEX = /^#[0-9a-fA-F]{6}$/;
const ID = /^[A-Za-z0-9_-]{1,40}$/;

/** 추천 팔레트의 id. 이름은 그릴 때·만들 때 화면 언어의 사전에서 찾는다. */
export type StarterPaletteId = "navy" | "forest" | "sea" | "sunset" | "lavender" | "blossom" | "night" | "ink";

/** 「새 테마」에서 고르는 출발점 */
export interface StarterPalette {
  id: StarterPaletteId;
  primary: string;
  recipe: ThemeRecipe;
}

export const STARTER_PALETTES: StarterPalette[] = [
  { id: "navy", primary: "#313775", recipe: { base: "light", tint: "normal" } },
  { id: "forest", primary: "#2e7d32", recipe: { base: "light", tint: "normal" } },
  { id: "sea", primary: "#0277bd", recipe: { base: "light", tint: "normal" } },
  { id: "sunset", primary: "#d9480f", recipe: { base: "light", tint: "soft" } },
  { id: "lavender", primary: "#7048e8", recipe: { base: "light", tint: "strong" } },
  { id: "blossom", primary: "#c2255c", recipe: { base: "light", tint: "soft" } },
  { id: "night", primary: "#5c7cfa", recipe: { base: "dark", tint: "normal" } },
  { id: "ink", primary: "#495057", recipe: { base: "dark", tint: "soft" } },
];

/** 추천 팔레트의 이름(지금 화면 언어). 새 테마를 만들면 이 이름이 그대로 저장된다. */
export const starterPaletteName = (starter: Pick<StarterPalette, "id">): string =>
  i18n.t(`common:themeName.${starter.id}` as const);

/** 간단 설정에서 바로 누르는 대표 색 */
export const QUICK_PRIMARY_COLORS = [
  "#313775",
  "#1c7ed6",
  "#0c8599",
  "#2b8a3e",
  "#5c940d",
  "#e67700",
  "#d9480f",
  "#c92a2a",
  "#c2255c",
  "#9c36b5",
  "#6741d9",
  "#495057",
];

const isColors = (value: unknown): value is CustomThemeColors =>
  !!value &&
  typeof value === "object" &&
  COLOR_KEYS.every((k) => HEX.test((value as any)[k]));

const isRecipe = (value: unknown): value is ThemeRecipe =>
  !!value &&
  typeof value === "object" &&
  ["light", "dark"].includes((value as any).base) &&
  ["soft", "normal", "strong"].includes((value as any).tint);

/**
 * 저장된(또는 서버에서 받은) 값을 믿을 수 있는 목록으로 정리한다.
 * 쓸 수 있는 테마가 하나도 없으면 legacyColors(없으면 기본색)로 「내 테마」를 만든다.
 */
export function normalizeCustomThemes(
  raw: unknown,
  legacyColors?: unknown
): CustomTheme[] {
  const seen = new Set<string>();
  const themes: CustomTheme[] = [];
  if (Array.isArray(raw)) {
    for (const t of raw) {
      if (themes.length >= MAX_CUSTOM_THEMES) break;
      if (!t || typeof t !== "object") continue;
      const { id, name, colors, recipe } = t as Record<string, unknown>;
      if (typeof id !== "string" || !ID.test(id) || seen.has(id)) continue;
      if (!isColors(colors)) continue;
      const cleanName =
        typeof name === "string" && name.trim()
          ? name.trim().slice(0, MAX_THEME_NAME_LENGTH)
          : LEGACY_THEME_NAME;
      seen.add(id);
      themes.push({
        id,
        name: cleanName,
        colors: pickColors(colors),
        recipe: isRecipe(recipe)
          ? { base: recipe.base, tint: recipe.tint }
          : null,
      });
    }
  }
  if (themes.length > 0) return themes;
  return [
    {
      id: LEGACY_THEME_ID,
      name: LEGACY_THEME_NAME,
      colors: isColors(legacyColors)
        ? pickColors(legacyColors)
        : { ...DEFAULT_THEME_COLORS },
      recipe: null,
    },
  ];
}

function pickColors(colors: CustomThemeColors): CustomThemeColors {
  const out = {} as CustomThemeColors;
  for (const k of COLOR_KEYS) out[k] = colors[k].toLowerCase();
  return out;
}

/** 목록에 없는 새 id */
export function createThemeId(existing: CustomTheme[]): string {
  const taken = new Set(existing.map((t) => t.id));
  for (;;) {
    const id = `t-${Date.now().toString(36)}-${Math.random()
      .toString(36)
      .slice(2, 6)}`;
    if (!taken.has(id)) return id;
  }
}

/** 겹치지 않는 이름 (「숲」이 있으면 「숲 2」) */
export function uniqueThemeName(base: string, existing: CustomTheme[]): string {
  const trimmed = base.trim().slice(0, MAX_THEME_NAME_LENGTH - 3) || i18n.t("common:themeName.new");
  const names = new Set(existing.map((t) => t.name));
  if (!names.has(trimmed)) return trimmed;
  let n = 2;
  while (names.has(`${trimmed} ${n}`)) n += 1;
  return `${trimmed} ${n}`;
}

export const canAddTheme = (themes: CustomTheme[]) =>
  themes.length < MAX_CUSTOM_THEMES;

/** 추천 팔레트에서 새 테마를 만든다 */
export function themeFromStarter(
  starter: StarterPalette,
  existing: CustomTheme[]
): CustomTheme {
  return {
    id: createThemeId(existing),
    name: uniqueThemeName(starterPaletteName(starter), existing),
    colors: generateThemeColors(starter.primary, starter.recipe),
    recipe: { ...starter.recipe },
  };
}

/** 테마를 복제한다 (이름 뒤에 「사본」) */
export function duplicateTheme(
  source: CustomTheme,
  existing: CustomTheme[]
): CustomTheme {
  return {
    id: createThemeId(existing),
    name: uniqueThemeName(i18n.t("common:themeName.copy", { name: source.name }), existing),
    colors: { ...source.colors },
    recipe: source.recipe ? { ...source.recipe } : null,
  };
}

/** 한 테마만 바꾼다 */
export function replaceTheme(
  themes: CustomTheme[],
  id: string,
  patch: Partial<Omit<CustomTheme, "id">>
): CustomTheme[] {
  return themes.map((t) => (t.id === id ? { ...t, ...patch } : t));
}

/**
 * 테마를 지운다. 마지막 하나는 지우지 않는다.
 * 지운 테마를 쓰고 있었으면 바로 옆 테마를 쓴다.
 */
export function removeTheme(
  themes: CustomTheme[],
  id: string,
  activeId: string
): { themes: CustomTheme[]; activeId: string } {
  if (themes.length <= 1) return { themes, activeId };
  const index = themes.findIndex((t) => t.id === id);
  if (index < 0) return { themes, activeId };
  const next = themes.filter((t) => t.id !== id);
  const nextActive =
    activeId === id ? next[Math.min(index, next.length - 1)].id : activeId;
  return { themes: next, activeId: nextActive };
}
