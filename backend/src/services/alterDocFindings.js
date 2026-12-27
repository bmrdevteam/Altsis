/**
 * 글에서 코드가 확인할 수 있는 잘못: 없는 날짜, 달력과 다른 요일, 틀린 합계·배점. No DB.
 * 에이전트의 문서 도구와 화면 스킬(문서·문서 점검)이 같은 눈으로 보게 한곳에 둔다(2026-12-26 스킬 측정).
 */
import { fixWrongWeekdays } from "../alter/core/koDates.js";
import { wrongWeekdays } from "./docForm/official.js";
import { wrongPoints, wrongSpokenSums, wrongSums } from "./docForm/sums.js";

const MONTH = "월";
const DAY = "일";
const MAX_LINE = 80;
const lastDay = (month, year = 2024) => new Date(Date.UTC(year, month, 0)).getUTCDate(); // 해를 모르면 2월 29일도 있는 날로 본다
const isDay = (month, day, year) => month >= 1 && month <= 12 && day >= 1 && day <= lastDay(month, year);

/** 달력에 없는 날짜(「12월 32일」, 「2027. 2. 30.」). */
export const impossibleDates = (value) => {
  const text = String(value || "");
  const spoken = [...text.matchAll(/(?<!\d)(\d{1,2})(?=(\D)\s?(\d{1,2})(?!\d)\s?(\D|$))/g)]
    .filter(([, month, a, day, b]) => a === MONTH && b === DAY && !isDay(Number(month), Number(day)))
    .map(([, month, , day]) => `${month}${MONTH} ${day}${DAY}`);
  const dotted = [...text.matchAll(/(?<!\d)(\d{4})([.\-/])\s?(\d{1,2})\2\s?(\d{1,2})(?!\d)/g)]
    .filter(([, year, , month, day]) => !isDay(Number(month), Number(day), Number(year)))
    .map(([whole]) => whole);
  return [...new Set([...spoken, ...dotted])];
};

/** 해가 없는 날짜는 오늘에 가까운 해로 본다. 그 사정을 말에 담아 점검하는 쪽이 판단하게 한다. */
const weekdayLines = (value, now, zone, said) =>
  String(value || "").split("\n").flatMap((line) => {
    if (impossibleDates(line).length) return [];
    const { text, fixed } = fixWrongWeekdays(line, now, zone, said);
    return fixed ? [`「${line.trim().slice(0, MAX_LINE)}」 요일이 달력과 다름. 날짜가 맞다면 「${text.trim().slice(0, MAX_LINE)}」`] : [];
  });

/** request: 사용자가 준 말. 거기 적힌 날짜와 요일로 해를 정한다. @returns {string[]} 고칠 수 있게 적은 말. 없으면 []. */
export const docFindings = (value, { now = new Date(), zone = undefined, request = "" } = {}) => {
  const lines = weekdayLines(value, now, zone, request);
  return [
    ...impossibleDates(value).map((date) => `「${date}」 달력에 없는 날짜`),
    ...lines,
    ...(lines.length ? [] : wrongWeekdays(value)),
    ...wrongSums(value),
    ...wrongSpokenSums(value),
    ...wrongPoints(value),
  ];
};
