/** 시트의 차트. 값을 베끼지 않고 칸을 가리키므로, 칸이 바뀌면 차트도 바뀐다. */
import { cellValue, rangeName, TBook, TBookRange, TBookSheet, TBookValue, TChartKind, TChartSource } from "./book";
import { cellText } from "./cellText";

export const CHART_KINDS: TChartKind[] = ["bar", "barSide", "barStacked", "line", "area", "pie", "doughnut"];
/** 계열(원 차트는 조각)의 색. 문서의 내용이라 앱의 테마를 따르지 않고, 엑셀 파일에도 이 색을 적는다. 흰 바탕과 어두운 바탕에서 모두 보인다. */
export const CHART_COLORS = ["#3b7dd8", "#e2803a", "#3fa66b", "#c9a227", "#8a63c9", "#d1557a", "#2f9da8", "#7d8794"];
export const colorAt = (at: number) => CHART_COLORS[at % CHART_COLORS.length];

/** 그리는 계열과 점의 상한. 넘으면 뒤를 그리지 않는다 */
const MAX_SERIES = 30;
const MAX_POINTS = 1000;

export type TChartCell = { value: TBookValue | null; text: string };
export type TChartReader = {
  cell: (row: number, column: number) => TChartCell;
  /** 숨기거나 거른 줄과 열은 엑셀처럼 그리지 않는다 */
  isHiddenRow: (row: number) => boolean;
  isHiddenColumn: (column: number) => boolean;
};
export type TChartData = { categories: string[]; series: { name: string; values: (number | null)[]; color?: string }[] };

const heightOf = ({ startRow, endRow }: TBookRange) => endRow - startRow + 1;
const widthOf = ({ startColumn, endColumn }: TBookRange) => endColumn - startColumn + 1;

/** 첫 열이 수여도 1씩 늘면(번호·학년·연도) 이름으로 본다 */
const isCounting = (values: (number | string | null)[]) => values.length > 1 && values.every((value, i) => typeof value === "number" && Number.isInteger(value) && (!i || value === (values[i - 1] as number) + 1));

/**
 * 표에서 차트가 가리킬 칸을 정한다. 첫 줄과 첫 열이 이름이면 이름으로 쓴다. byRow를 정하지 않으면 적은 쪽이 계열이다.
 * @param look 칸의 값. 날짜는 글로 준다
 */
export const refsOfRange = (range: TBookRange, look: (row: number, column: number) => number | string | null, byRow?: boolean): Required<Pick<TChartSource, "series">> & Pick<TChartSource, "categories"> => {
  const { startRow, startColumn, endRow, endColumn } = range;
  const rows = Array.from({ length: heightOf(range) }, (_, i) => startRow + i);
  const columns = Array.from({ length: widthOf(range) }, (_, i) => startColumn + i);
  const [isTall, isWide] = [rows.length > 1, columns.length > 1];
  const corner = look(startRow, startColumn);
  const isNamed = (values: (number | string | null)[]) => values.some((value) => typeof value === "string") && !values.some((value) => typeof value === "number");
  // 왼쪽 위가 빈 표는 첫 줄과 첫 열이 모두 이름이다
  const isCross = isTall && isWide && corner === null;
  const isHead = isTall && (isCross || isNamed(isWide ? columns.slice(1).map((c) => look(startRow, c)) : [corner]));
  const below = rows.slice(isHead ? 1 : 0).map((r) => look(r, startColumn));
  const isLabel = isWide && (isCross || isNamed(below) || (isHead && isCounting(below)));
  const top = startRow + (isHead ? 1 : 0);
  const left = startColumn + (isLabel ? 1 : 0);
  const across = byRow ?? endColumn - left > endRow - top;
  const row = (r: number, from: number, to: number): TBookRange => ({ startRow: r, endRow: r, startColumn: from, endColumn: to });
  const column = (c: number, from: number, to: number): TBookRange => ({ startRow: from, endRow: to, startColumn: c, endColumn: c });
  if (across) {
    return {
      ...(isHead && { categories: row(startRow, left, endColumn) }),
      series: rows.filter((r) => r >= top).map((r) => ({ ...(isLabel && { name: row(r, startColumn, startColumn) }), values: row(r, left, endColumn) })),
    };
  }
  return {
    ...(isLabel && { categories: column(startColumn, top, endRow) }),
    series: columns.filter((c) => c >= left).map((c) => ({ ...(isHead && { name: row(startRow, c, c) }), values: column(c, top, endRow) })),
  };
};

/** 차트가 가리키는 모든 칸 */
export const refsIn = ({ categories, series }: Pick<TChartSource, "categories" | "series">): TBookRange[] => [
  ...(categories ? [categories] : []),
  ...series.flatMap(({ name, values }) => [...(name && typeof name !== "string" ? [name] : []), values]),
];
/** 그 칸들을 모두 품은 표 */
export const unionOf = (ranges: TBookRange[]): TBookRange | null =>
  ranges.length
    ? {
        startRow: Math.min(...ranges.map((one) => one.startRow)),
        endRow: Math.max(...ranges.map((one) => one.endRow)),
        startColumn: Math.min(...ranges.map((one) => one.startColumn)),
        endColumn: Math.max(...ranges.map((one) => one.endColumn)),
      }
    : null;
