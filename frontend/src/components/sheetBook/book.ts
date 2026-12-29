/**
 * 시트 문서 한 권의 모양. 시트 엔진(Univer)이 저장하고 여는 모양의 부분집합이라 그대로 주고받는다.
 * 이 파일의 자료만 xlsx에 적힌다(xlsxWrite.ts). 여기에 없는 것은 저장되지 않으므로 화면에서도 막는다(bookEngine.ts).
 */

export type TBookValue = string | number | boolean;

export type TBookColor = { rgb?: string | null };
export type TBookLine = { s: number; cl?: TBookColor | null };
export type TBookStyle = {
  /** 글꼴, 글자 크기(pt), 굵게, 기울임, 밑줄, 취소선 */
  ff?: string | null;
  fs?: number;
  bl?: number;
  it?: number;
  ul?: { s: number } | null;
  st?: { s: number } | null;
  /** 글자색, 바탕색 */
  cl?: TBookColor | null;
  bg?: TBookColor | null;
  /** 테두리 */
  bd?: { t?: TBookLine | null; r?: TBookLine | null; b?: TBookLine | null; l?: TBookLine | null } | null;
  /** 가로 1 왼쪽·2 가운데·3 오른쪽, 세로 1 위·2 가운데·3 아래, 줄바꿈 3이면 칸 안에서 줄을 바꾼다 */
  ht?: number | null;
  vt?: number | null;
  tb?: number | null;
  /** 표시 형식(엑셀과 같은 글) */
  n?: { pattern: string } | null;
};

/** 칸 값의 종류 */
export const CELL_TYPE = { string: 1, number: 2, boolean: 3, forcedString: 4 } as const;
export const WRAP = 3;

/** 칸을 누르면 갈 곳: 주소, 또는 이 책의 시트(id)와 칸 */
export type TBookLink = { url: string } | { sheet: string; cell?: string };

export type TBookCell = {
  v?: TBookValue | null;
  t?: number | null;
  /** 「=」로 시작하는 수식 */
  f?: string | null;
  /** 같은 수식을 나눠 쓰는 칸의 묶음 번호(엔진이 붙인다) */
  si?: string | null;
  /** 여러 줄·꾸밈이 있는 글 */
  p?: { body?: { dataStream?: string } } | null;
  /** 서식. 글이면 book.styles의 열쇠 */
  s?: string | TBookStyle | null;
  /** 엔진이 칸과 함께 옮기고 되돌리는 덧붙인 자료 */
  custom?: { link?: TBookLink | null } | null;
};

export type TBookRange = { startRow: number; endRow: number; startColumn: number; endColumn: number };

/** 거르기. 엔진의 필터 자료(IAutoFilter)와 같은 모양이다 */
export type TBookFilterColumn = {
  /** 시트의 열 번호(거르는 칸에서 몇 번째가 아니다) */
  colId: number;
  /** 보일 값들 */
  filters?: { blank?: true; filters?: string[] };
  /** 조건 하나나 둘. operator가 없으면 같다(「*」는 아무 글) */
  customFilters?: { and?: 1; customFilters: { val: string | number; operator?: string }[] };
};
export type TBookFilter = {
  ref: TBookRange;
  filterColumns?: TBookFilterColumn[];
  /** 걸러져 보이지 않는 줄 */
  cachedFilteredOut?: number[];
};

/** 조건에 맞는 칸에 입힐 모양 */
export type TConditionStyle = Pick<TBookStyle, "bl" | "it" | "ul" | "st" | "cl" | "bg">;
export type TCompare =
  | "greaterThan" | "greaterThanOrEqual" | "lessThan" | "lessThanOrEqual" | "equal" | "notEqual" | "between" | "notBetween";
