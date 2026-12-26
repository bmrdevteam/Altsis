import { addDays, todayKey, weekdayOf } from "i18n/schoolTime";
import type { TSampleContext, TSampleDay } from "./types";

const WEEKDAYS = "일월화수목금토";
const DEFAULT_SCHOOL = "○○학교";

const dayOf = (key: string): TSampleDay => {
  const [year, month, date] = key.split("-").map(Number);
  const name = WEEKDAYS[weekdayOf(key) ?? 0];
  return { key, full: `${year}년 ${month}월 ${date}일(${name})`, short: `${month}월 ${date}일(${name})`, brief: `${month}/${date}(${name})`, month };
};

/** 견본에 넣을 학교 이름과 날. 토·일이면 다음 월요일로 미룬다. */
export const sampleContext = (school?: string, today: string = todayKey()): TSampleContext => ({
  school: school?.trim() || DEFAULT_SCHOOL,
  // 학년도는 3월에 시작한다
  year: Number(today.slice(0, 4)) - (Number(today.slice(5, 7)) < 3 ? 1 : 0),
  day: (after) => {
    const key = addDays(today, after) ?? today;
    const weekday = weekdayOf(key);
    return dayOf(addDays(key, weekday === 6 ? 2 : weekday === 0 ? 1 : 0) ?? key);
  },
});
