/**
 * 표의 한 열이 모두 월/일이면 그 칸은 날짜다. No domain imports.
 *
 * 「1/8」은 여덟 가운데 하나일 수도 있어 날짜로 보지 않는데, 같은 열의 「1/11」은 날짜로 보아 한 표에서 「1/8」과
 * 「2027. 1. 11.(월)」이 섞였다(2026-12-27 측정, 캠프 정산서의 영수증 표). 한 칸만 보면 알 수 없지만 열을 보면 안다.
 */
const CELL = /^(\d{1,2})\/(\d{1,2})(?:\s*\([^)\d]{1,3}\))?$/;
const isRow = (line) => line.trim().startsWith("|");
const cellsOf = (line) => line.trim().split("|").map((cell) => cell.trim());
/** 이보다 작은 뒷수뿐이면 열을 보아도 분수와 가를 수 없다(koDates의 SHORT_NO_DAY와 같은 금). */
const MAX_SMALL = 10;
const DAYS_IN = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

/** 글의 이 자리(at)가 날짜로만 된 열의 칸인가. 뒷수가 모두 같으면(「3/12」「11/12」) 몇 가운데 몇이다. */
const inColumn = (whole, at) => {
  const lines = whole.split("\n");
  const row = whole.slice(0, at).split("\n").length - 1;
  if (!isRow(lines[row])) return false;
  const before = lines.slice(0, row).reduce((sum, line) => sum + line.length + 1, 0);
  const column = lines[row].slice(0, at - before).trim().split("|").length - 1;
  let first = row;
  while (first > 0 && isRow(lines[first - 1])) first -= 1;
  let end = row;
  while (end < lines.length && isRow(lines[end])) end += 1;
  // 첫 두 줄은 머리글과 구분 줄이다.
  const cells = lines.slice(first + 2, end).map((line) => cellsOf(line)[column] || "").filter(Boolean);
  const dates = cells.map((cell) => CELL.exec(cell));
  if (dates.length < 2 || dates.some((m) => !m || Number(m[2]) < 1 || !(Number(m[2]) <= DAYS_IN[Number(m[1]) - 1]))) return false;
  return new Set(dates.map((m) => m[2])).size > 1 && dates.some((m) => Number(m[2]) > MAX_SMALL);
};

/** 범위(「1/3(일) ~ 1/5」)의 앞쪽 날짜. 앞이 긴 꼴(「2027. 1. 3.(일)」)로 이미 바뀐 뒤여도 본다. */
const RANGE_START = /(?<![\d/])(\d{1,2})(?:\/|\.\s*)(\d{1,2})\.?(?:\s*\([^)\d]{1,3}\))?\s*[~–]\s*$/;
/** 범위의 뒤쪽 날짜인가: 앞이 날짜 꼴이고, 같은 달이면 날이 더 늦다(「1/3~1/2」는 분수일 수 있다). */
const endsRange = (whole, at) => {
  const start = RANGE_START.exec(whole.slice(Math.max(0, at - 24), at));
  const end = /^(\d{1,2})\/(\d{1,2})/.exec(whole.slice(at));
  if (!start || !end) return false;
  const [m1, d1, m2, d2] = [start[1], start[2], end[1], end[2]].map(Number);
  const real = (m, d) => d >= 1 && d <= DAYS_IN[m - 1];
  return real(m1, d1) && real(m2, d2) && (m1 !== m2 ? d1 !== d2 : d2 > d1);
};

const SAME = /^\d{1,2}\/\d{1,2}/;
/** 이 자리의 월/일이 날짜인가: 범위의 뒤쪽이거나, 날짜 열의 칸이거나, 같은 글의 날짜 열에 있는 값과 같다(표 아래 「1/8 영수증」). */
export const inDateColumn = (whole, at) => {
  if (endsRange(whole, at) || inColumn(whole, at)) return true;
  const value = SAME.exec(whole.slice(at))?.[0];
  if (!value) return false;
  for (let i = whole.indexOf(value); i >= 0; i = whole.indexOf(value, i + 1)) {
    if (i !== at && SAME.exec(whole.slice(i))[0] === value && !/[\d/]/.test(whole[i - 1] || "") && inColumn(whole, i)) return true;
  }
  return false;
};
