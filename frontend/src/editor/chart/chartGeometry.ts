import { ChartPalette } from "../types";
import { PALETTE_SIZE } from "../functions/chartData";

export type Point = { x: number; y: number };

/**
 * Series color as a CSS variable (defined in style/variables.scss, so light,
 * dark and print each get their own validated steps).
 * One-hue palettes are ordered light -> dark; spread the series over the
 * steps so neighbours stay far apart.
 */
export function seriesColor(
  palette: ChartPalette,
  index: number,
  count: number
): string {
  const size = PALETTE_SIZE[palette];
  if (palette === "default")
    return `var(--chart-default-${(index % size) + 1})`;
  let step: number;
  if (count <= 1) step = 3;
  else step = Math.round((index * (size - 1)) / Math.max(1, count - 1)) + 1;
  return `var(--chart-${palette}-${Math.min(size, Math.max(1, step))})`;
}

/**
 * Ink for a label placed inside a colored fill: white, except near-black on
 * the light fills (default yellow, first blue/gray step).
 */
export function insideLabelColor(
  palette: ChartPalette,
  index: number,
  count: number
): string {
  const color = seriesColor(palette, index, count);
  const light =
    color === "var(--chart-default-4)" ||
    color === "var(--chart-blue-1)" ||
    color === "var(--chart-gray-1)";
  return light ? "var(--chart-ink-dark)" : "var(--chart-ink-light)";
}

/**
 * Bar with a 4px rounded data end and a square end on the baseline.
 * `x, width` across the band; `from` is the baseline coordinate and `to` the
 * value coordinate along the value axis.
 */
export function barPath(
  horizontal: boolean,
  x: number,
  width: number,
  from: number,
  to: number,
  radius = 4
): string {
  const len = Math.abs(to - from);
  if (len < 0.5) return "";
  const r = Math.max(0, Math.min(radius, width / 2, len));
  const dir = to < from ? -1 : 1; // which way the bar grows
  if (!horizontal) {
    // vertical: band runs along x, values along y
    const x0 = x;
    const x1 = x + width;
    const yEnd = to;
    const c = yEnd - dir * r; // where the rounding starts
    return [
      `M${x0},${from}`,
      `L${x0},${c}`,
      `Q${x0},${yEnd} ${x0 + r},${yEnd}`,
      `L${x1 - r},${yEnd}`,
      `Q${x1},${yEnd} ${x1},${c}`,
      `L${x1},${from}`,
      "Z",
    ].join(" ");
  }
  // horizontal: band runs along y, values along x
  const y0 = x;
  const y1 = x + width;
  const xEnd = to;
  const c = xEnd - dir * r;
  return [
    `M${from},${y0}`,
    `L${c},${y0}`,
    `Q${xEnd},${y0} ${xEnd},${y0 + r}`,
    `L${xEnd},${y1 - r}`,
    `Q${xEnd},${y1} ${c},${y1}`,
    `L${from},${y1}`,
    "Z",
  ].join(" ");
}

/** Straight or smooth (monotone, never overshoots) path through points. */
export function linePath(points: Point[], smooth: boolean): string {
  if (points.length === 0) return "";
  if (points.length === 1 || !smooth) {
    return points
      .map((p, i) => `${i === 0 ? "M" : "L"}${p.x},${p.y}`)
      .join(" ");
  }
  // Fritsch–Carlson monotone cubic interpolation
  const n = points.length;
  const dx: number[] = [];
  const slope: number[] = [];
  for (let i = 0; i < n - 1; i++) {
    dx.push(points[i + 1].x - points[i].x);
    slope.push((points[i + 1].y - points[i].y) / (dx[i] || 1));
  }
  const t: number[] = [slope[0]];
  for (let i = 1; i < n - 1; i++) {
    t.push(slope[i - 1] * slope[i] <= 0 ? 0 : (slope[i - 1] + slope[i]) / 2);
  }
  t.push(slope[n - 2]);
  for (let i = 0; i < n - 1; i++) {
    if (slope[i] === 0) {
      t[i] = 0;
      t[i + 1] = 0;
      continue;
    }
    const a = t[i] / slope[i];
    const b = t[i + 1] / slope[i];
    const h = a * a + b * b;
    if (h > 9) {
      const k = 3 / Math.sqrt(h);
      t[i] = k * a * slope[i];
      t[i + 1] = k * b * slope[i];
    }
  }
  let d = `M${points[0].x},${points[0].y}`;
  for (let i = 0; i < n - 1; i++) {
    const p = points[i];
    const q = points[i + 1];
    const h = dx[i] / 3;
    d += ` C${p.x + h},${p.y + t[i] * h} ${q.x - h},${q.y - t[i + 1] * h} ${
      q.x
    },${q.y}`;
  }
  return d;
}

/** Split a series into runs of consecutive non-null points (gaps break lines). */
export function segmentsOf<T>(items: (T | null)[]): T[][] {
  const runs: T[][] = [];
  let run: T[] = [];
  for (const item of items) {
    if (item === null) {
      if (run.length) runs.push(run);
      run = [];
    } else run.push(item);
  }
  if (run.length) runs.push(run);
  return runs;
}

export function polar(cx: number, cy: number, r: number, angle: number): Point {
  // angle 0 = 12 o'clock, clockwise
  return { x: cx + r * Math.sin(angle), y: cy - r * Math.cos(angle) };
}

/** Pie slice (inner = 0) or donut segment between two angles. */
export function arcPath(
  cx: number,
  cy: number,
  outer: number,
  inner: number,
  start: number,
  end: number
): string {
  const sweep = end - start;
  if (sweep >= Math.PI * 2 - 1e-6) {
    // full circle: two half arcs
    const mid = start + Math.PI;
    return (
      arcPath(cx, cy, outer, inner, start, mid) +
      " " +
      arcPath(cx, cy, outer, inner, mid, end - 1e-6)
    );
  }
  const large = sweep > Math.PI ? 1 : 0;
  const o0 = polar(cx, cy, outer, start);
  const o1 = polar(cx, cy, outer, end);
  if (inner <= 0) {
    return `M${cx},${cy} L${o0.x},${o0.y} A${outer},${outer} 0 ${large} 1 ${o1.x},${o1.y} Z`;
  }
  const i1 = polar(cx, cy, inner, end);
  const i0 = polar(cx, cy, inner, start);
  return `M${o0.x},${o0.y} A${outer},${outer} 0 ${large} 1 ${o1.x},${o1.y} L${i1.x},${i1.y} A${inner},${inner} 0 ${large} 0 ${i0.x},${i0.y} Z`;
}

/** Rough text width at `fontSize` (Hangul is about full-width). */
export function textWidth(text: string, fontSize = 11): number {
  let w = 0;
  for (const ch of text) {
    w += /[ᄀ-ᇿ㄰-㆏가-힯一-鿿]/.test(ch) ? fontSize : fontSize * 0.6;
  }
  return w;
}

/** Shorten a label with "…" so it fits `maxWidth`. */
export function fitLabel(
  text: string,
  maxWidth: number,
  fontSize = 11
): string {
  if (textWidth(text, fontSize) <= maxWidth) return text;
  const chars = Array.from(text);
  while (chars.length > 1) {
    chars.pop();
    const candidate = chars.join("") + "…";
    if (textWidth(candidate, fontSize) <= maxWidth) return candidate;
  }
  return "";
}

/** Show every k-th category label so labels don't collide. */
export function labelStride(bandWidth: number, minLabelWidth = 28): number {
  if (bandWidth <= 0) return 1;
  return Math.max(1, Math.ceil(minLabelWidth / bandWidth));
}