export type TConditionRule =
  | { type: "highlightCell"; subType: "number"; operator: TCompare; value: number | [number, number]; style: TConditionStyle }
  | {
      type: "highlightCell";
      subType: "text";
      operator: "containsText" | "notContainsText" | "beginsWith" | "endsWith" | "equal" | "notEqual";
      value: string;
      style: TConditionStyle;
    }
  | { type: "highlightCell"; subType: "duplicateValues" | "uniqueValues"; style: TConditionStyle }
  | { type: "highlightCell"; subType: "rank"; value: number; isBottom: boolean; isPercent: boolean; style: TConditionStyle }
  | { type: "highlightCell"; subType: "average"; operator: "greaterThan" | "greaterThanOrEqual" | "lessThan" | "lessThanOrEqual"; style: TConditionStyle }
  | { type: "highlightCell"; subType: "formula"; value: string; style: TConditionStyle }
  | { type: "colorScale"; config: { index: number; color: string; value: { type: "min" | "max" | "num" | "percent" | "percentile"; value?: number } }[] };
/** 조건부 색 하나. 엔진의 자료(IConditionFormattingRule)와 같은 모양이다 */
export type TBookCondition = { cfId: string; ranges: TBookRange[]; stopIfTrue: boolean; rule: TConditionRule };

export type TValidationType = "list" | "whole" | "decimal" | "date" | "time" | "textLength" | "custom";
/**
 * 칸에 적을 수 있는 것. 엔진의 자료(IDataValidationRule)와 같은 모양이다.
 * formula1은 목록이면 「가,나,다」, 칸이나 셈을 가리키면 「=」로 시작한다. 날짜는 엑셀의 날수다.
 */
export type TBookValidation = {
  uid: string;
  ranges: TBookRange[];
  type: TValidationType;
  operator?: TCompare;
  formula1?: string;
  formula2?: string;
  allowBlank?: boolean;
  /** 맞지 않을 때: 0 알리기만, 1 막기, 2 경고 */
  errorStyle?: number;
  showErrorMessage?: boolean;
  errorTitle?: string;
  error?: string;
  showInputMessage?: boolean;
  promptTitle?: string;
  prompt?: string;
};

/** 칸에 붙인 메모 */
export type TBookNote = { row: number; column: number; text: string };

/** 시트 위에 놓은 그림. 왼쪽 위 칸과 그 칸에서 벗어난 거리(px)로 자리를 적는다 */
export type TBookPicture = {
  id: string;
  /** data: 주소 */
  src: string;
  row: number;
  column: number;
  x: number;
  y: number;
  width: number;
  height: number;
  /** 돌린 각도(도) */
  angle?: number;
};

/** 세로 막대, 가로 막대, 쌓은 막대, 꺾은선, 영역, 원, 도넛 */
export type TChartKind = "bar" | "barSide" | "barStacked" | "line" | "area" | "pie" | "doughnut";
/** 이름은 칸이나 적은 글, 색은 파일에 적혀 있던 것 */
export type TChartSeries = { name?: string | TBookRange; values: TBookRange; color?: string };
/** 차트가 그리는 것. sheet는 자료가 있는 시트(없으면 차트가 놓인 시트) */
export type TChartSource = { kind: TChartKind; title: string; sheet?: string; categories?: TBookRange; series: TChartSeries[] };
/** 시트 위에 놓은 차트. 자리는 그림과 같다 */
export type TBookChart = TChartSource & Pick<TBookPicture, "id" | "row" | "column" | "x" | "y" | "width" | "height">;

/** 인쇄할 때의 모양 */
export type TBookPrint = {
  landscape?: boolean;
  /** 모든 열을 한 쪽의 너비에 */
  fit?: boolean;
  /** 칸 선을 인쇄하는가. 정하지 않았으면 화면의 눈금선을 따른다(printsLines) */
  lines?: boolean;
  /** 쪽마다 되풀이할 위의 줄 수 */
  head?: number;
};

export type TBookSheet = {
  id: string;
  name: string;
  hidden?: number;
  rowCount: number;
  columnCount: number;
  defaultRowHeight: number;
  defaultColumnWidth: number;
  cellData: Record<number, Record<number, TBookCell>>;
  mergeData: TBookRange[];
  rowData: Record<number, { h?: number; hd?: number }>;
  columnData: Record<number, { w?: number; hd?: number }>;
  freeze?: { xSplit: number; ySplit: number; startRow: number; startColumn: number };
  showGridlines?: number;
  filter?: TBookFilter | null;
  /** 조건부 색. 앞에 있는 것이 먼저다 */
  conditions?: TBookCondition[];
  validations?: TBookValidation[];
  notes?: TBookNote[];
  pictures?: TBookPicture[];
  charts?: TBookChart[];
  print?: TBookPrint;
};

