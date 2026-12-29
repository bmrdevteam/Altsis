/** 발표 쪽에 놓는 도형과 글. 단위는 1280×720 화면의 px, 글자 크기는 pt. */
export const PAGE = { w: 1280, h: 720 };

export type TPart = Record<string, unknown>;
export type TPoint = [op: "M" | "L" | "C" | "Q" | "Z", points: number[]];

export const shape = (kind: string, x: number, y: number, w: number, h: number, fill?: unknown, extra: TPart = {}): TPart => ({
  type: "shape",
  shape: kind,
  x,
  y,
  w,
  h,
  ...(fill !== undefined && { fill }),
  ...extra,
});
export const rect = (x: number, y: number, w: number, h: number, fill: string) => shape("rect", x, y, w, h, fill);
export const disc = (cx: number, cy: number, r: number, fill: unknown) => shape("ellipse", cx - r, cy - r, r * 2, r * 2, fill);
export const ring = (cx: number, cy: number, r: number, color: string, widthPt: number, extra: TPart = {}) =>
  shape("ellipse", cx - r, cy - r, r * 2, r * 2, undefined, { stroke: { color, widthPt }, ...extra });
export const box = (x: number, y: number, w: number, h: number, stroke: string, widthPt: number, extra: TPart = {}) =>
  shape("rect", x, y, w, h, undefined, { stroke: { color: stroke, widthPt }, ...extra });
/** 칸 안의 좌표로 그리는 자유 도형 */
export const path = (x: number, y: number, w: number, h: number, points: TPoint[], fill: unknown): TPart =>
  shape("rect", x, y, w, h, fill, { geometry: { width: w, height: h, commands: points.map(([op, list]) => ({ op, points: list })) } });
/** 모서리를 r만큼 둥글린 면. 도형의 기본 둥글림은 큰 면에서 지나치다 */
export const rounded = (x: number, y: number, w: number, h: number, r: number, fill: string): TPart =>
  path(x, y, w, h, [
    ["M", [r, 0]],
    ["L", [w - r, 0]],
    ["Q", [w, 0, w, r]],
    ["L", [w, h - r]],
    ["Q", [w, h, w - r, h]],
    ["L", [r, h]],
    ["Q", [0, h, 0, h - r]],
    ["L", [0, r]],
    ["Q", [0, 0, r, 0]],
    ["Z", []],
  ], fill);
export const shade = (from: string, to: string, angleDeg = 0) => ({
  kind: "linear",
  angleDeg,
  stops: [
    { offset: 0, color: from },
    { offset: 1, color: to },
  ],
});

export type TWords = {
  size: number;
  color: string;
  font: string;
  bold?: boolean;
  align?: "left" | "center" | "right";
  valign?: "top" | "middle" | "bottom";
  spacing?: number;
  gap?: number;
  /** 자간(pt) */
  track?: number;
  bullet?: boolean;
};
/** 글 한 칸. 줄바꿈마다 문단을 나눈다 */
export const words = (content: string | string[], x: number, y: number, w: number, h: number, style: TWords): TPart => ({
  type: "text",
  x,
  y,
  w,
  h,
  valign: style.valign ?? "top",
  paragraphs: (Array.isArray(content) ? content : content.split("\n")).map((text) => ({
    align: style.align ?? "left",
    lineSpacingPct: style.spacing ?? 115,
    spaceAfterPt: style.gap ?? 0,
    ...(style.bullet && { bullet: true }),
    runs: [
      {
        text,
        sizePt: style.size,
        color: style.color,
        font: style.font,
        ...(style.bold && { bold: true }),
        ...(style.track && { letterSpacingPt: style.track }),
      },
    ],
  })),
});
