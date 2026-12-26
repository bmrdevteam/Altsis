/**
 * 작년 문서를 올해 것으로 고치는 턴의 안내. 원본 「2025 겨울 방학」(기간은 2026년 1월)을 「2027 겨울 방학」으로 바꿔, 제목의 해가
 * 2년 뛰었다(2026-12-26 teacher 9차 tc-doc-update-old). 겨울 방학·학년도처럼 이름의 해와 날짜의 해가 다른 말이 있다.
 */
const LAST_YEAR = "작년";
const THIS_YEAR = "올해";

export const yearShiftNote = (message) => {
  const text = String(message || "");
  if (!text.includes(LAST_YEAR) || !text.includes(THIS_YEAR)) return "";
  return "작년 문서를 올해 것으로 고칠 때 제목·행사 이름·학년도의 해는 원본의 해에서 한 해만 올립니다. 기간의 해를 그대로 옮기지 않습니다(원본 제목이 2025이고 기간이 2026년 1월이면, 기간이 2027년 1월이 되어도 제목은 2026). 바꾸라고 하지 않은 문장은 원본 글자 그대로 둡니다.";
};
