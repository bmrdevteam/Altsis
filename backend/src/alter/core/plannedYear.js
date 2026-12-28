/**
 * 다음 해 계획을 적는 글의 해 없는 날짜는 어느 해인가. No domain imports.
 * 12월에 「2027학년도 2학기 축제 계획서」를 쓰면 「9월 1일」은 다음 해인데, 가까운 해(지난 9월)로 보아 모델이 맞게 적은 요일 「(수)」를
 * 코드가 「(화)」로 바꾸고 요일 없는 날짜에는 지난해 요일을 붙였다(2026-12-28 #2847 31묶음 문서·기안, 새 대화에서도 재현).
 */
import { nearDates } from "./dateYear.js";

const DAYS = ["일", "월", "화", "수", "목", "금", "토"];
const DAY_MS = 24 * 60 * 60 * 1000;
/** 얼마 전 일(지난달 회의)은 다음 해 계획에 나와도 지난 일이다. */
const LONG_PAST_DAYS = 60;
const YEAR = "년";
const SCHOOL_YEAR = "학년도";
/** 해를 모르니 요일을 붙이지 말라는 표시. 먼 옛날이라 addMissingWeekdays가 그대로 둔다. */
const UNKNOWN = 1;

const comingYears = (text, thisYear) =>
  [...String(text || "").matchAll(/(?<![\d,])(20\d{2})\s?(\p{L}{1,3}|[.-]\s?\d{1,2}\s?[.-])/gu)]
    .filter(([, year, next]) => Number(year) > thisYear && (next.startsWith(YEAR) || next === SCHOOL_YEAR || !/\p{L}/u.test(next)))
    .map(([, year]) => Number(year));

/**
 * 한참 지난 날짜로 풀리는 달·날이고 글이 다음 해를 말하면 그 해, 아니면 0.
 * 적힌 요일(weekday)이 가까운 해와 맞으면 지난 일을 적은 것이라 0이다. 요일이 없는데 글에 올해와 다음 해가 섞였으면 모른다(UNKNOWN).
 */
export const plannedYear = ({ text, said, month, day, weekday = "" }, today) => {
  const [near] = nearDates({ month, day }, today);
  if (near == null || today - near <= LONG_PAST_DAYS * DAY_MS) return 0;
  const thisYear = new Date(today).getUTCFullYear();
  const years = [...new Set([...comingYears(text, thisYear), ...comingYears(said, thisYear)])];
  if (years.length !== 1) return 0;
  const [year] = years;
  if (weekday) return DAYS[new Date(near).getUTCDay()] === weekday ? 0 : year;
  const mixed = `${text}\n${said}`.includes(String(thisYear));
  return mixed ? UNKNOWN : year;
};
