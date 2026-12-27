/**
 * AI가 적은 시트 명령을 열린 시트에 한다. 명령의 모양은 서버(aiDrafts/skills/sheet/contract.js)가 검사해 보낸다.
 * 시트를 읽고 쓰는 일은 책상(TSheetDesk)이 맡고, 여기서는 무엇을 어디에 쓸지만 정한다. 셈은 시트가 한다.
 */
import type { TLook, TLookId } from "components/samples/looks";
import { sheetRoles } from "components/samples/render/sheet";
import { CELL_TYPE, cellValue, columnIndex, columnName, plainNumber, TBookCell, TBookRange, TBookStyle, TBookValue, WRAP } from "./book";
import { shiftFormula } from "./formula";
import { drawDraftPage, TDraftSheetPage } from "./sheetPage";

export type TSheetOp =
  | { op: "sheet" | "rename"; name: string }
  /** 견본 스타일의 시트 한 장을 지금 시트에 */
  | { op: "page"; page: TDraftSheetPage }
  | { op: "set"; at: string; rows: (TBookValue | null)[][]; look?: "table"; total?: boolean }
  | { op: "fill"; range: string; formula: string }
  | { op: "format"; range: string; bold?: boolean; align?: "left" | "center" | "right"; bg?: string; color?: string; number?: string; border?: boolean; wrap?: boolean }
  | { op: "sort"; range: string; by: { column: string; desc?: boolean }[] }
  | { op: "dedupe"; range: string; by: string[] }
  | { op: "clear" | "merge"; range: string }
  | { op: "freeze"; rows: number; columns: number }
  | { op: "insertRows" | "deleteRows"; at: number; count: number }
  | { op: "insertColumns" | "deleteColumns"; at: string; count: number };

/** dress는 입힐 견본 스타일. 이미 스타일을 입은 책이면 그 스타일이거나 갈아입힐 스타일 */
export type TSheetDraft = { title: string; ops: TSheetOp[]; dress?: TLookId };

/** 넣은 결과. undo는 그 뒤로 고쳤으면 false */
export type TSheetPlaced = {
  /** 값이나 수식을 넣은 칸 */
  count: number;
  /** 그 가운데 값이 있던 칸 */
  changed: number;
  /** 하지 못한 명령(합친 칸이 있는 정렬) */
  kept: number;
  /** 스타일을 갈아입힌 초안이면 바꿀 칸이 있었는가 */
  restyled?: boolean;
  /** 셈이 되지 않는 칸(「F5 #DIV/0!」) */
  errors: string[];
  undo: () => boolean;
};

/** 칸의 지금 값과 수식 */
export type TDeskCell = { cell: TBookCell | null; formula: string };

/** 열린 시트를 다루는 일들. 줄과 칸 번호는 0부터 센다. */
export type TSheetDesk = {
  open: (name: string) => void | Promise<void>;
  /** 지금 시트의 이름을 바꾼다. 그 이름의 다른 시트가 있으면 그대로 둔다 */
  rename: (name: string) => void;
  read: (range: TBookRange) => TDeskCell[][];
  /** 앞 명령이 넣은 수식의 셈이 끝나기를 기다린다. */
  computed: () => Promise<unknown>;
  styleAt: (row: number, column: number) => TBookStyle | null;
  /** 적은 칸만 바꾼다. 적지 않은 속성은 그대로 둔다. */
  write: (cells: { row: number; column: number; cell: TBookCell }[]) => void;
  merges: () => TBookRange[];
  merge: (range: TBookRange) => void | Promise<void>;
  columnWidth: (column: number) => number;
  setColumnWidth: (column: number, width: number) => void;
  setRowHeight: (row: number, height: number) => void;
  hideGridlines: () => void;
  freeze: (rows: number, columns: number) => void;
  insertRows: (at: number, count: number) => void;
  deleteRows: (at: number, count: number) => void;
  insertColumns: (at: number, count: number) => void;
  deleteColumns: (at: number, count: number) => void;
};

