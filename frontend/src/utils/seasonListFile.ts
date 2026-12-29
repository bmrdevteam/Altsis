/**
 * 학기 강의실·교과목 엑셀을 저장할 목록으로 바꾼다(#2606).
 * 엑셀은 호수(101)를 숫자로 주므로 칸은 모두 글자로 바꾸고, 빈 줄은 뺀다.
 */
export const cellText = (v: unknown): string =>
  v === null || v === undefined ? "" : String(v).trim();

export const classroomNamesFromRows = (rows: Record<string, unknown>[]): string[] =>
  rows.map((row) => cellText(row["강의실"])).filter(Boolean);

export const subjectsFromRows = (rows: Record<string, unknown>[]) => {
  // 첫 줄이 비어 있는 열도 있으니 모든 줄의 머리글을 모은다. 머리글 없는 열(__EMPTY)은 뺀다.
  const heads = Array.from(new Set(rows.flatMap((row) => Object.keys(row)))).filter((key) => cellText(key) && !key.startsWith("__EMPTY"));
  const label = heads.map(cellText);
  const data = rows
    .map((row) => heads.map((key) => cellText(row[key])))
    .filter((cells) => cells.some(Boolean));
  return { label, data };
};
