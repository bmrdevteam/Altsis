/** 끌어서 정하는 표 칸 너비의 셈. 화면을 그리지 않는다. */

export const MIN_COLUMN_WIDTH = 56;
export const MAX_COLUMN_WIDTH = 1200;
/** 아주 좁은 화면에서도 글 칸은 이만큼은 둔다 */
const MIN_READABLE_WIDTH = 120;

export type TColumnSize = {
  /** 저장에 쓰는 이름. 없으면 너비를 바꿀 수 없는 칸이다 */
  key?: string;
  /** 정하지 않았을 때의 너비(px) */
  base: number;
  /** 표에 남는 자리를 나눠 갖는 칸 */
  grow?: boolean;
  /** 표를 옆으로 밀어도 왼쪽·오른쪽 끝에 남는 칸 */
  pinned?: boolean;
};

/** 칸 이름 → 사람이 정한 너비(px) */
export type TSavedWidths = Record<string, number>;

export const clampWidth = (width: number): number =>
  Math.round(Math.min(MAX_COLUMN_WIDTH, Math.max(MIN_COLUMN_WIDTH, width)));

const savedWidth = (column: TColumnSize, saved: TSavedWidths): number | undefined =>
  column.key === undefined ? undefined : saved[column.key];

const sum = (widths: number[]): number => widths.reduce((total, width) => total + width, 0);

/**
 * 칸마다 그릴 너비. 화면이 넓어 자리가 남으면, 사람이 정하지 않은 grow 칸이 나눠 갖는다.
 * 화면이 좁으면 한 칸을 끝에 남는 칸(pinned) 사이에 보이는 만큼으로 줄인다. 그보다 넓으면 옆으로 밀어도 칸 하나가 한눈에
 * 들어오지 않는다. 넓은 화면에서 정해 둔 너비도 그리기만 줄이고, 저장한 값은 그대로 둔다.
 */
export const layoutColumns = (
  columns: TColumnSize[],
  saved: TSavedWidths,
  available: number,
): number[] => {
  const wanted = columns.map((column) => savedWidth(column, saved) ?? column.base);
  const inSight = Math.max(MIN_READABLE_WIDTH, available - sum(wanted.filter((_, index) => columns[index].pinned)));
  // 표의 너비를 아직 재지 못했으면(0) 줄이지 않는다
  const widths = available ? wanted.map((width, index) => (columns[index].pinned ? width : Math.min(width, inSight))) : wanted;
  const rest = available - sum(widths);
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
