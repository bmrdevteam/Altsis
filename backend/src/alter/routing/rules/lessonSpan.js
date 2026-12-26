/**
 * 여러 차시 묶음의 수업안을 부탁한 말에서 차시 수를 읽는다(#2895 「2차시 프로젝트 수업안 짜줘. 1차시는 스케치, 2차시는 채색」에
 * 2차시 하나만 만듦). 「8차시 수업안」처럼 그 번째 차시 하나를 뜻할 수 있는 말은 세지 않는다.
 */
const EACH_RE = /(\d{1,2})\s*차시/g;
const TOTAL_RE = /(?:총|모두|전체)\s*(\d{1,2})\s*차시|(\d{1,2})\s*차시\s*(?:짜리|분량|프로젝트|로\s*(?:짜|나눠|나누|구성|만들|계획))/;
const MAX = 20;

/** @returns {number} 묶음의 차시 수. 묶음이 아니면 0. */
export const lessonsAsked = (message) => {
  const text = String(message || "");
  const total = TOTAL_RE.exec(text);
  const said = new Set([...text.matchAll(EACH_RE)].map((m) => Number(m[1])));
  const top = Math.max(0, ...said);
  const listed = top >= 2 && top <= MAX && Array.from({ length: top }, (_, i) => i + 1).every((n) => said.has(n)) ? top : 0;
  const count = total ? Number(total[1] || total[2]) : listed;
  return count >= 2 && count <= MAX ? count : 0;
};
