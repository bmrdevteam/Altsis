import i18n from "i18n";
export interface CustomThemeColors {
  primaryColor: string;
  backgroundColor: string;
  componentColor: string;
  textColor: string;
  accentColor: string;
  successColor: string;
  errorColor: string;
}

// --- Color utility functions ---

function hexToRgb(hex: string): [number, number, number] {
  const h = hex.replace("#", "");
  return [
    parseInt(h.substring(0, 2), 16),
    parseInt(h.substring(2, 4), 16),
    parseInt(h.substring(4, 6), 16),
  ];
}

function rgb(r: number, g: number, b: number): string {
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  return `rgb(${clamp(r)}, ${clamp(g)}, ${clamp(b)})`;
}

function rgba(r: number, g: number, b: number, a: number): string {
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  return `rgba(${clamp(r)}, ${clamp(g)}, ${clamp(b)}, ${a})`;
}

function luminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex);
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255;
}

function isLightColor(hex: string): boolean {
  return luminance(hex) > 0.5;
}

/** Mix two colors by ratio (0 = color1, 1 = color2) */
function mix(
  hex1: string,
  hex2: string,
  ratio: number
): [number, number, number] {
  const [r1, g1, b1] = hexToRgb(hex1);
  const [r2, g2, b2] = hexToRgb(hex2);
  return [
    r1 + (r2 - r1) * ratio,
    g1 + (g2 - g1) * ratio,
    b1 + (b2 - b1) * ratio,
  ];
}

/** Lighten a color by amount (0-1) */
function lighten(hex: string, amount: number): [number, number, number] {
  return mix(hex, "#ffffff", amount);
}

/** Darken a color by amount (0-1) */
function darken(hex: string, amount: number): [number, number, number] {
  return mix(hex, "#000000", amount);
}

function hexToHsl(hex: string): [number, number, number] {
  const [r, g, b] = hexToRgb(hex).map((v) => v / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;
  if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) / 6;
  else if (max === g) h = ((b - r) / d + 2) / 6;
  else h = ((r - g) / d + 4) / 6;
  return [h * 360, s, l];
}

function hslToHex(h: number, s: number, l: number): string {
  h = ((h % 360) + 360) % 360;
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;
  let r = 0,
    g = 0,
    b = 0;
  if (h < 60) [r, g, b] = [c, x, 0];
  else if (h < 120) [r, g, b] = [x, c, 0];
  else if (h < 180) [r, g, b] = [0, c, x];
  else if (h < 240) [r, g, b] = [0, x, c];
  else if (h < 300) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];
  const toHex = (v: number) =>
    Math.round((v + m) * 255)
      .toString(16)
      .padStart(2, "0");
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

/** 바탕 밝기 */
export type ThemeBase = "light" | "dark";
/** 바탕·글자에 대표 색이 스며드는 정도 */
export type ThemeTint = "soft" | "normal" | "strong";

/** 간단 설정 값: 대표 색 하나 + 이 두 가지로 7가지 색을 만든다 */
export interface ThemeRecipe {
  base: ThemeBase;
  tint: ThemeTint;
}

const TINT_STRENGTH: Record<ThemeTint, number> = {
  soft: 0.25,
  normal: 0.6,
  strong: 1,
};

/**
 * 대표 색 하나와 간단 설정(바탕 밝기·색감 세기)으로 테마 색 7가지를 만든다.
 *
 * - 배경·컴포넌트: 대표 색의 색조를 tint 만큼 섞은 아주 밝은(또는 어두운) 색
 * - 글자: 거의 무채색이지만 대표 색 쪽으로 살짝 기운 색 (--accent-1…6)
 * - 하이라이트: 대표 색을 따라가되 바탕 위에서 읽히는 밝기로 맞춤
 * - 성공/오류: 초록·빨강을 대표 색 쪽으로 10% 기울임
 * 마지막에 makeReadable()로 글자·하이라이트 대비를 기준 이상으로 맞춘다.
 */
