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

const THAT = "그";
const ENDED = "끝난";
/** 조사 한 글자 뒤에 바로 날짜가 온다(「금요일은 **10/22(금)」). */
const DATE_NEXT = /^\S?\s*(?:\*\*\s*)?\d{1,2}\s*[./]\s*\d{1,2}/;
/**
 * at~end 자리의 「다음 주 금요일」이 오늘이 아니라 앞에 말한 일의 다음 주이거나, 바로 뒤에 날짜를 적었는가.
 * 「중간고사가 10월 14일에 끝나고 그 다음 주 금요일이 10월 22일」에 오늘로 센 1월 8일을 붙여, 맞게 센 답이 틀린 답이 됐다(2026-12-29 ch-38a).
 */
export const afterEvent = (whole, at, end) => {
  const last = whole.slice(0, at).trim().split(/\s+/).at(-1);
  return last === THAT || last === ENDED || DATE_NEXT.test(dotted(whole.slice(end)));
};
