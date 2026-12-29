/**
 * 표의 새 줄이 비었는가(#2548 #2566). 글 칸(text·input-number 등 고르기가 아닌 칸)이 모두 비면 빈 줄로 본다.
 * 고르기·스위치·체크 칸은 처음 값이 있어, 그 값만으로 줄이 더해지면 이름 없는 평가 항목 같은 줄이 저장됐다.
 */
const NOT_TEXT = new Set(["checkbox", "toggle", "button", "status", "select", "rowEdit"]);

export const addRowIsBlank = (
  header: { key?: string; type?: string }[],
  row: Record<string, unknown>
): boolean => {
  const textKeys = header.filter((h) => h.key && !NOT_TEXT.has(h.type || "")).map((h) => h.key as string);
  const keys = textKeys.length ? textKeys : Object.keys(row);
  return !keys.some((k) => String(row[k] ?? "").trim());
};
