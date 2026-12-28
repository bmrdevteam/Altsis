/**
 * 표 칸의 날짜가 어느 해인지 그 칸의 머리글에서 읽는다. No domain imports.
 * 지난해 일정을 새해로 옮긴 표에서 「2026년 (기존)」 칸의 요일까지 2027년 달력으로 바꿨다(2026-12-28 chain2 ch-12d).
 */
const YEAR = /(?<!\d)(20\d{2})(?!\d)/g;

/** @returns {number} 머리글이 해 하나를 말하면 그 해, 아니면 0 */
export const columnYear = (text, at) => {
  const whole = String(text || "");
  const start = whole.lastIndexOf("\n", at - 1) + 1;
  if (whole[start] !== "|") return 0;
  const column = whole.slice(start, at).split("|").length - 1;
  let head = "";
  for (const line of whole.slice(0, start).split("\n").slice(0, -1).reverse()) {
    if (!line.startsWith("|")) break;
    head = line;
  }
  const years = [...new Set([...(head.split("|")[column] || "").matchAll(YEAR)].map((m) => Number(m[1])))];
  return years.length === 1 ? years[0] : 0;
};