const HEAD_STYLE: TBookStyle = { bl: 1, bg: { rgb: "#e8eef7" }, ht: 2, vt: 2 };
const TOTAL_STYLE: TBookStyle = { bl: 1, bg: { rgb: "#f4f6fa" } };
const LINE = { s: 1, cl: { rgb: "#c5cdd8" } };
const BORDER: TBookStyle = { bd: { t: LINE, r: LINE, b: LINE, l: LINE } };
const ALIGN = { left: 1, center: 2, right: 3 };
const WIDTH = { letter: 7.5, pad: 22, max: 320 };

const placeOf = (address: string) => {
  const [, column, row] = /^([A-Z]+)(\d+)$/.exec(address) as RegExpExecArray;
  return { row: Number(row) - 1, column: columnIndex(column) };
};
const rangeOf = (address: string): TBookRange => {
  const [from, to] = address.split(":").map(placeOf);
  return { startRow: from.row, startColumn: from.column, endRow: (to ?? from).row, endColumn: (to ?? from).column };
};
const cellsOf = <T>({ startRow, startColumn, endRow, endColumn }: TBookRange, make: (row: number, column: number) => T): T[] =>
  Array.from({ length: endRow - startRow + 1 }, (_, r) => Array.from({ length: endColumn - startColumn + 1 }, (_unused, c) => make(startRow + r, startColumn + c))).flat();
const crosses = (a: TBookRange, b: TBookRange) =>
  a.startRow <= b.endRow && b.startRow <= a.endRow && a.startColumn <= b.endColumn && b.startColumn <= a.endColumn;

const EMPTY: TBookCell = { v: null, t: null, f: null, si: null, p: null };
const formulaCell = (formula: string): TBookCell => ({ ...EMPTY, f: formula });
const valueCell = (value: TBookValue | null): TBookCell => {
  if (value === null || value === "") return EMPTY;
  if (typeof value === "string" && value.startsWith("=")) return formulaCell(value);
  if (typeof value === "boolean") return { ...EMPTY, v: value ? 1 : 0, t: CELL_TYPE.boolean };
  const number = typeof value === "number" ? value : plainNumber(value);
  return number === null ? { ...EMPTY, v: value, t: CELL_TYPE.string } : { ...EMPTY, v: number, t: CELL_TYPE.number };
};

const textOf = ({ cell, formula }: TDeskCell) => formula || String(cellValue(cell) ?? "");
/** 화면에 필요한 너비(어림). 한글은 두 글자로 센다. */
const widthOf = (text: string) => Math.max(...text.split("\n").map((line) => Array.from(line).reduce((sum, char) => sum + (char.charCodeAt(0) > 0x2e7f ? 2 : 1), 0))) * WIDTH.letter + WIDTH.pad;

type TWritten = { count: number; changed: number };

/** 값과 수식을 놓는다. 모양이 없는 새 칸은 왼쪽 칸의 모양을, 없으면 위 칸의 모양을 따른다. */
const put = (desk: TSheetDesk, range: TBookRange, make: (row: number, column: number) => { value: TBookValue | null; style?: TBookStyle }): TWritten => {
  const before = desk.read(range);
  const written: TWritten = { count: 0, changed: 0 };
  const widths = new Map<number, number>();
  const cells = cellsOf(range, (row, column) => {
    const { value, style } = make(row, column);
    const old = textOf(before[row - range.startRow][column - range.startColumn]);
    const text = String(value ?? "");
    if (text) written.count += 1;
    if (old && old !== text) written.changed += 1;
    const known = style ?? (!text || desk.styleAt(row, column) ? undefined : (column > 0 && desk.styleAt(row, column - 1)) || (row > 0 && desk.styleAt(row - 1, column)) || undefined);
    if (text && !text.startsWith("=")) widths.set(column, Math.max(widths.get(column) ?? 0, widthOf(text)));
    return { row, column, cell: { ...valueCell(value), ...(known && { s: known }) } };
  });
  desk.write(cells);
  // 한 칸짜리 제목은 옆으로 넘쳐 보이므로 넓히지 않는다.
  if (range.endColumn > range.startColumn || range.startColumn > 0) {
    widths.forEach((width, column) => {
      const wanted = Math.min(WIDTH.max, Math.ceil(width));
      if (wanted > desk.columnWidth(column)) desk.setColumnWidth(column, wanted);
    });
  }
  return written;
};

