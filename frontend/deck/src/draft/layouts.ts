import type { SpecElement, SpecParagraph } from "ieum/packages/pipelines/src/slides/page-spec.ts";
import { FONT, fitParagraphs, PAGE } from "./fit";
import type { TDraftItem, TDraftLayout, TDraftLook, TDraftPage } from "./types";

/**
 * 짜임: AI가 준 글을 정해진 자리에 놓는다. 자리와 글자 크기는 모두 여기서 정하므로 넘치거나 겹치지 않는다.
 * 쪽 사양은 이음오피스의 것이라, 「자유」로 그린 쪽과 같은 길로 발표에 들어간다.
 */
type TPageSpec = { background: string; elements: (SpecElement | Record<string, unknown>)[] };
type TLine = string | { h: string; t?: string };
type TTextStyle = {
  size: readonly [max: number, min: number];
  color: string;
  bold?: boolean;
  align?: "left" | "center";
  valign?: "top" | "middle" | "bottom";
  spacing?: number;
  /** 줄 사이 띄움(pt) */
  gap?: number;
  bullet?: boolean;
};

const EDGE = 72;
const WIDE = PAGE.width - EDGE * 2;
const TITLE_SIZE = [36, 26] as const;
const BODY_SIZE = [26, 18] as const;
/** 그림이 있는 쪽에서 그림이 서는 오른쪽 자리 */
const PICTURE = { x: 800, y: 0, w: 480, h: PAGE.height };

const runsOf = (line: TLine): { text: string; bold?: boolean }[] =>
  typeof line === "string" ? [{ text: line }] : [{ text: line.h, bold: true }, ...(line.t ? [{ text: `  ${line.t}` }] : [])];

const text = (x: number, y: number, w: number, h: number, content: TLine | TLine[], style: TTextStyle) => {
  const lines = (Array.isArray(content) ? content : [content]).map(runsOf);
  const write = (sizePt: number): SpecParagraph[] =>
    lines.map((runs) => ({
      align: style.align ?? "left",
      lineSpacingPct: style.spacing ?? 115,
      spaceAfterPt: style.gap ?? 0,
      ...(style.bullet && { bullet: true }),
      runs: runs.map((run) => ({ font: FONT, color: style.color, sizePt, ...run, bold: run.bold ?? !!style.bold })),
    }));
  return { type: "text", x, y, w, h, valign: style.valign ?? "top", paragraphs: fitParagraphs(write, { w, h }, style.size) };
};
const box = (x: number, y: number, w: number, h: number, fill: string, shape = "rect") => ({ type: "shape", shape, x, y, w, h, fill });
const picture = (id: string, at = PICTURE) => ({ type: "image", url: id, ...at });
const title = (value: string, look: TDraftLook, w = WIDE) =>
  text(EDGE, 52, w, 80, value, { size: TITLE_SIZE, color: look.deep, bold: true, valign: "middle" });
/** 그림이 있으면 글이 쓰는 너비 */
const textWidth = ({ picture: id }: TDraftPage) => (id ? PICTURE.x - EDGE * 2 + 24 : WIDE);
const pictureOf = ({ picture: id }: TDraftPage, at = PICTURE) => (id ? [picture(id, at)] : []);

/** 글을 가로로 나란히 놓을 때 칸마다의 왼쪽과 너비 */
const columns = (count: number, gap: number) => {
  const w = (WIDE - gap * (count - 1)) / count;
  return Array.from({ length: count }, (_, i) => ({ x: EDGE + i * (w + gap), w }));
};

