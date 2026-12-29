/**
 * 여러 차시 묶음의 수업안을 부탁한 말에서 차시 수를 읽는다(#2895 「2차시 프로젝트 수업안 짜줘. 1차시는 스케치, 2차시는 채색」에
 * 2차시 하나만 만듦). 「8차시 수업안」처럼 그 번째 차시 하나를 뜻할 수 있는 말은 세지 않는다.
 */
const EACH_RE = /(\d{1,2})\s*차시/g;
const TOTAL_RE = /(?:총|모두|전체)\s*(\d{1,2})\s*차시|(\d{1,2})\s*차시\s*(?:짜리|분량|프로젝트|로\s*(?:짜|나눠|나누|구성|만들|계획))/;
const MAX = 20;
/** 차시가 여럿이라는 말. 「2차시 수업안. 차시마다 도입 5분…」에 세 번 모두 2번째 차시 하나만 썼다(2026-12-28 tc-doc-two). */
const EVERY = ["차시마다", "차시별", "각차시", "두차시", "세차시"];

/** @returns {number} 묶음의 차시 수. 묶음이 아니면 0. */
export const lessonsAsked = (message) => {
  const text = String(message || "");
  const total = TOTAL_RE.exec(text);
  const said = new Set([...text.matchAll(EACH_RE)].map((m) => Number(m[1])));
  const top = Math.max(0, ...said);
  const listed = top >= 2 && top <= MAX && Array.from({ length: top }, (_, i) => i + 1).every((n) => said.has(n)) ? top : 0;
  const flat = text.replace(/\s+/g, "");
  const every = said.size === 1 && EVERY.some((word) => flat.includes(word)) ? top : 0;
  const count = total ? Number(total[1] || total[2]) : listed || every;
  return count >= 2 && count <= MAX ? count : 0;
};

/** 쓰기 전에 묶음임을 알린다. 한 차시 수업안을 쓰고 되돌려 받는 것보다 싸다. */
export const lessonBundleNote = (message) => {
  const total = lessonsAsked(message);
  return total ? `이번 요청은 수업 ${total}개(1차시~${total}차시)를 묶은 수업안입니다. 「${total}차시」는 ${total}번째 수업 하나가 아니라 수업의 개수입니다. 한 문서에 차시마다 제목(## 1차시: …)을 두고, 그 아래 그 차시의 목표·활동·시간을 쓰세요.` : "";
};
