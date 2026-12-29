/** 시트의 왼쪽 위를 작은 그림으로. 종이에 그린 모습이라 화면 색(밝게·어둡게)과 상관없이 흰 바탕이다. */
import { CELL_TYPE, cellValue, styleOf, TBook, TBookSheet } from "components/sheetBook/book";

const SCALE = 0.55;
const FONT_PX = 11;
const PADDING = 3;

/** 앞에서부터 자리를 매긴다. 숨긴 줄은 빼고 끝을 넘으면 멈춘다. */
const tracks = (end: number, sizeOf: (index: number) => number) => {
  const result: { index: number; at: number; size: number }[] = [];
  for (let index = 0, at = 0; at < end && index < 200; index += 1) {
    const size = sizeOf(index) * SCALE;
    if (size > 0) result.push({ index, at, size });
    at += size;
  }
  return result;
};

export const drawSheet = (context: CanvasRenderingContext2D, book: TBook, sheet: TBookSheet, { width, height }: { width: number; height: number }) => {
  const columns = tracks(width, (c) => (sheet.columnData[c]?.hd ? 0 : sheet.columnData[c]?.w || sheet.defaultColumnWidth));
  const rows = tracks(height, (r) => (sheet.rowData[r]?.hd ? 0 : sheet.rowData[r]?.h || sheet.defaultRowHeight));
  const each = (draw: (box: { x: number; y: number; w: number; h: number }, row: number, column: number) => void) =>
    rows.forEach((row) => columns.forEach((column) => draw({ x: column.at, y: row.at, w: column.size, h: row.size }, row.index, column.index)));

  /** 합친 칸의 글은 합친 자리 전체에 놓는다. */
  const span = (list: typeof rows, from: number, to: number) => list.filter(({ index }) => index >= from && index <= to).reduce((sum, { size }) => sum + size, 0);
  const merged = new Map(sheet.mergeData.map((range) => [`${range.startRow}:${range.startColumn}`, range]));

  context.textBaseline = "middle";
  each(({ x, y, w, h }, r, c) => {
    const back = styleOf(book, sheet.cellData[r]?.[c])?.bg?.rgb;
    if (back) {
      context.fillStyle = back;
      context.fillRect(x, y, w, h);
    }
    context.strokeStyle = "rgba(0, 0, 0, 0.12)";
    context.strokeRect(Math.round(x) + 0.5, Math.round(y) + 0.5, w, h);
  });
  each((box, r, c) => {
    const { x, y } = box;
    const range = merged.get(`${r}:${c}`);
    const w = range ? span(columns, range.startColumn, range.endColumn) : box.w;
    const h = range ? span(rows, range.startRow, range.endRow) : box.h;
    const cell = sheet.cellData[r]?.[c];
    const value = cell ? cellValue(cell) : null;
    if (value === null || value === "") return;
    const own = styleOf(book, cell);
    const isRight = own?.ht === 3 || (!own?.ht && cell?.t === CELL_TYPE.number);
    const isCenter = own?.ht === 2;
    context.save();
    context.beginPath();
    context.rect(x, y, w, h);
    context.clip();
    context.fillStyle = own?.cl?.rgb || "black";
    context.font = `${own?.bl ? "700 " : ""}${Math.max(6, ((own?.fs || FONT_PX) * 4 * SCALE) / 3)}px sans-serif`;
    context.textAlign = isCenter ? "center" : isRight ? "right" : "left";
    context.fillText(String(value).slice(0, 60), isCenter ? x + w / 2 : isRight ? x + w - PADDING : x + PADDING, y + h / 2);
    context.restore();
  });
};
