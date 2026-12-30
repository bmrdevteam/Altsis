/**
 * 이어 붙인 주 때문에 지난 날이 된 기한을 다음에 오는 그 요일로 옮긴다.
 *
 * 「이번 주 금요일까지 돌리기 … 월요일까지 수리 맡기기」는 앞의 「이번 주」가 뒤의 맨 요일에 이어 붙어(koDates.inheritWeekWords),
 * 목요일 회의의 기한이 지난 월요일로 적혔다(2026-12-30 td-minutes-share). 앞으로 할 일의 기한은 지난 날일 수 없다.
 */
const WEEK = 7 * 24 * 60 * 60 * 1000;
const UNTIL = "까지";
const squash = (text) => String(text || "").replace(/\s+/g, "");

/** @param {{ phrase: string, t: number }} found 「이번 주 월요일」과 그 날짜 */
export const dueAhead = (text, found, today) => {
  const due = `${found.phrase.split(" ").at(-1)}${UNTIL}`;
  const said = squash(text);
  return found.t < today && said.includes(due) && !said.includes(squash(found.phrase)) ? { phrase: due, t: found.t + WEEK } : found;
};
