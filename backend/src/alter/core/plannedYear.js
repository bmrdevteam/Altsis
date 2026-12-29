/**
 * 다음 해 계획을 적는 글의 해 없는 날짜는 어느 해인가. No domain imports.
 * 12월에 「2027학년도 2학기 축제 계획서」를 쓰면 「9월 1일」은 다음 해인데, 가까운 해(지난 9월)로 보아 모델이 맞게 적은 요일 「(수)」를
 * 코드가 「(화)」로 바꾸고 요일 없는 날짜에는 지난해 요일을 붙였다(2026-12-28 #2847 31묶음 문서·기안, 새 대화에서도 재현).
 */
import { nearDates } from "./dateYear.js";

const DAYS = "일월화수목금토";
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

/** 글의 첫 줄(제목). */
const titleOf = (text) => String(text || "").trimStart().split("\n", 1)[0];
/**
 * 제목이나 사용자가 다음 해를 말한 글의, 지금과 가까운 날짜. 12월에 쓴 「2027학년도 학사 일정표」의 12/30을 올해로 보아 요일 칸은 (목)인데
 * 날짜에는 올해 요일 「(수)」를 붙이고, 맞게 적은 「12월 13일(월)」은 「(일)」로 바꿨다(2026-12-29 ch-38a 두 판).
 * 올해 준비 날짜일 수도 있어 요일이 없으면 모른다고 하고, 적힌 요일은 글이나 사용자가 말한 다음 해와 맞을 때만 그 해로 본다.
 */
const nearInComing = ({ text, said, month, day, weekday }, near, thisYear) => {
  const years = [...new Set(weekday ? [...comingYears(text, thisYear), ...comingYears(said, thisYear)] : [...comingYears(titleOf(text), thisYear), ...comingYears(said, thisYear)])];
  if (years.length !== 1 || new Date(near).getUTCFullYear() === years[0]) return 0;
  if (!weekday) return UNKNOWN;
  const dayIn = (time) => DAYS[new Date(time).getUTCDay()];
  return dayIn(near) !== weekday && dayIn(Date.UTC(years[0], month - 1, day)) === weekday ? years[0] : 0;
};

/**
 * 한참 지난 날짜로 풀리는 달·날이고 글이 다음 해를 말하면 그 해, 아니면 0.
 * 적힌 요일(weekday)이 가까운 해와 맞으면 지난 일을 적은 것이라 0이다. 요일이 없는데 글에 올해와 다음 해가 섞였으면 모른다(UNKNOWN).
 */
export const plannedYear = ({ text, said, month, day, weekday = "" }, today) => {
  const [near] = nearDates({ month, day }, today);
  const thisYear = new Date(today).getUTCFullYear();
  if (near == null) return 0;
  if (today - near <= LONG_PAST_DAYS * DAY_MS) return nearInComing({ text, said, month, day, weekday }, near, thisYear);
  const years = [...new Set([...comingYears(text, thisYear), ...comingYears(said, thisYear)])];
  if (years.length !== 1) return 0;
  const [year] = years;
  if (weekday) return DAYS[new Date(near).getUTCDay()] === weekday ? 0 : year;
  const mixed = `${text}\n${said}`.includes(String(thisYear));
  return mixed ? UNKNOWN : year;
};

/**
 * 날짜 바로 앞에서 마지막으로 말한 해, 없으면 0. 「2027년 5월 3일(월) ~ 5월 7일(금)」처럼 해를 이미 밝힌 글에는 같은 해를 또 붙이지 않는다:
 * 한 주 점검표의 머리글 「5/3(월)」이 「2027. 5. 3.(월)」로 늘어 칸이 넘쳤다(2026-12-29 ch-36a).
 */
export const yearSaidBefore = (whole, offset) => Number([...String(whole).slice(0, offset).matchAll(/(?<![\d,])(20\d{2})(?=\s?(?:\p{L}|[.-]))/gu)].at(-1)?.[1] || 0);
