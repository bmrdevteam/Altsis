import type { TLook } from "../looks";
import type { TDocBlock, TDocContent } from "../types";
import { drawHead } from "./docHead";
import { para, run, table, TAlign, TCell } from "./docHtml";

/** 빈 줄 하나 */
const SPACE = "<p></p>";

type TEdge = NonNullable<TCell["edge"]>;
type TTableStyle = { head: { back: string; color: string }; edge: TEdge; cell: string; zebra?: string; label: { back: string; color: string } };

/** 표의 모양: 줄로 나누거나, 흰 틈으로 떨어뜨린 옅은 칸이거나, 굵은 격자다 */
const tableStyle = (look: TLook): TTableStyle => {
  const lined = { edge: [1, look.line] as const, cell: look.paper };
  switch (look.frame) {
    case "block":
      return { ...lined, head: { back: look.deep, color: look.on }, zebra: look.soft, label: { back: look.soft, color: look.deep } };
    case "band":
      return { ...lined, head: { back: look.main, color: look.on }, label: { back: look.soft, color: look.deep } };
    case "air":
      return { edge: [3, look.paper], cell: look.soft, head: { back: look.paper, color: look.main }, label: { back: look.paper, color: look.main } };
    case "round":
      return { edge: [3, look.paper], cell: look.soft, head: { back: look.spark, color: look.ink }, label: { back: look.deep, color: look.ink } };
    case "grid":
      return { ...lined, head: { back: look.ink, color: look.on }, label: { back: look.soft, color: look.ink } };
    default:
      return { ...lined, head: { back: "#e4e4e4", color: look.ink }, label: { back: look.soft, color: look.ink } };
  }
};

const heading = (look: TLook, text: string, order: number): string => {
  const words = (color: string, size = 19) => run(text, { size, color, serif: look.serif, bold: look.frame !== "air" });
  switch (look.frame) {
    case "block":
      return `### ${run(`${order}`, { size: 19, color: look.spark, bold: true })} ${words(look.deep)}`;
    case "band":
      return `### ${run("■", { size: 12, color: look.art[0] })}${run("■", { size: 12, color: look.art[1] })} ${words(look.deep)}`;
    case "air":
      return `### ${words(look.main, 20)}`;
    case "round":
      return `### ${run("●", { size: 13, color: look.spark })} ${words(look.ink)}`;
    case "grid":
      return `### ${run(String(order).padStart(2, "0"), { size: 24, color: look.main, bold: true })} ${words(look.ink, 24)}`;
    default:
      return `### ${words(look.ink)}`;
  }
};

/** 본문 글. 명조가 아니면 꾸밈 없는 마크다운으로 두어 고치기 쉽다 */
const plain = (look: TLook, text: string) => (look.serif ? run(text, { serif: true }) : text);
const cellText = (look: TLook, text: string, align: TAlign = "left", color?: string, bold?: boolean) =>
  text
    .split("\n")
    .map((line) => para(line ? run(line, { serif: look.serif, color, bold }) : "", align))
    .join("");

const labelled = (look: TLook, rows: [string, string][], back?: string): string => {
  const { edge, cell, label } = tableStyle(look);
  return table(
    rows.map(([name, value]) => [
      { html: cellText(look, name, "center", label.color, true), back: label.back, edge, pad: 9, valign: "middle", width: 104 },
      { html: cellText(look, value), back: back ?? cell, edge, pad: 9, valign: "middle" },
    ]),
  );
};

const listing = (look: TLook, { head, rows, widths, center = [] }: Extract<TDocBlock, { kind: "table" }>): string => {
  const { edge, cell, head: top, zebra } = tableStyle(look);
  const align = (i: number): TAlign => (center.includes(i) ? "center" : "left");
  return table([
    head.map((name, i) => ({ html: cellText(look, name, "center", top.color, true), back: top.back, edge, pad: 8, width: widths[i] })),
    ...rows.map((row, r) =>
      row.map((text, i) => ({ html: cellText(look, text, align(i)), back: zebra && r % 2 ? zebra : cell, edge, pad: 8, valign: "middle" as const, width: widths[i] })),
    ),
  ]);
};

