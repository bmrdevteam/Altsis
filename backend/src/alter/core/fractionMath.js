/**
 * 셈 속의 M/D는 분수다. No domain imports.
 *
 * 「1/4 + 1/12 = 4/12」의 1/12에 요일이 붙고 해까지 붙어 문제지 해설이 「1/4 + 2027. 1. 12.(화)」가 됐다
 * (2026-12-26 teacher 측정). 바로 옆에 셈표가 있거나, 같은 줄에 분수를 셈한 식이 있으면 날짜로 보지 않는다.
 * 줄표·물결은 기간(12/7 - 12/13)에, *·>는 글머리·인용·굵게에도 쓰여 셈표로 보지 않는다.
 */
const MATH_BEFORE = /[+=×÷≤≥≒≠√]\s*$/;
const MATH_AFTER = /^\s*(?:[+=×÷≤≥≒≠]|−\s*\d)/;
const FRACTION_MATH = /\d\/\d+\s*[+×÷=*−]\s*\d|\d\s*[+×÷=*−]\s*\d+\/\d/;

// 기울기나 분수를 말하다 나온 M/D도 분수다(2026-12-28 #2847 39묶음: 「기울기 2를 2/1로」가 「2027. 2. 1.(월)」이 됨).
// 「3/2 일차함수의 기울기」 같은 수업 일정은 날짜가 앞에 오므로 바로 앞말만 본다.
const SLOPE = "기울기";
const FRACTION = "분수";
const LEAD = 16;

const afterRatioWord = (whole, start) => {
  const lead = whole.slice(Math.max(whole.lastIndexOf("\n", start - 1) + 1, start - LEAD), start);
  return lead.includes(SLOPE) || lead.includes(FRACTION);
};

const lineAt = (whole, at) => {
  const end = whole.indexOf("\n", at);
  return whole.slice(whole.lastIndexOf("\n", at - 1) + 1, end < 0 ? whole.length : end);
};

const PAIR = /(?<![\d./])(\d{1,2})\/(\d{1,2})(?![\d/])/g;
const MONTHS = 12;
/**
 * 같은 글에 뒤 수가 같으면서 달이 될 수 없는 짝이 있으면 점수다. 「전체 15/20 … 전체 20/20 … 전체 12/20」의 셋째가
 * 「12/20(일)」이 되어 나갔다(2026-12-29 ch-52a).
 */
const sharesTotal = (whole, start, end) => {
  const total = Number(whole.slice(start, end).split("/")[1]);
  return [...whole.matchAll(PAIR)].some(([, one, all]) => Number(all) === total && (Number(one) > MONTHS || Number(one) === 0));
};

/** whole의 start~end에 있는 M/D가 셈 속의 분수인가. */
export const inFractionMath = (whole, start, end) =>
  afterRatioWord(whole, start) || sharesTotal(whole, start, end) || MATH_BEFORE.test(whole.slice(Math.max(0, start - 4), start)) || MATH_AFTER.test(whole.slice(end, end + 6)) || FRACTION_MATH.test(lineAt(whole, start));