/** 새 표의 칸이 맡은 구실의 모양. 스타일이 없으면 옅은 파란 머리 줄 */
const tableStyle = (worn?: TLook) => {
  if (!worn) return { head: { ...BORDER, ...HEAD_STYLE }, total: { ...BORDER, ...TOTAL_STYLE }, body: () => BORDER };
  const { head, total, even, odd } = sheetRoles(worn);
  return { head, total, body: (row: number) => (row % 2 ? odd : even) };
};

const setRows = (desk: TSheetDesk, { at, rows, look, total }: Extract<TSheetOp, { op: "set" }>, worn?: TLook) => {
  const from = placeOf(at);
  const width = Math.max(...rows.map((row) => row.length));
  const range = { startRow: from.row, startColumn: from.column, endRow: from.row + rows.length - 1, endColumn: from.column + width - 1 };
  const table = tableStyle(worn);
  return put(desk, range, (row, column) => {
    const value = rows[row - from.row][column - from.column] ?? null;
    if (look !== "table") return { value };
    if (row === from.row) return { value, style: table.head };
    return { value, style: total && row === range.endRow ? table.total : table.body(row - from.row - 1) };
  });
};

const setPage = async (desk: TSheetDesk, page: TDraftSheetPage, look: TLook): Promise<TWritten> => {
  const { cellData, mergeData, columnData, rowData } = drawDraftPage(page, look);
  const cells = Object.entries(cellData).flatMap(([row, line]) =>
    Object.entries(line).map(([column, cell]) => ({ row: Number(row), column: Number(column), cell: { ...EMPTY, ...cell } })),
  );
  desk.write(cells);
  for (const range of mergeData) await desk.merge(range);
  Object.entries(columnData).forEach(([column, { w }]) => w && desk.setColumnWidth(Number(column), w));
  Object.entries(rowData).forEach(([row, { h }]) => h && desk.setRowHeight(Number(row), h));
  desk.hideGridlines();
  return { count: cells.filter(({ cell }) => cell.f || (cell.v !== null && cell.v !== "")).length, changed: 0 };
};

const styleOfFormat = ({ bold, align, bg, color, number, border, wrap }: Extract<TSheetOp, { op: "format" }>): TBookStyle => ({
  ...(bold !== undefined && { bl: bold ? 1 : 0 }),
  ...(align && { ht: ALIGN[align] }),
  ...(bg && { bg: { rgb: bg } }),
  ...(color && { cl: { rgb: color } }),
  ...(number && { n: { pattern: number } }),
  ...(border && BORDER),
  ...(wrap && { tb: WRAP }),
});

/** 수, 글, 빈 칸의 차례. 빈 칸은 거꾸로 놓아도 끝에 둔다. */
const compare = (a: TBookValue | null, b: TBookValue | null, desc: boolean) => {
  const [blankA, blankB] = [a, b].map((value) => value === null || value === "");
  if (blankA || blankB) return Number(blankA) - Number(blankB);
  const order =
    typeof a === "number" && typeof b === "number"
      ? a - b
      : typeof a === "number" || typeof b === "number"
        ? typeof a === "number" ? -1 : 1
        : String(a).localeCompare(String(b), "ko", { numeric: true });
  return desc ? -order : order;
};

/** 줄의 내용을 새 차례로 놓는다. 모양은 자리에 남고, 같은 줄을 가리키던 수식은 새 줄을 가리킨다. */
const place = (desk: TSheetDesk, range: TBookRange, rows: { from: number; cells: TDeskCell[] }[]) =>
  desk.write(
    cellsOf(range, (row, column) => {
      const source = rows[row - range.startRow];
      const found = source?.cells[column - range.startColumn];
      if (!found) return { row, column, cell: EMPTY };
      if (found.formula) return { row, column, cell: formulaCell(shiftFormula(found.formula, row - source.from, 0)) };
      const { v = null, t = null, p = null } = found.cell ?? {};
      return { row, column, cell: { ...EMPTY, v, t, p } };
    })
  );

const rowsIn = (desk: TSheetDesk, range: TBookRange) => desk.read(range).map((cells, at) => ({ from: range.startRow + at, cells }));