const note = (look: TLook, title: string, lines: string[]): string => {
  const strong = look.frame === "grid" || look.frame === "rule";
  const body = cellText(look, title, "left", look.main, true) + lines.map((line) => cellText(look, line)).join("");
  return table([[{ html: body, back: strong ? look.paper : look.soft, pad: 16, ...(strong && { edge: [2, look.ink] as const }) }]]);
};

/** 나란한 칸. 사이의 흰 틈은 칸의 흰 테두리다 */
const cards = (look: TLook, items: { title: string; text: string }[]): string => {
  const edge: TEdge = look.frame === "grid" ? [1, look.ink] : look.frame === "rule" ? [1, look.line] : [3, look.paper];
  const filled = look.frame === "block" || look.frame === "band";
  return table([
    items.map(({ title }, i) => ({
      html: cellText(look, title, "left", filled ? look.on : look.main, true),
      back: filled ? (look.frame === "band" ? look.art[i % 2 ? 1 : 0] : look.deep) : look.soft,
      edge,
      pad: 11,
    })),
    items.map(({ text }, i) => ({ html: cellText(look, text), back: look.frame === "grid" || look.frame === "rule" ? look.paper : look.soft, edge, pad: 11 })),
  ]);
};

/** 잘라서 내는 회신서. 흑백으로 뽑아도 칸이 또렷하게 줄을 둔다 */
const slip = (look: TLook, block: Extract<TDocBlock, { kind: "slip" }>): string[] => {
  const edge: TEdge = [1, look.frame === "grid" ? look.ink : look.dim];
  const name = (text: string): TCell => ({ html: cellText(look, text, "center", look.ink, true), back: look.soft, edge, pad: 9, valign: "middle", width: 104 });
  return [
    SPACE,
    para(run("✂ - - - - - - - - - - -  자르는 선  - - - - - - - - - - -", { size: 12, color: look.dim }), "center"),
    para(run(block.title, { size: 22, color: look.frame === "round" ? look.main : look.ink, serif: look.serif, bold: true }), "center"),
    table([
      ...block.rows.map(([label, value]) => [name(label), { html: cellText(look, value), back: look.paper, edge, pad: 9, valign: "middle" as const }]),
      [{ html: cellText(look, block.lead, "center") + cellText(look, block.ask, "right"), back: look.paper, edge, pad: 14, span: 2 }],
    ]),
  ];
};

const draw = (look: TLook, block: TDocBlock, order: number): string[] => {
  switch (block.kind) {
    case "text":
      return [plain(look, block.text)];
    case "heading":
      return [heading(look, block.text, order)];
    case "facts":
      return [labelled(look, block.rows)];
    case "table":
      return [listing(look, block)];
    case "list":
      return [block.items.map((item) => `- ${plain(look, item)}`).join("\n")];
    case "note":
      return [note(look, block.title, block.lines)];
    case "cards":
      return [cards(look, block.items)];
    case "slip":
      return slip(look, block);
    default:
      return [
        SPACE,
        para(run(block.date, { serif: look.serif }), "center"),
        para(run(block.from, { size: 22, color: look.frame === "round" ? look.main : look.ink, serif: look.serif, bold: true }), "center"),
      ];
  }
};

/** 내용에 스타일을 입힌 글. 편집기에 그대로 연다. */
export const drawDoc = (content: TDocContent, look: TLook): string => {
  let order = 0;
  const parts = content.blocks.flatMap((block) => {
    if (block.kind === "heading") order += 1;
    return draw(look, block, order);
  });
  return [...drawHead(look, content), SPACE, ...parts].join("\n\n");
};
