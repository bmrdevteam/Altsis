/**
 * 수업 시간 블록(label·day·start·end)에서 교시 번호를 읽는다.
 * Altsis는 label을 "월8"처럼 요일+교시로 저장한다(models/Syllabus.js). 테스트 자료처럼 "8교시"나 "8"로 둔 곳도 있어
 * 세 모양을 모두 받는다. 교시가 아닌 label(예: "점심")은 null.
 */
export const blockPeriod = (block) => {
  const label = String(block?.label ?? "").trim();
  const m = label.match(/^(?:[월화수목금토일](?:요일)?\s*)?(\d{1,2})\s*(?:교시)?$/);
  return m ? Number(m[1]) : null;
};

/** 블록의 요일 첫 글자. day가 비면 label 앞 글자로. */
export const blockDay = (block) => {
  const day = String(block?.day ?? "").trim();
  if (day) return day.slice(0, 1);
  const m = String(block?.label ?? "").trim().match(/^([월화수목금토일])/);
  return m ? m[1] : "";
};