export type TBook = {
  id: string;
  sheetOrder: string[];
  sheets: Record<string, TBookSheet>;
  styles: Record<string, TBookStyle | null>;
};

export const ROW_HEIGHT = 24;
export const COLUMN_WIDTH = 88;
const MIN_ROWS = 100;
const MIN_COLUMNS = 20;

export const columnName = (index: number): string => {
  let name = "";
  for (let n = index + 1; n > 0; n = Math.floor((n - 1) / 26)) name = String.fromCharCode(65 + ((n - 1) % 26)) + name;
  return name;
};

export const columnIndex = (name: string): number =>
  name.toUpperCase().split("").reduce((sum, letter) => sum * 26 + letter.charCodeAt(0) - 64, 0) - 1;

/** 「B2:D9」 */
export const rangeName = ({ startRow, startColumn, endRow, endColumn }: TBookRange): string => {
  const [from, to] = [`${columnName(startColumn)}${startRow + 1}`, `${columnName(endColumn)}${endRow + 1}`];
  return from === to ? from : `${from}:${to}`;
};

export const rangeOfName = (name: string): TBookRange | null => {
  const match = /^\$?([A-Z]+)\$?(\d+)(?::\$?([A-Z]+)\$?(\d+))?$/i.exec(name.trim());
  if (!match) return null;
  const [, column, row, lastColumn = column, lastRow = row] = match;
  return { startRow: Number(row) - 1, startColumn: columnIndex(column), endRow: Number(lastRow) - 1, endColumn: columnIndex(lastColumn) };
};

export const newSheet = (id: string, name: string, cells: TBookSheet["cellData"] = {}): TBookSheet => {
  const used = usedSize({ cellData: cells, mergeData: [] });
  return {
    id,
    name,
    rowCount: Math.max(MIN_ROWS, used.rows + 20),
    columnCount: Math.max(MIN_COLUMNS, used.columns + 5),
    defaultRowHeight: ROW_HEIGHT,
    defaultColumnWidth: COLUMN_WIDTH,
    cellData: cells,
    mergeData: [],
    rowData: {},
    columnData: {},
  };
};

/** 칸의 글자. 수식 칸은 계산한 값이다. */
export const cellValue = (cell: TBookCell | null | undefined): TBookValue | null => {
  if (!cell) return null;
  const rich = cell.p?.body?.dataStream;
  if (rich) return rich.replace(/\r\n$/, "").replace(/\r/g, "\n");
  return cell.v === undefined ? null : cell.v;
};

const isFilled = (cell: TBookCell | null | undefined) => {
  const value = cellValue(cell);
  return !!cell?.f || (value !== null && value !== "");
};

/** from 칸에서 offset(px)만큼 간 곳의 칸과, 그 칸 안에서의 거리 */
export const walkCells = (from: number, offset: number, sizeOf: (at: number) => number): [at: number, rest: number] => {
  let [at, rest] = [from, offset];
  for (let size = sizeOf(at); rest > size && at - from < 2000; size = sizeOf(at)) {
    rest -= size;
    at += 1;
  }
  return [at, rest];
};
type TGridSizes = Pick<TBookSheet, "rowData" | "columnData" | "defaultRowHeight" | "defaultColumnWidth">;
export const rowSize = ({ rowData, defaultRowHeight }: TGridSizes, r: number) => (rowData[r]?.hd ? 0 : rowData[r]?.h ?? defaultRowHeight);
export const columnSize = ({ columnData, defaultColumnWidth }: TGridSizes, c: number) => (columnData[c]?.hd ? 0 : columnData[c]?.w ?? defaultColumnWidth);

