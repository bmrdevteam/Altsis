/** 문서의 머리. 스타일마다 짜임이 다르다. */
import type { TLook } from "../looks";
import type { TDocContent } from "../types";
import { para, run, table, TCell } from "./docHtml";

type THead = (look: TLook, content: Pick<TDocContent, "kicker" | "title" | "meta">) => string[];

/** 휴대폰에서도 한 글자씩 꺾이지 않게 사실들은 칸을 나누지 않고 한 줄로 잇는다 */
const facts = (meta: string[]) => meta.join("  ·  ");
/** 글 한 줄보다 낮은 띠 */
const stripe = (cells: TCell[]) => table([cells.map((cell) => ({ pad: 0, ...cell }))]);
const thin = para(run("\u00a0", { size: 8 }), "left", 1);

const HEADS: Record<TLook["frame"], THead> = {
  block: (look, { kicker, title, meta }) => [
    table([
      [
        {
          html: para(run(kicker, { size: 13, color: look.onDim, bold: true })) + para(run(title, { size: 32, color: look.on, bold: true }), "left", 1.3),
          back: look.deep,
          pad: 22,
        },
      ],
      [{ html: para(run(facts(meta), { size: 12, color: look.on })), back: look.main, pad: 12 }],
    ]),
  ],
  band: (look, { kicker, title, meta }) => {
    const [green, red, gold, blue] = look.art;
    return [
      stripe([{ html: thin, back: green }, { html: thin, back: gold, width: 36 }, { html: thin, back: red, width: 72 }, { html: thin, back: blue, width: 36 }]),
      para(run(kicker, { size: 14, color: look.spark, serif: true, bold: true }), "center"),
      para(run(title, { size: 34, color: look.deep, serif: true, bold: true }), "center", 1.3),
      table([[{ html: para(run(facts(meta), { size: 12, color: look.ink, serif: true }), "center"), back: look.soft, pad: 9 }]]),
    ];
  },
  air: (look, { kicker, title, meta }) => [
    para(run(kicker, { size: 13, color: look.main, serif: true })),
    para(run(title, { size: 38, color: look.ink, serif: true }), "left", 1.3),
    para(run(facts(meta), { size: 12, color: look.dim, serif: true })),
    "---",
  ],
  round: (look, { kicker, title, meta }) => [
    table([
      [
        { html: para(run(kicker, { size: 13, color: "#ffffff", bold: true }), "center"), back: look.main, pad: 9, width: 112 },
        { html: para(run(facts(meta), { size: 12, color: look.onDim }), "right"), back: look.deep, pad: 9 },
      ],
      [{ html: para(run(title, { size: 32, color: look.on, bold: true }), "left", 1.3), back: look.deep, pad: 26, span: 2 }],
    ]),
  ],
  grid: (look, { kicker, title, meta }) => [
    table([
      [{ html: para(run(title, { size: 44, color: look.ink, bold: true }), "left", 1.15), back: look.paper, edge: [3, look.ink], pad: 22, span: 2 }],
      [
        { html: para(run(kicker, { size: 14, color: "#ffffff", bold: true })), back: look.main, edge: [3, look.ink], pad: 11, width: 136 },
        { html: para(run(facts(meta), { size: 12, color: look.ink })), back: look.paper, edge: [3, look.ink], pad: 11, valign: "middle" },
      ],
    ]),
  ],
  rule: (look, { kicker, title, meta }) => [
    table([
      [
        {
          html: para(run(kicker, { size: 14, color: look.ink, serif: true }), "center", 1.8) + para(run(title, { size: 32, color: look.ink, serif: true, bold: true }), "center", 1.3),
          back: look.paper,
          edge: [3, look.ink, "double"],
          pad: 20,
        },
      ],
      [{ html: para(run(facts(meta), { size: 12, color: look.ink, serif: true }), "center"), back: look.paper, edge: [1, look.line], pad: 8 }],
    ]),
  ],
};

type TPart = "kicker" | "title" | "meta";
/** 머리를 되읽을 때의 짜임: 덩어리 수, 칸 수, 글이 놓인 차례 */
export const HEAD_SHAPES: Record<TLook["frame"], { size: number; cells: number; order: readonly TPart[] }> = {
  block: { size: 1, cells: 2, order: ["kicker", "title", "meta"] },
  band: { size: 4, cells: 5, order: ["kicker", "title", "meta"] },
  air: { size: 4, cells: 0, order: ["kicker", "title", "meta"] },
  round: { size: 1, cells: 3, order: ["kicker", "meta", "title"] },
  grid: { size: 1, cells: 3, order: ["title", "kicker", "meta"] },
  rule: { size: 1, cells: 2, order: ["kicker", "title", "meta"] },
};

export const drawHead: THead = (look, content) => HEADS[look.frame](look, content);
