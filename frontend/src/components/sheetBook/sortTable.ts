/** 정렬할 자리 정하기. 엔진 없이 셈한다. */
import type { TBookRange, TBookValue } from "./book";

export type TSortCell = { value: TBookValue | null; bold: boolean; fill: string | null };

const isText = ({ value }: TSortCell) => typeof value === "string" && value !== "";
const isEmpty = ({ value }: TSortCell) => value === null || value === "";

/** 첫 줄이 열의 이름인가: 모두 글이고, 아래 줄과 모양이 다르거나 아래에 수가 있는 열이 있다 */
export const hasHeading = ([first, second]: TSortCell[][]): boolean => {
  if (!first || !second) return false;
  const named = first.filter((cell) => !isEmpty(cell));
  if (!named.length || !named.every(isText)) return false;
  return first.some((cell, c) => isText(cell) && (typeof second[c].value === "number" || cell.bold !== second[c].bold || cell.fill !== second[c].fill));
};

/** 고른 칸을 품은 표: 네 쪽 모두 빈 줄이나 빈 열을 만날 때까지 넓힌다 */
export const tableAround = (values: (TBookValue | null)[][], row: number, column: number): TBookRange => {
  const at = { startRow: row, endRow: row, startColumn: column, endColumn: column };
  const isFilled = (r: number, c: number) => {
    const value = values[r]?.[c];
    return value !== undefined && value !== null && value !== "";
  };
  const hasInRow = (r: number) => {
    for (let c = Math.max(0, at.startColumn - 1); c <= at.endColumn + 1; c += 1) if (isFilled(r, c)) return true;
    return false;
  };
  const hasInColumn = (c: number) => {
    for (let r = Math.max(0, at.startRow - 1); r <= at.endRow + 1; r += 1) if (isFilled(r, c)) return true;
    return false;
  };
  for (let grown = true; grown; ) {
    grown = false;
    for (; at.startRow > 0 && hasInRow(at.startRow - 1); grown = true) at.startRow -= 1;
    for (; hasInRow(at.endRow + 1); grown = true) at.endRow += 1;
    for (; at.startColumn > 0 && hasInColumn(at.startColumn - 1); grown = true) at.startColumn -= 1;
    for (; hasInColumn(at.endColumn + 1); grown = true) at.endColumn += 1;
  }
  return at;
};

/** 가장자리의 빈 줄과 빈 열을 뺀 자리. 모두 비었으면 왼쪽 위 한 칸 */
export const withoutEmptyEdges = (values: (TBookValue | null)[][], range: TBookRange): TBookRange => {
  const at = { ...range };
  const isBlank = (r: number, c: number) => (values[r]?.[c] ?? "") === "";
  const isRowBlank = (r: number) => {
    for (let c = at.startColumn; c <= at.endColumn; c += 1) if (!isBlank(r, c)) return false;
    return true;
  };
  const isColumnBlank = (c: number) => {
    for (let r = at.startRow; r <= at.endRow; r += 1) if (!isBlank(r, c)) return false;
    return true;
  };
  while (at.endRow > at.startRow && isRowBlank(at.endRow)) at.endRow -= 1;
  while (at.endRow > at.startRow && isRowBlank(at.startRow)) at.startRow += 1;
  while (at.endColumn > at.startColumn && isColumnBlank(at.endColumn)) at.endColumn -= 1;
  while (at.endColumn > at.startColumn && isColumnBlank(at.startColumn)) at.startColumn += 1;
  return at;
};

/** 이름 줄을 뺀, 자리를 바꿀 줄들. 바꿀 것이 없으면 null */
export const sortedPart = (range: TBookRange, cells: TSortCell[][]): TBookRange | null => {
  const part = { ...range, startRow: range.startRow + (hasHeading(cells) ? 1 : 0) };
  return part.endRow > part.startRow ? part : null;
};