const sortRows = (desk: TSheetDesk, range: TBookRange, by: { column: string; desc?: boolean }[]) => {
  const keys = by.map(({ column, desc }) => ({ at: columnIndex(column) - range.startColumn, desc: !!desc }));
  const rows = rowsIn(desk, range).sort((a, b) =>
    keys.reduce((order, { at, desc }) => order || compare(cellValue(a.cells[at].cell), cellValue(b.cells[at].cell), desc), 0) || a.from - b.from
  );
  place(desk, range, rows);
};

const dropRepeats = (desk: TSheetDesk, range: TBookRange, by: string[]) => {
  const keys = by.map((column) => columnIndex(column) - range.startColumn);
  const seen = new Set<string>();
  const rows = rowsIn(desk, range).filter(({ cells }) => {
    const texts = cells.map(({ cell }) => String(cellValue(cell) ?? "").trim());
    if (!texts.some(Boolean)) return false;
    const key = JSON.stringify(keys.length ? keys.map((at) => texts[at]) : texts);
    return seen.has(key) ? false : !!seen.add(key);
  });
  place(desk, range, rows);
};

const NOTHING: TWritten = { count: 0, changed: 0 };

/** 명령 하나. 할 수 없으면 null */
const run = async (desk: TSheetDesk, op: TSheetOp, look?: TLook): Promise<TWritten | null> => {
  switch (op.op) {
    case "sheet":
      await desk.open(op.name);
      return NOTHING;
    case "rename":
      desk.rename(op.name);
      return NOTHING;
    case "page":
      return look ? setPage(desk, op.page, look) : null;
    case "set":
      return setRows(desk, op, look);
    case "fill": {
      const range = rangeOf(op.range);
      return put(desk, range, (row, column) => ({ value: shiftFormula(op.formula, row - range.startRow, column - range.startColumn) }));
    }
    case "format": {
      const s = styleOfFormat(op);
      desk.write(cellsOf(rangeOf(op.range), (row, column) => ({ row, column, cell: { s } })));
      return NOTHING;
    }
    case "sort":
    case "dedupe": {
      const range = rangeOf(op.range);
      if (desk.merges().some((merged) => crosses(merged, range))) return null;
      await desk.computed();
      if (op.op === "sort") sortRows(desk, range, op.by);
      else dropRepeats(desk, range, op.by);
      return NOTHING;
    }
    case "clear":
      desk.write(cellsOf(rangeOf(op.range), (row, column) => ({ row, column, cell: EMPTY })));
      return NOTHING;
    case "merge": {
      const range = rangeOf(op.range);
      if (desk.merges().some((merged) => crosses(merged, range))) return null;
      await desk.merge(range);
      return NOTHING;
    }
    case "freeze":
      desk.freeze(op.rows, op.columns);
      return NOTHING;
    case "insertRows":
    case "deleteRows":
      desk[op.op](op.at - 1, op.count);
      return NOTHING;
    default:
      desk[op.op](columnIndex(op.at), op.count);
      return NOTHING;
  }
};

/** 명령을 차례대로 한다. look은 새 쪽과 새 표의 스타일 */
export const runSheetOps = async (desk: TSheetDesk, ops: TSheetOp[], look?: TLook): Promise<Omit<TSheetPlaced, "errors" | "undo">> => {
  const done = { count: 0, changed: 0, kept: 0 };
  for (const op of ops) {
    const written = await run(desk, op, look);
    done.count += written?.count ?? 0;
    done.changed += written?.changed ?? 0;
    if (!written) done.kept += 1;
  }
  return done;
};

/** 명령을 사람이 읽는 한 줄로 쓸 재료: 자리와 내용 */
export const opPlace = (op: TSheetOp): string => {
  if ("range" in op) return op.range;
  if ("name" in op) return op.name;
  if (op.op === "page") return op.page.title;
  if (op.op === "freeze") return "";
  if (op.op === "set") {
    const from = placeOf(op.at);
    const [rows, columns] = [op.rows.length, Math.max(...op.rows.map((row) => row.length))];
    return rows * columns === 1 ? op.at : `${op.at}:${columnName(from.column + columns - 1)}${from.row + rows}`;
  }
  return String(op.at);
};
