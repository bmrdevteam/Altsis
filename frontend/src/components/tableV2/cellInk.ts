import { CSSProperties } from "react";

const BLACK = /^(black|#000|#000000)$/i;

/**
 * Inline text color for a table cell's button or status label.
 *
 * Pages pass fixed colors ("black", "red", "#3a44b5" ...). Black becomes the
 * theme's text color so it stays readable on dark backgrounds; the color is
 * also exposed as --cell-ink so dark themes can lighten it in CSS.
 */
export const cellInkStyle = (color?: string): CSSProperties => {
  if (!color) return {};
  const ink = BLACK.test(color.trim()) ? "var(--accent-1)" : color;
  return { color: ink, "--cell-ink": ink } as CSSProperties;
};
