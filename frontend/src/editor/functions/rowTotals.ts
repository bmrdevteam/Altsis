/** 반복하는 표의 `[합산]`·`[누계합산]` 값. 받은 줄에 바로 적는다. */
type Row = Record<string, any>;
type ArchiveField = { label: string; type?: string; total?: boolean; runningTotal?: boolean };

const RUNNING = "[누계합산]";
const TOTAL = "[합산]";
const POINT = "단위수";

/** 읽을 수 없는 값(빈칸, CELL 필터로 가린 칸)은 0으로 센다. */
const numberOf = (value: unknown): number => {
  const n = parseFloat(value as string);
  return Number.isFinite(n) ? n : 0;
};
/** 0.1 + 0.2가 0.30000000000000004로 찍히지 않게 다듬는다. */
const tidy = (n: number): number => Number(n.toFixed(10));

/** 기록: 양식에서 누계·합산을 켠 칸 */
export const addArchiveTotals = (rows: Row[], fields: ArchiveField[]) => {
  for (const { label, type, total, runningTotal } of fields) {
    if (runningTotal) {
      let sum = 0;
      for (const row of rows) {
        sum = tidy(sum + numberOf(row?.[label]));
        row[`${label}${RUNNING}`] = sum;
      }
    }
    if (total) {
      const sum =
        type === "input-number"
          ? rows.reduce((acc, row) => tidy(acc + numberOf(row?.[label])), 0)
          : rows.map((row) => row?.[label] ?? "").join("");
      for (const row of rows) row[`${label}${TOTAL}`] = sum;
    }
  }
};

/** 평가: 학기마다의 단위수. 셀 수 있는 값이 하나도 없으면 비운다. */
export const addPointTotals = (rows: Row[]) => {
  const sums: Record<string, number | ""> = {};
  const pointKeys = (row: Row) => Object.keys(row ?? {}).filter((key) => key.includes(POINT) && !key.endsWith(TOTAL));
  for (const row of rows) {
    for (const key of pointKeys(row)) {
      const n = parseFloat(row[key]);
      if (Number.isFinite(n)) sums[key] = tidy((sums[key] || 0) + n);
      else sums[key] ??= "";
    }
  }
  for (const row of rows) for (const key of pointKeys(row)) row[`${key}${TOTAL}`] = sums[key];
};