/** 칸 선까지 인쇄하는 시트인가 */
export const printsLines = ({ print, showGridlines }: Pick<TBookSheet, "print" | "showGridlines">) => print?.lines ?? showGridlines !== 0;

/** 값·메모·그림·차트가 있는 칸과 합친 칸이 차지하는 크기 */
export const usedSize = (sheet: Pick<TBookSheet, "cellData" | "mergeData" | "notes" | "pictures" | "charts">): { rows: number; columns: number } => {
  let [rows, columns] = [0, 0];
  for (const one of [...(sheet.notes ?? []), ...(sheet.pictures ?? []), ...(sheet.charts ?? [])]) {
    rows = Math.max(rows, one.row + 1);
    columns = Math.max(columns, one.column + 1);
  }
  for (const [r, line] of Object.entries(sheet.cellData)) {
    for (const [c, cell] of Object.entries(line || {})) {
      if (!isFilled(cell)) continue;
      rows = Math.max(rows, Number(r) + 1);
      columns = Math.max(columns, Number(c) + 1);
    }
  }
  if (!rows) return { rows, columns };
  for (const range of sheet.mergeData || []) {
    if (!isFilled(sheet.cellData[range.startRow]?.[range.startColumn])) continue;
    rows = Math.max(rows, range.endRow + 1);
    columns = Math.max(columns, range.endColumn + 1);
  }
  return { rows, columns };
};

/** 그림과 차트가 덮는 칸까지 더한 크기 */
export const shownSize = (sheet: TBookSheet): { rows: number; columns: number } =>
  [...(sheet.pictures ?? []), ...(sheet.charts ?? [])].reduce(
    ({ rows, columns }, { row, column, x, y, width, height }) => ({
      rows: Math.max(rows, walkCells(row, y + height, (r) => rowSize(sheet, r))[0] + 1),
      columns: Math.max(columns, walkCells(column, x + width, (c) => columnSize(sheet, c))[0] + 1),
    }),
    usedSize(sheet),
  );

export const styleOf = (book: Pick<TBook, "styles">, cell: TBookCell | null | undefined): TBookStyle | null => {
  if (!cell?.s) return null;
  return typeof cell.s === "string" ? book.styles[cell.s] || null : cell.s;
};

export const sheetsOf = (book: TBook): TBookSheet[] => book.sheetOrder.map((id) => book.sheets[id]).filter(Boolean);

export const isBlankBook = (book: TBook): boolean => sheetsOf(book).every((sheet) => !usedSize(sheet).rows);

/** 글 표 여러 장으로 새 책을 만든다. 표마다 시트 하나. 숫자로 읽히는 칸은 숫자로 넣는다. */
export const bookOfTables = (tables: { name: string; rows: string[][] }[], fallbackName: string): TBook => {
  const source = tables.length ? tables : [{ name: fallbackName, rows: [] }];
  const sheets = source.map(({ name, rows }, i) => {
    const cells: TBookSheet["cellData"] = {};
    rows.forEach((line, r) =>
      line.forEach((text, c) => {
        if (text === "") return;
        const number = plainNumber(text);
        (cells[r] = cells[r] || {})[c] = number === null ? { v: text, t: CELL_TYPE.string } : { v: number, t: CELL_TYPE.number };
      })
    );
    return newSheet(`s${i + 1}`, name, cells);
  });
  return {
    id: "book",
    sheetOrder: sheets.map((sheet) => sheet.id),
    sheets: Object.fromEntries(sheets.map((sheet) => [sheet.id, sheet])),
    styles: {},
  };
};

/** 숫자로 넣을 글. 앞자리 0(학번·전화번호)이나 아주 긴 수는 글자로 둔다. */
export const plainNumber = (text: string): number | null => {
  const trimmed = text.trim();
  if (!/^-?(\d{1,3}(,\d{3})+|\d+)(\.\d+)?$/.test(trimmed) || /^-?0\d/.test(trimmed)) return null;
  if (trimmed.replace(/\D/g, "").length > 15) return null;
  return Number(trimmed.replace(/,/g, ""));
};