export const rangeText = (source: TChartSource) => {
  const range = unionOf(refsIn(source));
  return range ? rangeName(range) : "";
};
export const isByRow = ({ series: [first] }: Pick<TChartSource, "series">) => !!first && heightOf(first.values) === 1 && widthOf(first.values) > 1;

/** 가리키는 칸을 하나씩 바꾼 차트. 없어진 칸이면 null을 준다. 바뀐 것이 없으면 받은 것 그대로 */
export const moveRefs = (source: TChartSource, move: (range: TBookRange) => TBookRange | null): TChartSource => {
  let isChanged = false;
  const moved = (range: TBookRange) => {
    const next = move(range);
    if (!next || rangeName(next) !== rangeName(range)) isChanged = true;
    return next && { startRow: next.startRow, endRow: next.endRow, startColumn: next.startColumn, endColumn: next.endColumn };
  };
  const categories = source.categories && moved(source.categories);
  const series = source.series.flatMap(({ name, values, ...rest }) => {
    const [nextName, nextValues] = [name && typeof name !== "string" ? moved(name) : name, moved(values)];
    return nextValues ? [{ ...rest, ...(nextName && { name: nextName }), values: nextValues }] : [];
  });
  if (!isChanged) return source;
  const { categories: _, ...rest } = source;
  return { ...rest, ...(categories && { categories }), series };
};

/**
 * 줄이나 열(at부터 count개)을 끼운 뒤의 칸들. 첫 칸 앞이면 밀리고, 가운데면 늘어난다.
 * 마지막 칸의 「아래에 추가」는 자료를 이어 적으려는 것이라 함께 늘린다.
 */
export const insertInto = (range: TBookRange, isRow: boolean, at: number, count: number, isAfter: boolean): TBookRange => {
  const [first, last] = isRow ? (["startRow", "endRow"] as const) : (["startColumn", "endColumn"] as const);
  // 이름 한 칸이나 옆으로 놓인 한 줄은 늘리지 않는다
  const isLong = range[last] > range[first];
  if (at <= range[first]) return { ...range, [first]: range[first] + count, [last]: range[last] + count };
  return isLong && at <= range[last] + (isAfter ? 1 : 0) ? { ...range, [last]: range[last] + count } : range;
};

const cellsOf = (range: TBookRange, { cell, isHiddenRow, isHiddenColumn }: TChartReader): TChartCell[] => {
  const found: TChartCell[] = [];
  for (let r = range.startRow; r <= range.endRow && found.length < MAX_POINTS; r += 1) {
    if (isHiddenRow(r)) continue;
    for (let c = range.startColumn; c <= range.endColumn && found.length < MAX_POINTS; c += 1) if (!isHiddenColumn(c)) found.push(cell(r, c));
  }
  return found;
};

export const chartData = ({ categories, series }: Pick<TChartSource, "categories" | "series">, reader: TChartReader): TChartData => {
  const made = series.slice(0, MAX_SERIES).map(({ name, values, color }) => ({
    name: typeof name === "string" ? name : name ? reader.cell(name.startRow, name.startColumn).text : "",
    values: cellsOf(values, reader).map(({ value }) => (typeof value === "number" && Number.isFinite(value) ? value : null)),
    ...(color && { color }),
  }));
  const length = Math.max(0, ...made.map(({ values }) => values.length));
  const names = categories ? cellsOf(categories, reader).map(({ text }) => text) : [];
  return { categories: Array.from({ length }, (_, i) => names[i] ?? (categories ? "" : String(i + 1))), series: made };
};

/** 저장한 책의 시트에서 읽는다 */
export const readerOf = (book: TBook, sheet: TBookSheet): TChartReader => {
  const filtered = new Set(sheet.filter?.cachedFilteredOut);
  return {
    cell: (row, column) => {
      const cell = sheet.cellData[row]?.[column];
      return { value: cellValue(cell), text: cellText(book, cell) };
    },
    isHiddenRow: (row) => !!sheet.rowData[row]?.hd || filtered.has(row),
    isHiddenColumn: (column) => !!sheet.columnData[column]?.hd,
  };
};
/** 저장한 책에 놓인 차트의 자료. 가리키는 시트가 없으면 빈 자료 */
export const chartDataIn = (book: TBook, own: TBookSheet, source: TChartSource): TChartData => {
  const sheet = source.sheet ? book.sheets[source.sheet] : own;
  return sheet ? chartData(source, readerOf(book, sheet)) : { categories: [], series: [] };
};

/** 값 축의 눈금. 0부터 시작하고, 1·2·5의 배수로 다섯 칸쯤 */
export const ticksOf = (values: number[], goal = 5): number[] => {
  const [low, high] = [Math.min(0, ...values), Math.max(0, ...values)];
  const rough = (high - low || 1) / goal;
  const power = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 5, 10].map((n) => n * power).find((one) => one >= rough * 0.999) ?? 10 * power;
  const [from, to] = [Math.floor(low / step + 1e-9), Math.ceil(high / step - 1e-9)];
  return Array.from({ length: Math.max(1, to - from) + 1 }, (_, i) => Number(((from + i) * step).toPrecision(12)));
};
