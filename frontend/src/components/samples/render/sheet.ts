import { CELL_TYPE, newSheet, TBook, TBookCell, TBookLine, TBookRange, TBookSheet, TBookStyle, WRAP } from "components/sheetBook/book";
import type { TLook } from "../looks";
import type { TSheetCell, TSheetColumn, TSheetContent, TSheetPage } from "../types";

/** 엔진의 줄 번호: 가는 줄, 겹줄, 굵은 줄 */
const [THIN, DOUBLE, THICK] = [1, 7, 8];
const PATTERN: Partial<Record<NonNullable<TSheetColumn["kind"]>, string>> = { percent: "0%", money: "#,##0" };
/** 첫 열은 여백, 표는 B열에서 시작한다 */
const LEFT = 1;
const MARGIN = 22;

type TKind = TSheetColumn["kind"];
type TPaint = { head: TBookStyle; first: TBookStyle; body: (row: number) => TBookStyle; total: TBookStyle; label: TBookStyle; value: TBookStyle };

const rgb = (color: string) => ({ rgb: color });
const around = (line: TBookLine) => ({ t: line, r: line, b: line, l: line });
const across = (line: TBookLine) => ({ t: line, b: line });

const paintOf = (look: TLook): TPaint => {
  const hair: TBookLine = { s: THIN, cl: rgb(look.line) };
  const gap: TBookLine = { s: THICK, cl: rgb(look.paper) };
  const tiled = look.frame === "round";
  const bd = tiled ? around(gap) : look.frame === "air" || look.frame === "block" ? across(hair) : around(hair);
  const base: TBookStyle = { fs: 10, cl: rgb(look.ink), vt: 2, tb: WRAP, bd };
  const heads: Record<TLook["frame"], TBookStyle> = {
    block: { bg: rgb(look.deep), cl: rgb(look.on) },
    band: { bg: rgb(look.main), cl: rgb(look.on) },
    air: { cl: rgb(look.main), bd: { b: { s: THICK, cl: rgb(look.main) } } },
    round: { bg: rgb(look.spark), cl: rgb(look.ink) },
    grid: { bg: rgb(look.ink), cl: rgb(look.on) },
    rule: { bg: rgb("#e4e4e4"), cl: rgb(look.ink), bd: { ...around(hair), t: { s: THICK, cl: rgb(look.ink) } } },
  };
  return {
    head: { ...base, bl: 1, ht: 2, ...heads[look.frame] },
    first: { ...base, bl: 1, ht: 2, cl: rgb(look.frame === "round" ? look.ink : look.main), bg: rgb(tiled ? look.deep : look.soft) },
    body: (row) => ({ ...base, ...((tiled || (look.frame === "block" && row % 2)) && { bg: rgb(look.soft) }) }),
    total: { ...base, bl: 1, bg: rgb(tiled ? look.deep : look.soft), bd: { t: { s: look.frame === "rule" ? DOUBLE : THICK, cl: rgb(tiled ? look.paper : look.main) }, b: hair } },
    label: { fs: 9, cl: rgb(look.dim), bg: rgb(look.soft), ht: 2, vt: 3 },
    value: { fs: 18, bl: 1, cl: rgb(look.main), bg: rgb(look.soft), ht: 2, vt: 2, ...(look.serif && { ff: "Noto Serif KR" }) },
  };
};

const ALIGN: Record<NonNullable<TKind>, number> = { text: 1, center: 2, number: 3, percent: 3, money: 3 };
const dressed = (style: TBookStyle, kind: TKind = "text"): TBookStyle => ({
  ...style,
  ht: ALIGN[kind],
  ...(PATTERN[kind] && { n: { pattern: PATTERN[kind] as string } }),
});

/** 표가 놓이는 줄. 내용의 수식은 {row}·{first}·{last}로 적고 여기서 실제 줄 번호로 바꾼다 */
type TPlace = { head: number; first: number; last: number };
const placeOf = ({ figures, rows }: TSheetPage): TPlace => {
  const head = figures?.length ? 7 : 4;
  return { head, first: head + 1, last: head + rows.length };
};
const cellOf = (value: TSheetCell, style: TBookStyle, row: number, { first, last }: TPlace): TBookCell => {
  const formula = value !== null && typeof value === "object" ? value : null;
  const shown = formula ? formula.v : (value as string | number | null);
  const f = formula?.f.replace(/\{row\}/g, String(row + 1)).replace(/\{first\}/g, String(first + 1)).replace(/\{last\}/g, String(last + 1));
  return { ...(shown !== null && { v: shown, t: typeof shown === "number" ? CELL_TYPE.number : CELL_TYPE.string }), ...(f && { f }), s: style };
};

