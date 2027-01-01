/** 색 셈: 섞기·색조와 밝기 바꾸기, WCAG 명암비 재기와 맞추기. 테마 색 만들기(themeGenerator.ts)가 쓴다. */

export function hexToRgb(hex: string): [number, number, number] {
  const h = hex.replace("#", "");
  return [
    parseInt(h.substring(0, 2), 16),
    parseInt(h.substring(2, 4), 16),
    parseInt(h.substring(4, 6), 16),
  ];
}

export function rgb(r: number, g: number, b: number): string {
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  return `rgb(${clamp(r)}, ${clamp(g)}, ${clamp(b)})`;
}

export function rgba(r: number, g: number, b: number, a: number): string {
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  return `rgba(${clamp(r)}, ${clamp(g)}, ${clamp(b)}, ${a})`;
}

function luminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex);
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255;
}

export function isLightColor(hex: string): boolean {
  return luminance(hex) > 0.5;
}

/** [r, g, b] → #rrggbb */
export function toHex(channels: [number, number, number]): string {
  return `#${channels
    .map((v) => Math.round(v).toString(16).padStart(2, "0"))
    .join("")}`;
}

/** Mix two colors by ratio (0 = color1, 1 = color2) */
export function mix(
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
export function lighten(hex: string, amount: number): [number, number, number] {
  return mix(hex, "#ffffff", amount);
}

/** Darken a color by amount (0-1) */
export function darken(hex: string, amount: number): [number, number, number] {
  return mix(hex, "#000000", amount);
}

export function hexToHsl(hex: string): [number, number, number] {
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

export function hslToHex(h: number, s: number, l: number): string {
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
  return toHex([(r + m) * 255, (g + m) * 255, (b + m) * 255]);
}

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

/**
 * fg의 밝기만 바꿔(색조는 그대로) 모든 배경과 min 이상 대비가 나게 한다.
 * 배경이 밝으면 어둡게, 어두우면 밝게 움직인다. 끝까지 가도 안 되면 가장 나은 값.
 */
export function ensureContrast(fgHex: string, bgHexes: string[], min: number): string {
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

/** 어두운 테마에서 연한 바탕이 비치는 정도 */
export const DARK_TINT = 0.12;

/**
 * 색을 제 연한 바탕 위의 글자로 쓸 때의 색. 그 바탕(밝은 테마는 흰색을 90% 섞은 색, 어두운 테마는 화면 위에
 * 비치는 색)과 화면·카드 바탕(pages) 어디서도 읽히게 밝기만 맞춘다.
 */
export function inkOnTint(hex: string, pages: string[], isLight: boolean, min: number): string {
  const tints = isLight ? [lighten(hex, 0.9)] : pages.map((page) => mix(page, hex, DARK_TINT));
  return ensureContrast(hex, [...pages, ...tints.map(toHex)], min);
}
