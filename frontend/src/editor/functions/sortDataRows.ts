import _ from "lodash";

type TOrder = { by?: string; order?: string; priority?: string };

const isBlank = (value: any) => value === undefined || value === null || value === "";

const NUMBER_TEXT = /^-?(\d+|\d{1,3}(,\d{3})+)(\.\d+)?$/;

/** 수이거나 수로 읽히는 글(평가 점수는 글로 저장된다)이면 그 수, 아니면 null */
const numberOf = (value: any): number | null => {
  if (typeof value === "number") return value;
  const text = typeof value === "string" ? value.trim() : "";
  return NUMBER_TEXT.test(text) ? Number(text.replace(/,/g, "")) : null;
};

/** 칸 하나의 비교 값. 모두 수면 수로, 아니면 글자로 견주고 빈칸은 가장 작게 본다 */
const comparableOf = (rows: any[], by: string) => {
  const numeric = rows.every((row) => isBlank(row?.[by]) || numberOf(row[by]) !== null);
  return (row: any) => {
    const value = row?.[by];
    if (numeric) return isBlank(value) ? -Infinity : numberOf(value);
    return isBlank(value) ? "" : String(value);
  };
};

/**
 * 표 데이터 연결의 「정렬」. 화면(ParsedTableBlock)과 AI 점검 글(serializeDocsForReview)이 함께 쓴다.
 * 조건은 위에서부터 차례로 본다. 「앞에 둘 것」이 있는 조건은 적은 값이 먼저(내림차순이면 적은 차례의 반대로),
 * 적지 않은 값은 그 뒤에 오름차순으로 온다.
 */
export function sortDataRows(rows: any, orders: TOrder[] | undefined): any[] {
  if (!Array.isArray(rows)) return [];
  if (!Array.isArray(orders)) return rows;

  const keys: ((row: any) => any)[] = [];
  const directions: ("asc" | "desc")[] = [];
  for (const { by, order, priority } of orders) {
    if (!by) continue;
    const direction = order === "desc" ? "desc" : "asc";
    const first = String(priority ?? "").split("/").map((v) => v.trim()).filter(Boolean);
    if (first.length > 0) {
      const ranked = direction === "desc" ? first.reverse() : first;
      keys.push((row) => {
        const rank = ranked.indexOf(String(row?.[by] ?? ""));
        return rank < 0 ? ranked.length : rank;
      });
      directions.push("asc");
    }
    keys.push(comparableOf(rows, by));
    directions.push(first.length > 0 ? "asc" : direction);
  }
  return _.orderBy(rows, keys, directions);
}
