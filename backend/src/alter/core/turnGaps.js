/**
 * 여러 반·조가 차례로 쓰는 시간표를 부탁한 턴의 안내. 「반당 45분+환기 10분」을 4개 반에 이으며 마지막 반 뒤에도 환기를 넣어
 * 끝 시각을 넘기거나(12:40), 환기를 빼고(12:00) 짜, 정한 끝 시각 12:30에 맞는 답이 되묻기 보기에도 없었다(#2947).
 */
const TABLE = "시간표";
const MINUTE = "분";

export const turnGapsNote = (message) => {
  const text = String(message || "");
  if (!text.includes(TABLE) || text.split(MINUTE).filter((part) => /\d\s*$/.test(part)).length < 2) return "";
  return "차례로 이어지는 시간표에서 준비·환기·쉬는 시간은 차례와 차례 사이에만 둡니다(차례가 N번이면 사이는 N-1번, 마지막 차례 뒤에는 없음). 시작과 끝 시각이 정해져 있으면 그 안에 들어맞는 풀이를 쓰고, 앞 문서와 이번 말이 다르면 이번 말을 따릅니다. 이렇게 맞는 풀이가 있으면 되묻지 말고 짜서 어떤 기준인지 한 문장으로 밝힙니다.";
};
