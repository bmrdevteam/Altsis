/**
 * 발표의 색. AI가 느낌에 맞춰 고르고, 서로 읽히지 않는 짝이면 정해 둔 색으로 바꾼다.
 */
const HEX = /^#?([0-9a-f]{6})$/i;
const KEYS = ["bg", "ink", "deep", "on", "soft", "accent"];
/** 글과 바탕의 가장 낮은 대비. 발표의 글은 모두 18pt 이상이라 큰 글 기준(3)보다 조금 높게 둔다. */
export const MIN_CONTRAST = 4;

export const LOOKS = Object.freeze([
  Object.freeze({ bg: "#ffffff", ink: "#14241c", deep: "#173f2e", on: "#ffffff", soft: "#e7f0ea", accent: "#f0b429" }),
  Object.freeze({ bg: "#f4f8fb", ink: "#0d2435", deep: "#0c3b5e", on: "#ffffff", soft: "#dceaf3", accent: "#ff9a7a" }),
  Object.freeze({ bg: "#ffffff", ink: "#141414", deep: "#141414", on: "#ffffff", soft: "#eeeeee", accent: "#ffd23f" }),
]);

/** #rrggbb로. 색이 아니면 null */
export const hexColor = (value) => {
  const found = HEX.exec(String(value ?? "").trim());
  return found ? `#${found[1].toLowerCase()}` : null;
};

const luminance = (hex) => {
  const [r, g, b] = [1, 3, 5].map((at) => {
    const part = parseInt(hex.slice(at, at + 2), 16) / 255;
    return part <= 0.03928 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

/** 두 색의 대비(1~21) */
export const contrast = (a, b) => {
  const [high, low] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (high + 0.05) / (low + 0.05);
};

/** 짜임이 글과 바탕으로 함께 쓰는 짝(화면의 deck/src/draft/layouts.ts) */
const PAIRS = [["ink", "bg"], ["ink", "soft"], ["ink", "accent"], ["deep", "bg"], ["deep", "soft"], ["on", "deep"]];

/** 여섯 색이 모두 있고 짝마다 읽히면 그 색, 아니면 null */
export const usableLook = (raw) => {
  const look = Object.fromEntries(KEYS.map((key) => [key, hexColor(raw?.[key])]));
  return KEYS.every((key) => look[key]) && PAIRS.every(([a, b]) => contrast(look[a], look[b]) >= MIN_CONTRAST) ? look : null;
};

/** AI가 고른 색. 빠진 색이 있거나 읽히지 않는 짝이 있으면 쓰던 색(now), 그것도 없으면 정해 둔 색 하나 */
export const readLook = (raw, seed = 0, now = null) => usableLook(raw) || usableLook(now) || { ...LOOKS[Math.abs(seed) % LOOKS.length] };
