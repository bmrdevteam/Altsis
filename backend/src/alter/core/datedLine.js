/**
 * 날짜로 시작하는 줄 속의 「내일」·「오늘」은 그 줄 날짜의 내일·오늘이다. No domain imports.
 *
 * 학급 메모를 익명으로 바꿔 달라는 말에 「12/21(월) … 내일부터」가 「내일(12월 27일 일요일)부터」가 됐다(#2885).
 * 지금 날짜로 풀면 틀리고, 줄의 날짜로 풀면 원문에 없던 말이 들어가니 적힌 대로 둔다.
 * 날짜만 있는 제목 줄 아래도 같다(빈 줄이나 다른 제목이 나올 때까지).
 */
const MARKS = /^[\s>|*#\-–•·\[(「]+/;
const DATE_START = /^(?:\d{2,4}\s*[./-]\s*)?\d{1,2}\s*[./-]\s*\d{1,2}(?!\d)/;
/** 「2026년 12월 21일」도 점으로 이은 날짜와 같게 본다. */
const dotted = (line) => line.replaceAll("년", ".").replaceAll("월", ".");
const startsWithDate = (line) => DATE_START.test(dotted(line.replace(MARKS, "")));

/** whole의 at 자리가 날짜 적힌 기록 줄 안인가. */
export const onDatedLine = (whole, at) => {
  const lines = whole.slice(0, at).split("\n");
  if (startsWithDate(lines.pop())) return true;
  for (const line of lines.reverse()) {
    if (!line.trim()) return false;
    if (startsWithDate(line)) return line.replace(MARKS, "").length <= 24;
    if (line.startsWith("#")) return false;
  }
  return false;
};
