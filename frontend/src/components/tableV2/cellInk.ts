import { CSSProperties } from "react";

const BLACK = /^(black|#000|#000000)$/i;

/** 화면이 이름으로 적은 상태 색은 그대로 글자에 쓰면 밝은 바탕에서 흐리다. 글자용 색(variables.scss --status-*-text)으로 바꾼다 */
const STATUS: Record<string, string> = {
  green: "var(--status-success-text)",
  blue: "var(--status-info-text)",
  orange: "var(--status-warning-text)",
  red: "var(--status-error-text)",
  gray: "var(--accent-3)",
};

/**
 * Inline text color for a table cell's button or status label.
 *
 * Pages pass fixed colors ("black", "red", "#3a44b5" ...). Black becomes the
 * theme's text color so it stays readable on dark backgrounds, and the named
 * status colors become their readable theme variants; the color is
 * also exposed as --cell-ink so dark themes can lighten it in CSS.
 */
export const cellInkStyle = (color?: string): CSSProperties => {
  if (!color) return {};
  const name = color.trim().toLowerCase();
  const ink = BLACK.test(name) ? "var(--accent-1)" : STATUS[name] ?? color;
  return { color: ink, "--cell-ink": ink } as CSSProperties;
};
