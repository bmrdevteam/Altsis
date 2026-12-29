/**
 * 표 정렬(#2559). 글자 속 숫자를 수로 견준다: 「2/10」이 「17/20」보다 앞, 「0/5」가 「0/20」보다 앞.
 * 예전 _.sortBy는 글자 순서라 「17/20」 뒤에 「2/10」이 왔다. 비어 있는 값은 맨 뒤.
 */
const collator = new Intl.Collator("ko", { numeric: true, sensitivity: "base" });

export const naturalCompare = (a: unknown, b: unknown): number => {
  const empty = (v: unknown) => v === undefined || v === null || v === "";
  if (empty(a) || empty(b)) return empty(a) === empty(b) ? 0 : empty(a) ? 1 : -1;
  if (typeof a === "number" && typeof b === "number") return a - b;
  return collator.compare(String(a), String(b));
};

export const sortRowsBy = <T extends Record<string, any>>(rows: T[], key: string): T[] =>
  [...rows].sort((x, y) => naturalCompare(x[key], y[key]));
