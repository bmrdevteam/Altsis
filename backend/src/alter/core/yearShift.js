/**
 * 작년 문서를 올해 것으로 고치는 턴의 안내. 원본 「2025 겨울 방학」(기간은 2026년 1월)을 「2027 겨울 방학」으로 바꿔, 제목의 해가
 * 2년 뛰었다(2026-12-26 teacher 9차 tc-doc-update-old). 겨울 방학·학년도처럼 이름의 해와 날짜의 해가 다른 말이 있다.
 */
const LAST_YEARS = "작년|지난해".split("|");
const THIS_YEAR = "올해";

/** 원본을 이번 말에 붙여 주었는가. */
const PASTED_LINES = 4;
/**
 * 여섯 줄짜리 지난해 계획서를 올해 것으로 바꾸라는데 역할극·수료식·알레르기 확인까지 든 다섯 절짜리 계획서를 새로 쓰고, 단가가 바뀐 뒤에도
 * 덧붙인 「단가는 지난해와 동일」이 남았다(2026-12-29 ch-13a, 여러 판).
 */
const SAME_SHAPE =
  "사용자가 준 원본을 고치는 일이지 새 문서를 쓰는 일이 아닙니다. 원본에 있는 항목만 원본 차례대로 두고 값만 바꾸세요. 표로 정리하는 것은 되지만, 원본에 없는 목적·세부 운영·활동·유의 사항이나 날마다의 일정은 만들지 않습니다. 원본이 짧으면 문서도 짧은 것이 맞습니다. 더 넣으면 좋을 항목은 답에서 이름만 한 문장으로 제안하세요. ";
const isYearShift = (text) => LAST_YEARS.some((word) => text.includes(word)) && text.includes(THIS_YEAR);
/** 붙여 준 지난해 글을 올해 것으로 바꾸는 말. 이때는 문서 종류의 절 구성을 따르지 않는다. */
export const shiftsPasted = (message) => isYearShift(String(message || "")) && String(message).split("\n").length >= PASTED_LINES;

export const yearShiftNote = (message) => {
  const text = String(message || "");
  if (!isYearShift(text)) return "";
  return `${text.split("\n").length >= PASTED_LINES ? SAME_SHAPE : ""}작년 문서를 올해 것으로 고칠 때 제목·행사 이름·학년도의 해는 원본의 해에서 한 해만 올립니다. 기간의 해를 그대로 옮기지 않습니다(원본 제목이 2025이고 기간이 2026년 1월이면, 기간이 2027년 1월이 되어도 제목은 2026). 바꾸라고 하지 않은 문장은 원본 글자 그대로 둡니다.`;
};
