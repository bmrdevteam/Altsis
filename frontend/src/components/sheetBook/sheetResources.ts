/**
 * 시트 문서 ↔ 엔진(Univer)의 책. 엔진은 필터·조건부 색·입력 제한·메모·그림·차트를 시트가 아니라 딸린 자료(resources)로 주고받고,
 * 모르는 것은 버리므로 인쇄 모양은 시트의 덧붙인 자료(custom)에 넣어 둔다.
 */
import { columnSize, rowSize, TBook, TBookChart, TBookCondition, TBookFilter, TBookNote, TBookPicture, TBookPrint, TBookSheet, TBookValidation, TChartSource, walkCells } from "./book";

export type TResource = { name: string; data: string };
type TCustom = { print?: TBookPrint };
export type TEngineBook = TBook & { resources?: TResource[]; sheets: Record<string, TBookSheet & { custom?: TCustom | null }> };

const FILTERS = "SHEET_FILTER_PLUGIN";
const CONDITIONS = "SHEET_CONDITIONAL_FORMATTING_PLUGIN";
const VALIDATIONS = "SHEET_DATA_VALIDATION_PLUGIN";
const NOTES = "SHEET_NOTE_PLUGIN";
const DRAWINGS = "SHEET_DRAWING_PLUGIN";

export const NOTE_SIZE = { width: 200, height: 90 };
type TEngineNote = { id: string; row: number; col: number; note: string; width: number; height: number };
export const engineNote = ({ row, column, text }: TBookNote): TEngineNote => ({ id: `${row}-${column}`, row, col: column, note: text, ...NOTE_SIZE });

type TSpot = { row: number; rowOffset: number; column: number; columnOffset: number };
export type TEngineImage = {
  drawingId: string;
  drawingType: number;
  source: string;
  sheetTransform: { from: TSpot; to: TSpot; angle?: number };
  transform?: { width?: number; height?: number; angle?: number } | null;
};
type TChartFace = TChartSource & { disablePopup?: boolean };
/** 엔진의 떠 있는 칸으로 놓은 차트. data가 차트의 내용이다 */
export type TEngineChart = Omit<TEngineImage, "source"> & { componentKey: string; data: TChartFace };
/** 고르는 목록을 엑셀처럼 화살표로만 보인다 */
export const ARROW = 1;
/** 엔진의 그림 종류: 그림, 담는 방법: 내용째로 */
const IMAGE = 0;
const FLOATING = 8;
export const CHART_FACE = "altsis-chart";
export const isChartDrawing = (one: unknown): one is TEngineChart => {
  const { drawingType, componentKey } = (one ?? {}) as Partial<TEngineChart>;
  return drawingType === FLOATING && componentKey === CHART_FACE;
};
const INSIDE = "BASE64";

/** 줄 번호와 열 이름이 차지하는 크기(엔진의 기본값) */
const HEAD = { width: 46, height: 20 };

/** 줄과 열의 크기(px) */
export type TSizes = { row: (at: number) => number; column: (at: number) => number };
const sizesOf = (sheet: TBookSheet): TSizes => ({ row: (r) => rowSize(sheet, r), column: (c) => columnSize(sheet, c) });
const span = (size: (at: number) => number, from: number, to: number) => {
  let sum = 0;
  for (let at = from; at < to; at += 1) sum += size(at);
  return sum;
};

/** 엔진은 그림을 두 칸 사이로 놓고, 시트의 왼쪽 위에서 잰 자리도 함께 적는다 */
const enginePlace = ({ row, column, x, y, width, height, angle = 0 }: Omit<TBookPicture, "id" | "src">, sizes: TSizes) => {
  const [toRow, rowOffset] = walkCells(row, y + height, sizes.row);
  const [toColumn, columnOffset] = walkCells(column, x + width, sizes.column);
  const place = { from: { row, rowOffset: y, column, columnOffset: x }, to: { row: toRow, rowOffset, column: toColumn, columnOffset }, angle };
  const transform = { left: HEAD.width + span(sizes.column, 0, column) + x, top: HEAD.height + span(sizes.row, 0, row) + y, width, height, angle };
  return { sheetTransform: place, axisAlignSheetTransform: place, transform };
};
export const engineImage = (unitId: string, subUnitId: string, picture: TBookPicture, sizes: TSizes) => ({
  unitId,
  subUnitId,
  drawingId: picture.id,
  drawingType: IMAGE,
  imageSourceType: INSIDE,
  source: picture.src,
  ...enginePlace(picture, sizes),
});
/** 엔진이 떠 있는 칸 옆에 띄우는 그림 메뉴(원래 크기)는 차트에 맞지 않아 끈다. 하는 일은 도구 줄의 「차트」 탭에 있다 */
export const faceData = (source: TChartSource): TChartFace => ({ ...source, disablePopup: true });
export const sourceOf = ({ disablePopup, ...source }: TChartFace): TChartSource => source;
export const engineChart = (unitId: string, subUnitId: string, { id, row, column, x, y, width, height, ...data }: TBookChart, sizes: TSizes) => ({
  unitId,
  subUnitId,
  drawingId: id,
  drawingType: FLOATING,
  componentKey: CHART_FACE,
  allowTransform: true,
  data: faceData(data),
  ...enginePlace({ row, column, x, y, width, height }, sizes),
});