export function generateThemeColors(
  primaryHex: string,
  recipe: ThemeRecipe
): CustomThemeColors {
  const [h, s, l] = hexToHsl(primaryHex);
  const isDark = recipe.base === "dark";
  const tint = Math.min(s, 0.6) * TINT_STRENGTH[recipe.tint];

  const toward = (target: number, ratio: number) =>
    target + (((h - target + 540) % 360) - 180) * ratio;

  const accentColor = hslToHex(
    h,
    Math.max(s, 0.4),
    isDark
      ? Math.min(Math.max(l, 0.55), 0.7)
      : Math.min(Math.max(l, 0.35), 0.55)
  );

  const generated = makeReadable({
    primaryColor: primaryHex,
    backgroundColor: isDark
      ? hslToHex(h, tint * 0.5, 0.1)
      : hslToHex(h, tint * 0.55, 0.97 - tint * 0.07),
    componentColor: isDark
      ? hslToHex(h, tint * 0.45, 0.15)
      : hslToHex(h, tint * 0.5, 0.94 - tint * 0.08),
    textColor: isDark
      ? hslToHex(h, tint * 0.15, 0.88)
      : hslToHex(h, tint * 0.2, 0.15),
    accentColor,
    successColor: hslToHex(
      toward(145, 0.1),
      Math.max(Math.min(s, 0.65), 0.45),
      isDark ? 0.48 : 0.42
    ),
    errorColor: hslToHex(
      toward(5, 0.1),
      Math.max(Math.min(s, 0.75), 0.55),
      isDark ? 0.52 : 0.47
    ),
  });
  // 사용자가 고른 대표 색은 그대로 둔다 (버튼 대비가 모자라면 점검 칸에서 알려 줌)
  return { ...generated, primaryColor: primaryHex };
}

/** 지금 색에서 간단 설정 값을 짐작한다 (세부 조정한 테마를 간단 설정으로 돌아갈 때) */
export function guessRecipe(colors: CustomThemeColors): ThemeRecipe {
  return {
    base: isLightColor(colors.backgroundColor) ? "light" : "dark",
    tint: "normal",
  };
}

// --- 읽기 편한 정도 (WCAG 대비) ---

function channelLuminance(v: number): number {
  const c = v / 255;
  return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

function relativeLuminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex);
  return (
    0.2126 * channelLuminance(r) +
    0.7152 * channelLuminance(g) +
    0.0722 * channelLuminance(b)
  );
}

/** 두 색의 WCAG 명암비 (1 ~ 21) */
export function contrastRatio(hexA: string, hexB: string): number {
  const a = relativeLuminance(hexA);
  const b = relativeLuminance(hexB);
  const [hi, lo] = a > b ? [a, b] : [b, a];
  return (hi + 0.05) / (lo + 0.05);
}

export interface ReadabilityCheck {
  id:
    | "text-background"
    | "text-component"
    | "accent-background"
    | "primary-button";
  label: string;
  ratio: number;
  min: number;
  ok: boolean;
}

/** 본문 글자 4.5:1, 링크·버튼 같은 큰 요소 3:1 (WCAG AA) */
export const TEXT_MIN_CONTRAST = 4.5;
export const UI_MIN_CONTRAST = 3;

/** 테마가 읽기 편한지 네 군데를 확인한다 */
export function checkReadability(colors: CustomThemeColors): ReadabilityCheck[] {
  const items: Omit<ReadabilityCheck, "ok">[] = [
    {
      id: "text-background",
      label: i18n.t("common:readable.textOnBackground"),
      ratio: contrastRatio(colors.textColor, colors.backgroundColor),
      min: TEXT_MIN_CONTRAST,
    },
    {
      id: "text-component",
      label: i18n.t("common:readable.textOnCard"),
      ratio: contrastRatio(colors.textColor, colors.componentColor),
      min: TEXT_MIN_CONTRAST,
    },
    {
      id: "accent-background",
      label: i18n.t("common:readable.accent"),
      ratio: contrastRatio(colors.accentColor, colors.backgroundColor),
      min: UI_MIN_CONTRAST,
    },
    {
      id: "primary-button",
      label: i18n.t("common:readable.primaryButton"),
      ratio: contrastRatio(colors.primaryColor, "#ffffff"),
      min: UI_MIN_CONTRAST,
    },
  ];
  return items.map((item) => ({ ...item, ok: item.ratio >= item.min }));
}