const DRAW: Record<TDraftLayout, (page: TDraftPage, look: TDraftLook) => TPageSpec> = {
  cover: (page, look) => {
    const right = { x: 800, y: 0, w: 480, h: PAGE.height };
    const art = page.picture
      ? [picture(page.picture, right), box(788, 0, 12, PAGE.height, look.accent)]
      : [box(864, 0, 416, PAGE.height, look.accent), box(716, 212, 296, 296, look.on, "ellipse")];
    const w = page.picture ? 660 : 600;
    return {
      background: look.deep,
      elements: [
        ...art,
        text(EDGE, 180, w, 210, page.title, { size: [56, 32], color: look.on, bold: true, valign: "bottom", spacing: 106 }),
        ...(page.sub ? [text(EDGE, 412, w, 110, page.sub, { size: [24, 18], color: look.on })] : []),
      ],
    };
  },
  ask: (page, look) => {
    const w = page.picture ? textWidth(page) : 1060;
    const x = page.picture ? EDGE : 110;
    const align = page.picture ? "left" : "center";
    return {
      background: look.accent,
      elements: [
        ...pictureOf(page),
        text(x, 150, w, 320, page.title, { size: [52, 30], color: look.ink, bold: true, valign: "middle", align, spacing: 112 }),
        ...(page.sub ? [text(x, 490, w, 110, page.sub, { size: [24, 18], color: look.ink, align })] : []),
      ],
    };
  },
  list: (page, look) => {
    const w = textWidth(page);
    return {
      background: look.bg,
      elements: [
        ...pictureOf(page),
        title(page.title, look, w),
        text(EDGE, 168, w, 484, page.items ?? [], { size: BODY_SIZE, color: look.ink, gap: 14, bullet: true }),
      ],
    };
  },
  points: (page, look) => {
    const items = page.items ?? [];
    return {
      background: look.bg,
      elements: [
        title(page.title, look),
        ...columns(items.length, 24).flatMap(({ x, w }, i) => [
          box(x, 172, w, 456, look.soft),
          text(x + 28, 200, w - 56, 100, items[i]!.h, { size: [28, 18], color: look.deep, bold: true, valign: "middle" }),
          ...(items[i]!.t ? [text(x + 28, 316, w - 56, 290, items[i]!.t!, { size: [22, 18], color: look.ink })] : []),
        ]),
      ],
    };
  },
  steps: (page, look) => {
    const items = page.items ?? [];
    const gap = 14;
    const h = Math.min(120, (500 - gap * (items.length - 1)) / items.length);
    return {
      background: look.bg,
      elements: [
        title(page.title, look),
        ...items.flatMap((item, i) => {
          const y = 156 + i * (h + gap);
          const headWidth = item.t ? 330 : 996;
          return [
            box(EDGE, y, 84, h, look.deep),
            text(EDGE, y, 84, h, String(i + 1), { size: [30, 24], color: look.on, bold: true, valign: "middle", align: "center" }),
            box(156, y, 1052, h, look.soft),
            text(184, y + 4, headWidth, h - 8, item.h, { size: [24, 18], color: look.deep, bold: true, valign: "middle" }),
            ...(item.t ? [text(534, y + 4, 650, h - 8, item.t, { size: [22, 18], color: look.ink, valign: "middle" })] : []),
          ];
        }),
      ],
    };
  },
  compare: (page, look) => ({
    background: look.bg,
    elements: [
      title(page.title, look),
      ...(page.sides ?? []).slice(0, 2).flatMap((side, i) => {
        const x = EDGE + i * 580;
        const [fill, head, body] = i ? [look.deep, look.on, look.on] : [look.soft, look.deep, look.ink];
        return [
          box(x, 164, 556, 480, fill),
          text(x + 36, 190, 484, 64, side.h, { size: [28, 20], color: head, bold: true, valign: "middle" }),
          text(x + 36, 276, 484, 340, side.items, { size: [24, 18], color: body, gap: 14 }),
        ];
      }),
    ],
  }),
  table: (page, look) => {
    const rows = page.rows ?? [[""]];
    const cols = rows[0]!.length;
    const h = Math.min(470, rows.length * 92);
    const longest = Math.max(...rows.flat().map((cell) => cell.length));
    return {
      background: look.bg,
      elements: [
        title(page.title, look),
        {
          type: "table",
          x: EDGE,
          y: 168,
          w: WIDE,
          h,
          colWidths: Array(cols).fill(WIDE / cols),
          rowHeights: Array(rows.length).fill(h / rows.length),
          font: FONT,
          sizePt: rows.length > 5 || longest * cols > 80 ? 18 : 22,
          color: look.ink,
          padX: 20,
          header: { fill: look.deep, color: look.on, bold: true },
          bandFill: look.soft,
          rows,
        },
      ],
    };
  },
  big: (page, look) => {
    const w = textWidth(page);
    return {
      background: look.bg,
      elements: [
        ...pictureOf(page),
        title(page.title, look, w),
        text(EDGE, 180, w, 250, page.num ?? "", { size: [130, 44], color: look.deep, bold: true, valign: "middle", spacing: 100 }),
        ...(page.sub ? [text(EDGE, 456, w, 170, page.sub, { size: [26, 18], color: look.ink })] : []),
      ],
    };
  },
  end: (page, look) => ({
    background: look.deep,
    elements: [
      ...(page.picture ? pictureOf(page) : [box(1144, 0, 136, PAGE.height, look.accent)]),
      text(EDGE, 72, page.picture ? textWidth(page) : 1000, 84, page.title, {
        size: [40, 28],
        color: look.on,
        bold: true,
        valign: "middle",
      }),
      text(EDGE, 196, page.picture ? textWidth(page) : 1000, 440, page.items ?? [], { size: [28, 18], color: look.on, gap: 18 }),
    ],
  }),
};

export const drawLayout = (page: TDraftPage, look: TDraftLook): TPageSpec => DRAW[page.layout](page, look);

/** 그 쪽의 글을 모두 항목으로. 다른 짜임으로 옮길 때 쓴다. */
const itemsOf = ({ items, rows, num, sub }: TDraftPage): TDraftItem[] => {
  if (items) return items;
  if (rows) return rows.slice(1).map(([h = "", ...rest]) => ({ h, t: rest.filter(Boolean).join(", ") }));
  return [num, sub].filter((value): value is string => !!value).map((h) => ({ h }));
};

/** 자리에 다 들어가지 않는 쪽을 글머리 쪽으로. 견주는 쪽은 한편씩 한 쪽으로 나눈다. 이미 글머리 쪽이면 둘로 나눈다. 더 나눌 것이 없으면 null */
export const easePage = (page: TDraftPage): TDraftPage[] | null => {
  if (page.sides) return page.sides.map((side) => ({ layout: "list", title: `${page.title}: ${side.h}`, items: side.items }));
  const items = itemsOf(page);
  if (!items.length || page.layout === "cover" || page.layout === "ask") return null;
  const { title: name, picture: id } = page;
  if (page.layout !== "list" || id) return [{ layout: "list", title: name, items }];
  if (items.length < 2) return null;
  const half = Math.ceil(items.length / 2);
  return [items.slice(0, half), items.slice(half)].map((part) => ({ layout: "list", title: name, items: part }));
};
