/** 끌어서 정하는 표 칸 너비의 셈. 화면을 그리지 않는다. */

export const MIN_COLUMN_WIDTH = 56;
export const MAX_COLUMN_WIDTH = 1200;

export type TColumnSize = {
  /** 저장에 쓰는 이름. 없으면 너비를 바꿀 수 없는 칸이다 */
  key?: string;
  /** 정하지 않았을 때의 너비(px) */
  base: number;
  /** 표에 남는 자리를 나눠 갖는 칸 */
  grow?: boolean;
};

/** 칸 이름 → 사람이 정한 너비(px) */
export type TSavedWidths = Record<string, number>;

export const clampWidth = (width: number): number =>
  Math.round(Math.min(MAX_COLUMN_WIDTH, Math.max(MIN_COLUMN_WIDTH, width)));

const savedWidth = (column: TColumnSize, saved: TSavedWidths): number | undefined =>
  column.key === undefined ? undefined : saved[column.key];

/** 칸마다 그릴 너비. 화면이 넓어 자리가 남으면, 사람이 정하지 않은 grow 칸이 나눠 갖는다. */
export const layoutColumns = (
  columns: TColumnSize[],
  saved: TSavedWidths,
  available: number,
): number[] => {
  const widths = columns.map((column) => savedWidth(column, saved) ?? column.base);
  const rest = available - widths.reduce((sum, width) => sum + width, 0);
  const growing = columns.filter((column) => column.grow && savedWidth(column, saved) === undefined);
  if (rest <= 0 || growing.length === 0) return widths;
  const share = Math.floor(rest / growing.length);
  return widths.map((width, index) => (growing.includes(columns[index]) ? width + share : width));
};

/**
 * 한 칸의 너비를 정한다. 왼쪽 칸들은 지금 보이는 너비로 함께 정해 둔다.
 * 그러지 않으면 남는 자리를 갖던 왼쪽 칸이 줄거나 늘어, 끌고 있는 막대가 손가락에서 벗어난다.
 */
export const resizeColumn = (
  columns: TColumnSize[],
  saved: TSavedWidths,
  shown: number[],
  index: number,
  width: number,
): TSavedWidths => {
  const next = { ...saved };
  columns.slice(0, index).forEach((column, at) => {
    if (column.key !== undefined && column.grow) next[column.key] = shown[at];
  });
  const { key } = columns[index];
  if (key !== undefined) next[key] = clampWidth(width);
  return next;
};

/** 저장된 글을 너비로. 깨진 값은 버린다. */
export const parseSavedWidths = (raw: string | null): TSavedWidths => {
  try {
    const parsed: unknown = JSON.parse(raw ?? "{}");
    if (!parsed || typeof parsed !== "object") return {};
    return Object.fromEntries(
      Object.entries(parsed)
        .filter((entry): entry is [string, number] => Number.isFinite(entry[1]))
        .map(([key, width]) => [key, clampWidth(width)]),
    );
  } catch {
    // 저장 값이 깨졌으면 처음 너비로 그린다
    return {};
  }
};
