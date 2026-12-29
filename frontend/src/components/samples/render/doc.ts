import type { TLook } from "../looks";
import type { TDocBlock, TDocContent } from "../types";
import { drawHead } from "./docHead";
import { para, run, table, TAlign, TCell } from "./docHtml";
import { cellSpec, headingMark, headingWords, signWords } from "./docSpecs";

/** 빈 줄 하나 */
const SPACE = "<p></p>";

const heading = (look: TLook, text: string, order: number): string => {
  const mark = headingMark(look, order).map(({ text: sign, ...css }) => run(sign, css)).join("");
  return `### ${mark && `${mark} `}${run(text, headingWords(look))}`;
};

/** 본문 글. 명조가 아니면 꾸밈 없는 마크다운으로 두어 고치기 쉽다 */
const plain = (look: TLook, text: string) => (look.serif ? run(text, { serif: true }) : text);
const cellText = (look: TLook, text: string, align: TAlign = "left", color?: string, bold?: boolean) =>
  text
    .split("\n")
    .map((line) => para(line ? run(line, { serif: look.serif, color, bold }) : "", align))
    .join("");

const labelled = (look: TLook, rows: [string, string][]): string =>
  table(
    rows.map(([name, value], row) => {
      const [label, cell] = [0, 1].map((col) => cellSpec(look, "facts", { row, col, rows: rows.length }));
      return [
        { ...label, html: cellText(look, name, "center", label.color, true), valign: "middle", width: 104 },
        { ...cell, html: cellText(look, value), valign: "middle" },
      ];
    }),
  );

const listing = (look: TLook, { head, rows, widths, center = [] }: Extract<TDocBlock, { kind: "table" }>): string => {
  const spec = (row: number, col: number) => cellSpec(look, "table", { row, col, rows: rows.length + 1 });
  const align = (i: number): TAlign => (center.includes(i) ? "center" : "left");
  return table([
    head.map((name, i) => ({ ...spec(0, i), html: cellText(look, name, "center", spec(0, i).color, true), width: widths[i] })),
    ...rows.map((row, r) => row.map((text, i) => ({ ...spec(r + 1, i), html: cellText(look, text, align(i)), valign: "middle" as const, width: widths[i] }))),
  ]);
};

const note = (look: TLook, title: string, lines: string[]): string => {
  const spec = cellSpec(look, "note", { row: 0, col: 0, rows: 1 });
  return table([[{ ...spec, html: cellText(look, title, "left", spec.color, true) + lines.map((line) => cellText(look, line)).join("") }]]);
};

const cards = (look: TLook, items: { title: string; text: string }[]): string => {
  const spec = (row: number, col: number) => cellSpec(look, "cards", { row, col, rows: 2 });
  return table([
    items.map(({ title }, i) => ({ ...spec(0, i), html: cellText(look, title, "left", spec(0, i).color, true) })),
    items.map(({ text }, i) => ({ ...spec(1, i), html: cellText(look, text) })),
  ]);
};

const slip = (look: TLook, block: Extract<TDocBlock, { kind: "slip" }>): string[] => {
  const rows = block.rows.length + 1;
  const spec = (row: number, col: number) => cellSpec(look, "slip", { row, col, rows });
  return [
    SPACE,
    para(run("✂ - - - - - - - - - - -  자르는 선  - - - - - - - - - - -", { size: 12, color: look.dim }), "center"),
    para(run(block.title, signWords(look)), "center"),
    table([
      ...block.rows.map(([label, value], row): TCell[] => [
        { ...spec(row, 0), html: cellText(look, label, "center", spec(row, 0).color, true), valign: "middle", width: 104 },
        { ...spec(row, 1), html: cellText(look, value), valign: "middle" },
      ]),
      [{ ...spec(rows - 1, 0), html: cellText(look, block.lead, "center") + cellText(look, block.ask, "right"), span: 2 }],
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
    case "raw":
      return [block.markdown];
    default:
      return [
        SPACE,
        para(run(block.date, { serif: look.serif }), "center"),
        para(run(block.from, signWords(look)), "center"),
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