/**
 * fg의 밝기만 바꿔(색조는 그대로) 모든 배경과 min 이상 대비가 나게 한다.
 * 배경이 밝으면 어둡게, 어두우면 밝게 움직인다. 끝까지 가도 안 되면 가장 나은 값.
 */
function ensureContrast(fgHex: string, bgHexes: string[], min: number): string {
  const passes = (hex: string) =>
    bgHexes.every((bg) => contrastRatio(hex, bg) >= min);
  if (passes(fgHex)) return fgHex;

  const [h, s, l] = hexToHsl(fgHex);
  const goDarker = isLightColor(bgHexes[0]);
  for (let step = 1; step <= 50; step++) {
    const nextL = goDarker ? l - step * 0.02 : l + step * 0.02;
    if (nextL < 0 || nextL > 1) break;
    const candidate = hslToHex(h, s, nextL);
    if (passes(candidate)) return candidate;
  }
  return goDarker ? hslToHex(h, s, 0) : hslToHex(h, s, 1);
}

/**
 * 대비가 모자란 색만 골라 밝기를 맞춘다. 배경색은 건드리지 않는다.
 * 이미 괜찮은 색은 그대로 둔다.
 */
export function makeReadable(colors: CustomThemeColors): CustomThemeColors {
  return {
    ...colors,
    textColor: ensureContrast(
      colors.textColor,
      [colors.backgroundColor, colors.componentColor],
      TEXT_MIN_CONTRAST
    ),
    accentColor: ensureContrast(
      colors.accentColor,
      [colors.backgroundColor],
      UI_MIN_CONTRAST
    ),
    primaryColor: ensureContrast(
      colors.primaryColor,
      ["#ffffff"],
      UI_MIN_CONTRAST
    ),
  };
}

// --- Main generator ---

