/**
 * Alter가 쓴 시트의 쪽(제목·요약 칸·열·줄)을 견본의 스타일로 그린다. 서버(aiDrafts/skills/sheet/pages.js)는 글과 수식만 주고,
 * 칸 너비와 줄 높이는 글의 길이를 보고 여기서 정한다. 표의 자리는 견본(samples/render/sheet.ts)과 같다.
 */
import type { TLook } from "components/samples/looks";
import { sheetHead, drawSheet } from "../samples/render/sheet";
import type { TSheetCell, TSheetColumn, TSheetPage } from "components/samples/types";
import type { TBookSheet, TBookValue } from "./book";

export type TDraftSheetPage = {
  name: string;
  title: string;
  sub: string;
  figures?: { label: string; value: TBookValue | null; kind?: TSheetColumn["kind"] }[];
  columns: Omit<TSheetColumn, "width">[];
  rows: (TBookValue | null)[][];
  total?: (TBookValue | null)[];
  /** 합계 줄 아래 한 줄 더(반 평균) */
  total2?: (TBookValue | null)[];
  rowHead?: boolean;
};

/** 글자 너비 어림(px, 10pt)과 칸의 여백 */
const LETTER = 7.2;
const PAD = 24;
const WIDTH = { min: 56, date: 84, max: 260 };
/** 제목은 20pt라 두 배로 넓다 */
const TITLE_SCALE = 2;
const LINE = 18;
const ROW = { min: 28, pad: 12 };
const FEWEST = 420;

const lengthOf = (text: string) => Array.from(text).reduce((sum, char) => sum + (char.charCodeAt(0) > 0x2e7f ? 1.9 : 1), 0) * LETTER;
const linesOf = (value: unknown) => String(value ?? "").split("\n");
const isFormula = (value: unknown) => typeof value === "string" && value.startsWith("=");
const widthOf = (value: unknown) => (isFormula(value) ? WIDTH.date : Math.max(...linesOf(value).map(lengthOf)) + PAD);

const widthsOf = ({ columns, rows, total = [], total2 = [], title, sub }: TDraftSheetPage): number[] => {
  const wanted = columns.map(({ label }, c) =>
    Math.round(Math.min(WIDTH.max, Math.max(WIDTH.min, widthOf(label), widthOf(total[c]), widthOf(total2[c]), ...rows.map((row) => widthOf(row[c]))))),
  );
  const sum = wanted.reduce((all, width) => all + width, 0);
  const least = Math.max(FEWEST, lengthOf(title) * TITLE_SCALE + PAD, lengthOf(sub) + PAD * 2);
  // 좁은 표는 제목이 잘리지 않을 만큼 고르게 넓힌다
  return sum >= least ? wanted : wanted.map((width) => Math.ceil((width * least) / sum));
};
const heightOf = (row: (TBookValue | null)[], widths: number[]) => {
  const lines = row.map((value, c) => (isFormula(value) ? 1 : linesOf(value).reduce((sum, line) => sum + Math.max(1, Math.ceil(lengthOf(line) / (widths[c] - PAD))), 0)));
  return Math.max(ROW.min, Math.max(...lines) * LINE + ROW.pad);
};

const cellOf = (value: TBookValue | null | undefined): TSheetCell => {
  if (value === null || value === undefined) return null;
  if (typeof value === "string" && isFormula(value)) return { f: value };
  return typeof value === "boolean" ? String(value).toUpperCase() : value;
};

export const drawDraftPage = (page: TDraftSheetPage, look: TLook): TBookSheet => {
  const { columns, rows, total, total2, figures } = page;
  const widths = widthsOf(page);
  const content: TSheetPage = {
    name: page.name,
    title: page.title,
    sub: page.sub,
    rowHead: page.rowHead,
    columns: columns.map((column, c) => ({ ...column, width: widths[c] })),
    rows: rows.map((row) => row.map(cellOf)),
    figures: figures?.map((figure) => ({ ...figure, value: cellOf(figure.value) })),
    total: total?.map(cellOf),
    total2: total2?.map(cellOf),
  };
  const { sheetOrder, sheets } = drawSheet({ pages: [content] }, look);
  const sheet = sheets[sheetOrder[0]];
  const first = sheetHead(content) + 1;
  const heights = Object.fromEntries(rows.map((row, r) => [first + r, { h: heightOf(row, widths) }]));
  return { ...sheet, rowData: { ...sheet.rowData, ...heights } };
};
