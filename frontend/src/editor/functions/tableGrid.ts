/**
 * 표의 합친 칸 셈. 편집 화면, 문서, 행·열을 넣고 빼는 일이 모두 여기 한 곳을 쓴다.
 *
 * 표는 늘 네모꼴로 저장한다: 칸을 합쳐도 가려진 칸이 자리를 지키고 있고, 합친 칸(왼쪽 위)만 rowSpan·colSpan을 갖는다.
 */
import type { CellData, CellPosition, TableBlockData } from "../types";

type Span = { rowSpan?: unknown; colSpan?: unknown };

/** 저장된 합친 수. 비었거나 수가 아니면 1. */
export const spanOf = (value: unknown): number => {
  const n = parseInt(value as string);
  return isNaN(n) ? 1 : Math.abs(n);
};

/** 다른 칸에 가려져 그리지 않는 칸. `covered[행][열]` */
export const coveredCells = (rows: (Span | null | undefined)[][]): boolean[][] => {
  const covered = rows.map((row) => row.map(() => false));
  rows.forEach((row, r) =>
    row.forEach((cell, c) => {
      if (covered[r][c]) return;
      const bottom = Math.min(rows.length, r + spanOf(cell?.rowSpan));
      const right = c + spanOf(cell?.colSpan);
      for (let y = r; y < bottom; y += 1) {
        for (let x = c; x < Math.min(right, rows[y].length); x += 1) {
          if (y !== r || x !== c) covered[y][x] = true;
        }
      }
    })
  );
  return covered;
};

/** 그 자리에 그려지는 칸. 가려진 자리면 그 위를 덮은 합친 칸의 자리다. */
export const shownCellAt = (table: CellData[][], { row, col }: CellPosition): CellPosition => {
  const over = visibleCells(table).find(
    ({ cell, r, c }) => r <= row && row < r + spanOf(cell?.rowSpan) && c <= col && col < c + spanOf(cell?.colSpan)
  );
  return over ? { row: over.r, col: over.c } : { row, col };
};

type Axis = { span: "rowSpan" | "colSpan"; at: (r: number, c: number) => number };
const ROW: Axis = { span: "rowSpan", at: (r) => r };
const COL: Axis = { span: "colSpan", at: (_r, c) => c };

const visibleCells = (table: CellData[][]) => {
  const covered = coveredCells(table);
  return table.flatMap((row, r) => row.map((cell, c) => ({ cell, r, c }))).filter(({ r, c }) => !covered[r][c]);
};

/** `at` 자리에 줄을 하나 끼우기 전: 그 자리에 걸친 합친 칸을 한 줄 늘린다. */
const growAcross = (table: CellData[][], at: number, { span, at: placeOf }: Axis) => {
  for (const { cell, r, c } of visibleCells(table)) {
    const start = placeOf(r, c);
    if (start < at && start + spanOf(cell[span]) > at) cell[span] = spanOf(cell[span]) + 1;
  }
};

/** `at` 줄을 빼기 전: 걸친 합친 칸을 한 줄 줄인다. 합친 칸이 그 줄에서 시작하면 다음 줄로 옮겨 글을 지킨다. */
const shrinkAcross = (table: CellData[][], at: number, { span, at: placeOf }: Axis) => {
  for (const { cell, r, c } of visibleCells(table)) {
    const start = placeOf(r, c);
    const size = spanOf(cell[span]);
    if (size < 2 || start > at || start + size <= at) continue;
    cell[span] = size - 1;
    if (start !== at) continue;
    const [nextRow, nextCol] = span === "rowSpan" ? [r + 1, c] : [r, c + 1];
    if (table[nextRow]?.[nextCol]) table[nextRow][nextCol] = cell;
  }
};

/** 아래 넷은 받은 표를 바로 고친다(저장소의 immer 안에서 부른다). */
export const insertRowAt = (data: TableBlockData, at: number, newCell: () => CellData) => {
  growAcross(data.table, at, ROW);
  data.table.splice(at, 0, Array.from({ length: data.table[0]?.length || 1 }, newCell));
};

export const removeRowAt = (data: TableBlockData, at: number) => {
  shrinkAcross(data.table, at, ROW);
  data.table.splice(at, 1);
};

export const insertColumnAt = (data: TableBlockData, at: number, newCell: () => CellData) => {
  growAcross(data.table, at, COL);
  data.columns.splice(at, 0, 1);
  data.table.forEach((row) => row.splice(at, 0, newCell()));
};

export const removeColumnAt = (data: TableBlockData, at: number) => {
  shrinkAcross(data.table, at, COL);
  data.columns.splice(at, 1);
  data.table.forEach((row) => row.splice(at, 1));
};

/**
 * 칸을 합치거나 나눈다. 합친 수는 왼쪽 위 칸 하나에만 둔다.
 * 가려진 칸에 남아 있던 합친 수는 지운다. 그대로 두면 다시 나눌 때 표가 밀린다.
 */
export const setSpanAt = (data: TableBlockData, { row, col }: CellPosition, next: { rowSpan?: number; colSpan?: number }) => {
  const cell = data.table[row]?.[col];
  if (!cell) return;
  const bottom = row + Math.max(spanOf(cell.rowSpan), next.rowSpan ?? 1);
  const right = col + Math.max(spanOf(cell.colSpan), next.colSpan ?? 1);
  data.table.slice(row, bottom).forEach((cells, r) =>
    cells.slice(col, right).forEach((one, c) => {
      if (r === 0 && c === 0) return;
      delete one.rowSpan;
      delete one.colSpan;
    })
  );
  Object.assign(cell, next);
};

export type DrawnRow<T> = { cells: CellData[]; row: number; covered: boolean[]; rowSpans: (number | undefined)[]; item?: T; copy?: number };

/**
 * 문서에 그릴 줄. 반복 줄을 자료 수만큼 펼친 **뒤에** 가려진 칸을 셈한다.
 * 반복 줄을 지나 그 아래까지 합친 칸은 늘어난 줄만큼 함께 늘리고, 자료가 없어 반복 줄이 사라지면 그만큼 줄인다.
 * 반복 줄에서 끝나게 합친 칸과, 표 밖까지 넉넉히 적어 둔 수(예: 3줄 표에 20)는 쓰던 양식 그대로 적은 수를 쓴다.
 */
export const drawnRows = <T>(table: CellData[][], repeatRow: number | null, items: T[]): DrawnRow<T>[] => {
  const extra = items.length - 1;
  const rows = table.flatMap((cells, row): Omit<DrawnRow<T>, "covered">[] => {
    if (row === repeatRow) return items.map((item, copy) => ({ cells, row, item, copy, rowSpans: cells.map((cell) => cell?.rowSpan) }));
    const rowSpans = cells.map((cell) => {
      const span = spanOf(cell?.rowSpan);
      const end = row + span;
      const reaches = repeatRow !== null && row < repeatRow && end > repeatRow && end <= table.length;
      const crosses = reaches && end > repeatRow + 1;
      return (crosses && extra !== 0) || (reaches && extra < 0) ? span + extra : cell?.rowSpan;
    });
    return [{ cells, row, rowSpans }];
  });
  const covered = coveredCells(rows.map(({ cells, rowSpans }) => cells.map((cell, c) => ({ colSpan: cell?.colSpan, rowSpan: rowSpans[c] }))));
  return rows.map((row, i) => ({ ...row, covered: covered[i] }));
};
