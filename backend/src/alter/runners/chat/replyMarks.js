/**
 * 답 뒤에 덧붙은 표지(<<<ANSWER>>> 같은 것)에서 답을 어디까지 볼지 정한다.
 * 표지 뒤를 모두 버렸더니, 활동지 뒤에 <<<ANSWER>>>를 한 번 더 쓰고 이어 적은 교사용 정답이 통째로 사라졌다(2027-01-01 비교 측정).
 */
const MARK = /\s*<\/?<{1,2}\/?([A-Z]+)>*[ \t]*/;
/** 이 표지 뒤는 답이 아니다: 코드, 넘김, 문서 이름. */
const ENDS = ["CODE", "PASS", "DOC", "READ", "END"];
/** 이보다 짧은 뒷글은 닫는 말이다. */
const MORE = 40;
const firstLine = (text) => text.trim().split("\n", 1)[0].trim();

export const keepAnswer = (text) => {
  const body = String(text || "");
  const mark = body.match(MARK);
  if (!mark) return body;
  const before = body.slice(0, mark.index);
  const rest = body.slice(mark.index + mark[0].length);
  // 같은 답을 처음부터 다시 쓴 것이면 앞의 것만 둔다.
  if (ENDS.includes(mark[1]) || rest.trim().length < MORE || firstLine(rest) === firstLine(before)) return before;
  return `${before.trimEnd()}\n\n${keepAnswer(rest).trimStart()}`;
};