export function generateCSSVariables(
  colors: CustomThemeColors
): Record<string, string> {
  const bgIsLight = isLightColor(colors.backgroundColor);
  const [pr, pg, pb] = hexToRgb(colors.primaryColor);
  const [br, bg_, bb] = hexToRgb(colors.backgroundColor);
  const [cr, cg, cb] = hexToRgb(colors.componentColor);
  const [tr, tg, tb] = hexToRgb(colors.textColor);
  const [ar, ag, ab] = hexToRgb(colors.accentColor);
  const [sr, ssg, sb] = hexToRgb(colors.successColor);
  const [er, eg, eb] = hexToRgb(colors.errorColor);

  const canvasHex = bgIsLight ? "#ffffff" : "#000000";

  // Generate accent gradient (text to background, 6 steps)
  const accent1 = rgb(tr, tg, tb);
  const [a2r, a2g, a2b] = mix(colors.textColor, colors.backgroundColor, 0.2);
  const accent2 = rgb(a2r, a2g, a2b);
  const [a3r, a3g, a3b] = mix(colors.textColor, colors.backgroundColor, 0.4);
  const accent3 = rgb(a3r, a3g, a3b);
  const [a4r, a4g, a4b] = mix(colors.textColor, colors.backgroundColor, 0.6);
  const accent4 = rgb(a4r, a4g, a4b);
  const [a5r, a5g, a5b] = mix(colors.textColor, colors.backgroundColor, 0.8);
  const accent5 = rgb(a5r, a5g, a5b);
  const [a6r, a6g, a6b] = hexToRgb(canvasHex);
  const accent6 = rgb(a6r, a6g, a6b);

  // Background hover (slightly darker/lighter than background)
  const hoverDir = bgIsLight ? darken : lighten;
  const [hr, hg, hb] = hoverDir(colors.backgroundColor, 0.04);

  // Component hover
  const [chr, chg, chb] = bgIsLight
    ? darken(colors.componentColor, 0.08)
    : lighten(colors.componentColor, 0.08);

  // Border color
  const [bdr, bdg, bdb] = mix(
    colors.componentColor,
    colors.textColor,
    bgIsLight ? 0.05 : 0.1
  );

  // Primary background (lighter version of primary)
  const [pbr, pbg, pbb] = bgIsLight
    ? lighten(colors.primaryColor, 0.8)
    : darken(colors.primaryColor, 0.6);

  // Warning colors (derived from midpoint of success/error + warm shift)
  const warningColor = "#faad14";
  const [wr, wg, wb] = hexToRgb(warningColor);

  // Status bg/border (transparent overlays)
  const statusAlpha = bgIsLight ? 1 : 0.12;
  const statusBorderAlpha = bgIsLight ? 1 : 0.3;

  const vars: Record<string, string> = {
    // Primary
    "--primary-color": rgb(pr, pg, pb),
    "--primary-text-color": rgb(pr, pg, pb),
    "--primary-background-color": rgb(pbr, pbg, pbb),

    // Background
    "--background-color": rgb(br, bg_, bb),
    "--background-hover-color": rgb(hr, hg, hb),
    "--canvas-color": canvasHex,

    // Component
    "--component-color": rgb(cr, cg, cb),
    "--component-hover-color": rgb(chr, chg, chb),
    "--component-box-shadow": bgIsLight
      ? "rgba(162, 162, 162, 0.15) 0px 8px 12px"
      : "none",

    // Accent gradient
    "--accent-1": accent1,
    "--accent-2": accent2,
    "--accent-3": accent3,
    "--accent-4": accent4,
    "--accent-5": accent5,
    "--accent-6": accent6,

    // Alert
    "--alert-c1": rgb(er, eg, eb),

    // Color palettes (derived from primary/accent)
    "--color-r1": rgb(er, eg, eb),
    "--color-r2": rgb(...lighten(colors.errorColor, 0.15)),
    "--color-r3": rgb(...mix(colors.errorColor, colors.backgroundColor, 0.3)),
    "--color-r4": rgb(...mix(colors.errorColor, colors.backgroundColor, 0.5)),
    "--color-r5": rgb(...mix(colors.errorColor, colors.backgroundColor, 0.7)),
    "--color-r6": rgb(...mix(colors.errorColor, colors.backgroundColor, 0.85)),

    "--color-g1": rgb(sr, ssg, sb),
    "--color-g2": rgb(...lighten(colors.successColor, 0.15)),
    "--color-g3": rgb(...mix(colors.successColor, colors.backgroundColor, 0.3)),
    "--color-g4": rgb(...mix(colors.successColor, colors.backgroundColor, 0.5)),
    "--color-g5": rgb(...mix(colors.successColor, colors.backgroundColor, 0.7)),
    "--color-g6": rgb(
      ...mix(colors.successColor, colors.backgroundColor, 0.85)
    ),

    "--color-b1": rgb(ar, ag, ab),
    "--color-b2": rgb(...lighten(colors.accentColor, 0.15)),
    "--color-b3": rgb(...mix(colors.accentColor, colors.backgroundColor, 0.3)),
    "--color-b4": rgb(...mix(colors.accentColor, colors.backgroundColor, 0.5)),
    "--color-b5": rgb(...mix(colors.accentColor, colors.backgroundColor, 0.7)),
    "--color-b6": rgb(...mix(colors.accentColor, colors.backgroundColor, 0.85)),

    // Border
    "--border-default": `1px solid ${rgb(bdr, bdg, bdb)}`,
    "--border-default-color": rgb(bdr, bdg, bdb),

    // Button
    "--btn-color-1": rgb(tr, tg, tb),
    "--btn-text-color-1": canvasHex,

    // Status colors
    "--status-success": rgb(sr, ssg, sb),
    "--status-success-bg": bgIsLight
      ? rgb(...lighten(colors.successColor, 0.9))
      : rgba(sr, ssg, sb, statusAlpha),
    "--status-success-border": bgIsLight
      ? rgb(...lighten(colors.successColor, 0.6))
      : rgba(sr, ssg, sb, statusBorderAlpha),

    "--status-info": rgb(ar, ag, ab),
    "--status-info-bg": bgIsLight
      ? rgb(...lighten(colors.accentColor, 0.9))
      : rgba(ar, ag, ab, statusAlpha),
    "--status-info-border": bgIsLight
      ? rgb(...lighten(colors.accentColor, 0.6))
      : rgba(ar, ag, ab, statusBorderAlpha),

    "--status-warning": warningColor,
    "--status-warning-bg": bgIsLight
      ? rgb(...lighten(warningColor, 0.9))
      : rgba(wr, wg, wb, statusAlpha),
    "--status-warning-border": bgIsLight
      ? rgb(...lighten(warningColor, 0.6))
      : rgba(wr, wg, wb, statusBorderAlpha),

    "--status-error": rgb(er, eg, eb),
    "--status-error-bg": bgIsLight
      ? rgb(...lighten(colors.errorColor, 0.9))
      : rgba(er, eg, eb, statusAlpha),
    "--status-error-border": bgIsLight
      ? rgb(...lighten(colors.errorColor, 0.6))
      : rgba(er, eg, eb, statusBorderAlpha),

    // UI element colors
    "--highlight-color": rgb(ar, ag, ab),
    "--highlight-text": "#ffffff",
    "--current-time-color": rgb(er, eg, eb),
    "--current-time-hover": rgba(ar, ag, ab, bgIsLight ? 0.04 : 0.08),
    "--checkbox-checked": rgb(ar, ag, ab),
    "--schedule-indicator": rgb(ar, ag, ab),
    "--scrollbar-thumb": rgb(
      ...mix(colors.textColor, colors.backgroundColor, 0.6)
    ),
    "--toggle-inactive": rgb(
      ...mix(colors.textColor, colors.backgroundColor, 0.7)
    ),
    "--calendar-control-color": rgb(pr, pg, pb),

    // Chat
    "--chat-own-bg": bgIsLight
      ? rgba(sr, ssg, sb, 0.12)
      : rgba(sr, ssg, sb, 0.2),
    "--chat-active-bg": bgIsLight
      ? rgba(ar, ag, ab, 0.1)
      : rgba(ar, ag, ab, 0.15),
    "--chat-send-color": rgb(ar, ag, ab),

    // Progress
    "--progress-default": rgb(ar, ag, ab),
    "--progress-track": rgba(tr, tg, tb, bgIsLight ? 0.06 : 0.08),

    // Overlay
    "--overlay-bg": rgba(0, 0, 0, bgIsLight ? 0.3 : 0.5),

    // Event
    "--event-default-bg": rgb(
      ...mix(colors.accentColor, colors.backgroundColor, 0.7)
    ),

    // Placeholder
    "--placeholder-color": rgb(
      ...mix(colors.textColor, colors.backgroundColor, 0.6)
    ),
  };

  return vars;
}

/** Apply custom theme CSS variables to document root */
export function applyCustomTheme(colors: CustomThemeColors) {
  const vars = generateCSSVariables(colors);
  const root = document.documentElement;

  // Remove data-theme to avoid conflicts with preset themes
  delete root.dataset.theme;

  for (const [key, value] of Object.entries(vars)) {
    root.style.setProperty(key, value);
  }
}

/** Clear custom theme CSS variables from document root */
export function clearCustomTheme() {
  const root = document.documentElement;
  // Remove all inline style properties (custom theme vars)
  root.removeAttribute("style");
}
