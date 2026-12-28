import type { TChartData } from "./deckBundle";

/** 차트의 자료를 적는 표. 첫 줄은 계열 이름, 첫 열은 항목 이름이다. */
export type TGrid = string[][];

export const gridOf = ({ categories, series }: Pick<TChartData, "categories" | "series">): TGrid => [
  ["", ...series.map(({ name }) => name)],
  ...categories.map((category, row) => [category, ...series.map(({ values }) => String(values[row] ?? ""))]),
];

const numberOf = (text: string): number => {
  const value = Number(text.replace(/[,\s%₩]/g, ""));
  return Number.isFinite(value) ? value : 0;
};

/** 표에 적은 것으로 차트의 자료를. 빈 줄과 빈 열은 뺀다. 그릴 것이 없으면 null */
export const chartOf = (grid: TGrid): Pick<TChartData, "categories" | "series"> | null => {
  const [head, ...rows] = grid.map((row) => row.map((cell) => cell.trim()));
  const written = rows.filter((row) => row.some(Boolean));
  const columns = head.map((_, col) => col).filter((col) => col > 0 && written.some((row) => row[col]));
  if (!written.length || !columns.length) return null;
  return {
    categories: written.map(([name]) => name),
    series: columns.map((col) => ({ name: head[col], values: written.map((row) => numberOf(row[col] ?? "")) })),
  };
};

/** 엑셀에서 복사한 표를 그 칸부터 채운다. 모자란 줄과 열은 늘린다. */
export const pasteInto = (grid: TGrid, row: number, col: number, text: string): TGrid => {
  const lines = text.replace(/\r/g, "").replace(/\n$/, "").split("\n").map((line) => line.split("\t"));
  const width = Math.max(grid[0].length, col + Math.max(...lines.map(({ length }) => length)));
  const height = Math.max(grid.length, row + lines.length);
  return Array.from({ length: height }, (_, r) => Array.from({ length: width }, (__, c) => lines[r - row]?.[c - col] ?? grid[r]?.[c] ?? ""));
};