const bookPlace = ({ sheetTransform: { from, to }, transform }: Pick<TEngineImage, "sheetTransform" | "transform">, sizes: TSizes) => {
  const width = transform?.width ?? span(sizes.column, from.column, to.column) + to.columnOffset - from.columnOffset;
  const height = transform?.height ?? span(sizes.row, from.row, to.row) + to.rowOffset - from.rowOffset;
  return { row: from.row, column: from.column, x: from.columnOffset, y: from.rowOffset, width, height };
};
const bookPicture = (drawing: TEngineImage, sizes: TSizes): TBookPicture => {
  const angle = Math.round(drawing.transform?.angle ?? 0);
  return { id: drawing.drawingId, src: drawing.source, ...bookPlace(drawing, sizes), ...(angle && { angle }) };
};
const bookChart = (drawing: TEngineChart, sizes: TSizes): TBookChart => ({ id: drawing.drawingId, ...sourceOf(drawing.data), ...bookPlace(drawing, sizes) });

const indexed = <T extends { row: number; col: number }>(items: T[]) => {
  const rows: Record<number, Record<number, T>> = {};
  for (const item of items) (rows[item.row] = rows[item.row] || {})[item.col] = item;
  return rows;
};

/** 엔진에 줄 책. 엔진이 받은 것을 그 자리에서 고치므로 사본을 준다. */
export const engineBook = (book: TBook): TEngineBook => {
  const copy = JSON.parse(JSON.stringify(book)) as TEngineBook;
  const take = <K extends "filter" | "conditions" | "validations" | "notes">(name: string, key: K, turn: (value: NonNullable<TBookSheet[K]>, sheet: TBookSheet) => unknown = (value) => value): TResource => {
    const found: Record<string, unknown> = {};
    for (const [id, sheet] of Object.entries(copy.sheets)) {
      if (sheet[key]) found[id] = turn(sheet[key] as NonNullable<TBookSheet[K]>, sheet);
      delete sheet[key];
    }
    return { name, data: JSON.stringify(found) };
  };
  const drawings = (): TResource => {
    const found: Record<string, unknown> = {};
    for (const [id, sheet] of Object.entries(copy.sheets)) {
      const sizes = sizesOf(sheet);
      const placed = [...(sheet.pictures ?? []).map((one) => engineImage(book.id, id, one, sizes)), ...(sheet.charts ?? []).map((one) => engineChart(book.id, id, one, sizes))];
      if (placed.length) found[id] = { data: Object.fromEntries(placed.map((one) => [one.drawingId, one])), order: placed.map(({ drawingId }) => drawingId) };
      delete sheet.pictures;
      delete sheet.charts;
    }
    return { name: DRAWINGS, data: JSON.stringify(found) };
  };
  copy.resources = [
    take(FILTERS, "filter"),
    take(CONDITIONS, "conditions"),
    take(VALIDATIONS, "validations", (rules) => rules.map((rule) => ({ ...rule, renderMode: ARROW }))),
    take(NOTES, "notes", (notes) => indexed(notes.map(engineNote))),
    drawings(),
  ];
  for (const sheet of Object.values(copy.sheets)) {
    if (sheet.print) sheet.custom = { print: sheet.print };
    delete sheet.print;
  }
  return copy;
};

/** 색으로 거른 것은 파일에 적지 않는다. 까닭 없이 숨은 줄이 남지 않게 필터 단추만 두고 모두 보인다. */
const keptFilter = (filter: TBookFilter): TBookFilter =>
  filter.filterColumns?.some(({ filters, customFilters }) => !filters && !customFilters) ? { ref: filter.ref } : filter;

type TDrawings = { data?: Record<string, TEngineImage | TEngineChart>; order?: string[] };

/** 엔진이 저장한 책에서 딸린 자료를 시트로 옮긴다 */
export const bookOfEngine = (saved: TEngineBook): TBook => {
  const of = <T>(name: string): Record<string, T | undefined> => {
    const data = saved.resources?.find((one) => one.name === name)?.data;
    return data ? JSON.parse(data) : {};
  };
  const [filters, conditions, validations] = [of<TBookFilter>(FILTERS), of<TBookCondition[]>(CONDITIONS), of<(TBookValidation & { renderMode?: number })[]>(VALIDATIONS)];
  const [notes, drawings] = [of<Record<string, Record<string, TEngineNote>>>(NOTES), of<TDrawings>(DRAWINGS)];
  for (const [id, sheet] of Object.entries(saved.sheets)) {
    const filter = filters[id];
    if (filter) sheet.filter = keptFilter(filter);
    if (conditions[id]?.length) sheet.conditions = conditions[id];
    if (validations[id]?.length) sheet.validations = validations[id]!.map(({ renderMode, ...rule }) => rule);
    const written = Object.values(notes[id] ?? {}).flatMap((line) => Object.values(line)).filter(({ note }) => note.trim());
    if (written.length) sheet.notes = written.map(({ row, col, note }) => ({ row, column: col, text: note }));
    const { data = {}, order }: TDrawings = drawings[id] ?? {};
    const placed = (order ?? Object.keys(data)).map((one) => data[one]).filter((one) => one?.sheetTransform);
    const pictures = placed.flatMap((one) => (one.drawingType === IMAGE ? bookPicture(one as TEngineImage, sizesOf(sheet)) : []));
    if (pictures.length) sheet.pictures = pictures;
    const charts = placed.flatMap((one) => (isChartDrawing(one) ? bookChart(one, sizesOf(sheet)) : []));
    if (charts.length) sheet.charts = charts;
    // 끈 것은 적지 않는다. 칸 선만은 정하지 않은 것과 끈 것이 다르다
    const print = Object.fromEntries(Object.entries(sheet.custom?.print ?? {}).filter(([key, value]) => value || key === "lines"));
    if (Object.keys(print).length) sheet.print = print;
    delete sheet.custom;
  }
  return { id: saved.id, sheetOrder: saved.sheetOrder, sheets: saved.sheets, styles: saved.styles };
};