type TTitle = { title: TBookStyle; sub: TBookStyle; stripe?: readonly string[] };
const titleOf = (look: TLook): TTitle => {
  const serif = look.serif && { ff: "Noto Serif KR" };
  const plain = { title: { cl: rgb(look.ink), ...serif }, sub: { cl: rgb(look.dim) } };
  switch (look.frame) {
    case "block":
      return { title: { bg: rgb(look.deep), cl: rgb(look.on) }, sub: { bg: rgb(look.main), cl: rgb(look.on) } };
    case "round":
      return { title: { bg: rgb(look.deep), cl: rgb(look.on) }, sub: { bg: rgb(look.deep), cl: rgb(look.onDim) } };
    case "band":
      return { title: { cl: rgb(look.deep), ...serif }, sub: { cl: rgb(look.spark) }, stripe: look.art };
    case "grid":
      return { title: { cl: rgb(look.ink), bd: { t: { s: THICK, cl: rgb(look.ink) } } }, sub: { cl: rgb("#ffffff"), bg: rgb(look.main) } };
    case "rule":
      return { title: { ...plain.title, bd: { t: { s: DOUBLE, cl: rgb(look.ink) } } }, sub: { ...plain.sub, bd: { b: { s: DOUBLE, cl: rgb(look.ink) } } } };
    default:
      return plain;
  }
};

const drawPage = (page: TSheetPage, look: TLook, id: string): TBookSheet => {
  const { columns, figures = [], rows, total } = page;
  const place = placeOf(page);
  const paint = paintOf(look);
  const { title, sub, stripe } = titleOf(look);
  const cells: TBookSheet["cellData"] = {};
  const mergeData: TBookRange[] = [];
  const rowData: TBookSheet["rowData"] = { 0: { h: stripe ? 10 : 14 }, 1: { h: 46 }, 2: { h: 26 }, 3: { h: 14 } };
  const put = (row: number, column: number, cell: TBookCell) => ((cells[row] ??= {})[column] = cell);
  const right = LEFT + columns.length - 1;
  /** from 열에서 to 열까지 한 칸으로 */
  const wide = (row: number, from: number, to: number, cell: TBookCell) => {
    for (let c = from; c <= to; c += 1) put(row, c, c === from ? cell : { s: cell.s });
    if (to > from) mergeData.push({ startRow: row, endRow: row, startColumn: from, endColumn: to });
  };

  if (stripe) for (let c = LEFT; c <= right; c += 1) put(0, c, { s: { bg: rgb(stripe[Math.max(0, c - right + stripe.length - 1)]) } });
  wide(1, LEFT, right, cellOf(` ${page.title}`, { fs: 20, bl: look.frame === "air" ? 0 : 1, vt: 2, ...title }, 1, place));
  wide(2, LEFT, right, cellOf(`  ${page.sub}`, { fs: 10, vt: 2, ...sub }, 2, place));

  if (figures.length) {
    Object.assign(rowData, { 4: { h: 24 }, 5: { h: 38 }, 6: { h: 14 } });
    figures.forEach(({ label, value, kind = "number" }, i) => {
      const from = LEFT + Math.round((i * columns.length) / figures.length);
      const to = LEFT + Math.round(((i + 1) * columns.length) / figures.length) - 1;
      // 칸 사이에 흰 틈을 둔다
      const gap = { l: { s: THICK, cl: rgb(look.paper) }, r: { s: THICK, cl: rgb(look.paper) } };
      wide(4, from, to, cellOf(label, { ...paint.label, bd: gap }, 4, place));
      wide(5, from, to, cellOf(value, { ...dressed(paint.value, kind), ht: 2, bd: gap }, 5, place));
    });
  }

  rowData[place.head] = { h: 30 };
  columns.forEach(({ label }, i) => put(place.head, LEFT + i, cellOf(label, paint.head, place.head, place)));
  rows.forEach((line, r) => {
    const row = place.first + r;
    rowData[row] = { h: page.tall ?? 26 };
    columns.forEach(({ kind }, i) =>
      put(row, LEFT + i, cellOf(line[i] ?? null, page.rowHead && !i ? paint.first : dressed(paint.body(r), kind), row, place)),
    );
  });
  if (total) {
    const row = place.last + 1;
    rowData[row] = { h: 32 };
    columns.forEach(({ kind }, i) => put(row, LEFT + i, cellOf(total[i] ?? null, dressed(paint.total, i ? kind : "center"), row, place)));
  }

  return {
    ...newSheet(id, page.name, cells),
    mergeData,
    rowData,
    columnData: { 0: { w: MARGIN }, ...Object.fromEntries(columns.map(({ width }, i) => [LEFT + i, { w: width }])) },
    showGridlines: 0,
  };
};

/** 내용에 스타일을 입힌 시트. 편집기와 엑셀이 함께 여는 모양이다. */
export const drawSheet = ({ pages }: TSheetContent, look: TLook): TBook => {
  const sheets = pages.map((page, i) => drawPage(page, look, `sheet-${i + 1}`));
  return { id: "sample", sheetOrder: sheets.map(({ id }) => id), sheets: Object.fromEntries(sheets.map((sheet) => [sheet.id, sheet])), styles: {} };
};
