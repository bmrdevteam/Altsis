/**
 * 시트 문서 ↔ 엔진(Univer)의 책. 엔진은 필터·조건부 색·입력 제한·메모·그림을 시트가 아니라 딸린 자료(resources)로 주고받고,
 * 모르는 것은 버리므로 인쇄 모양은 시트의 덧붙인 자료(custom)에 넣어 둔다.
 */
import { columnSize, rowSize, TBook, TBookCondition, TBookFilter, TBookNote, TBookPicture, TBookPrint, TBookSheet, TBookValidation, walkCells } from "./book";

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
/** 고르는 목록을 엑셀처럼 화살표로만 보인다 */
export const ARROW = 1;
/** 엔진의 그림 종류: 그림, 담는 방법: 내용째로 */
const IMAGE = 0;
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
export const engineImage = (unitId: string, subUnitId: string, { id, src, row, column, x, y, width, height, angle = 0 }: TBookPicture, sizes: TSizes) => {
  const [toRow, rowOffset] = walkCells(row, y + height, sizes.row);
  const [toColumn, columnOffset] = walkCells(column, x + width, sizes.column);
  const place = { from: { row, rowOffset: y, column, columnOffset: x }, to: { row: toRow, rowOffset, column: toColumn, columnOffset }, angle };
  const transform = { left: HEAD.width + span(sizes.column, 0, column) + x, top: HEAD.height + span(sizes.row, 0, row) + y, width, height, angle };
  return { unitId, subUnitId, drawingId: id, drawingType: IMAGE, imageSourceType: INSIDE, source: src, sheetTransform: place, axisAlignSheetTransform: place, transform };
};

const bookPicture = ({ drawingId, source, sheetTransform: { from, to }, transform }: TEngineImage, sizes: TSizes): TBookPicture => {
  const width = transform?.width ?? span(sizes.column, from.column, to.column) + to.columnOffset - from.columnOffset;
  const height = transform?.height ?? span(sizes.row, from.row, to.row) + to.rowOffset - from.rowOffset;
  const angle = Math.round(transform?.angle ?? 0);
  return { id: drawingId, src: source, row: from.row, column: from.column, x: from.columnOffset, y: from.rowOffset, width, height, ...(angle && { angle }) };
};

const indexed = <T extends { row: number; col: number }>(items: T[]) => {
  const rows: Record<number, Record<number, T>> = {};
  for (const item of items) (rows[item.row] = rows[item.row] || {})[item.col] = item;
  return rows;
};

/** 엔진에 줄 책. 엔진이 받은 것을 그 자리에서 고치므로 사본을 준다. */
export const engineBook = (book: TBook): TEngineBook => {
  const copy = JSON.parse(JSON.stringify(book)) as TEngineBook;
  const take = <K extends "filter" | "conditions" | "validations" | "notes" | "pictures">(name: string, key: K, turn: (value: NonNullable<TBookSheet[K]>, sheet: TBookSheet) => unknown = (value) => value): TResource => {
    const found: Record<string, unknown> = {};
    for (const [id, sheet] of Object.entries(copy.sheets)) {
      if (sheet[key]) found[id] = turn(sheet[key] as NonNullable<TBookSheet[K]>, sheet);
      delete sheet[key];
    }
    return { name, data: JSON.stringify(found) };
  };
  copy.resources = [
    take(FILTERS, "filter"),
    take(CONDITIONS, "conditions"),
    take(VALIDATIONS, "validations", (rules) => rules.map((rule) => ({ ...rule, renderMode: ARROW }))),
    take(NOTES, "notes", (notes) => indexed(notes.map(engineNote))),
    take(DRAWINGS, "pictures", (pictures, sheet) => ({
      data: Object.fromEntries(pictures.map((one) => [one.id, engineImage(book.id, sheet.id, one, sizesOf(sheet))])),
      order: pictures.map(({ id }) => id),
    })),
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

type TDrawings = { data?: Record<string, TEngineImage>; order?: string[] };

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
    const pictures = (order ?? Object.keys(data)).flatMap((one) => (data[one]?.drawingType === IMAGE && data[one].sheetTransform ? bookPicture(data[one], sizesOf(sheet)) : []));
    if (pictures.length) sheet.pictures = pictures;
    // 끈 것은 적지 않는다. 칸 선만은 정하지 않은 것과 끈 것이 다르다
    const print = Object.fromEntries(Object.entries(sheet.custom?.print ?? {}).filter(([key, value]) => value || key === "lines"));
    if (Object.keys(print).length) sheet.print = print;
    delete sheet.custom;
  }
  return { id: saved.id, sheetOrder: saved.sheetOrder, sheets: saved.sheets, styles: saved.styles };
};
