/**
 * 반복 일정: 모델이 준 반복(매일·매주 요일·매달, 끝 날짜)을 캘린더 화면 폼과 같은 저장 값(recurrence)으로 바꾸고,
 * 카드와 읽기 결과에 같은 말로 적는다. 날짜 셈은 코드가 한다(모델은 요일을 셈하지 않는다).
 *
 * 화면 폼과 같게 하는 것:
 *  - 매주인데 요일을 고르지 않으면 시작 날짜의 요일 하나(화면이 자동으로 고르는 값).
 *  - 끝 날짜를 말하지 않으면 학기 끝(화면 기본값). 학기 끝이 시작보다 이르면 끝 없이 둔다.
 * 다른 것: 끝 날짜는 그날 한국 시간 마지막 순간으로 둔다. 화면은 UTC 자정(한국 9시)으로 두어, 매일·매달 반복에서
 * 9시 뒤 일정은 끝 날짜 당일 회차가 빠진다. "12월 20일까지"는 그날을 넣는다는 말이므로 그날 끝까지로 저장한다.
 */

import { sayAs } from "../../core/say.js";
import { z } from "zod";
import { allDayDate, allDayLabel, allDayParts, DATE_RE, seoulParts, seoulRangeEdge } from "./wallTime.js";

export const WEEKDAYS = ["일", "월", "화", "수", "목", "금", "토"];
const DAY_KEYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"]; // 요일 낱말 열쇠(read.weekday.*)
export const isRecurring = (event) => !!event?.recurrence?.type && event.recurrence.type !== "none";

const TYPE = { day: "daily", week: "weekly", month: "monthly" };
const DAY_MS = 24 * 60 * 60 * 1000;

export const repeatInput = z
  .object({
    every: z.enum(["day", "week", "month"]),
    days: z.array(z.enum(["월", "화", "수", "목", "금", "토", "일"])).max(7).optional(),
    until: z.string().regex(DATE_RE, "날짜는 YYYY-MM-DD 형식입니다.").optional(),
  })
  .strict()
  .describe("반복(days는 매주 요일, until 없으면 학기 끝)");

const weekdayOf = (date) => allDayDate(date)?.getUTCDay();
const addDays = (date, n) => new Date(allDayDate(date).getTime() + n * DAY_MS).toISOString().slice(0, 10);

/**
 * @param {{ every: "day"|"week"|"month", days?: string[], until?: string }} repeat
 * @param {string} first 첫 날짜(YYYY-MM-DD)
 * @param {string} [seasonEnd] 학기 끝(YYYY-MM-DD…). 끝 날짜를 말하지 않았을 때 쓴다.
 * @returns {{ first: string, until: string, moved: boolean, recurrence: { type: string, days: number[], endDate?: Date } } | { error: string, summary: string }}
 *   first: 요일이 맞지 않으면 그 뒤 첫 맞는 날로 옮긴 첫 날짜. until: 저장한 끝 날짜(없으면 "").
 */
export const planRepeat = (repeat, first, seasonEnd = "", at = undefined) => {
  const type = TYPE[repeat?.every];
  if (!type || allDayDate(first) == null) return { error: "INVALID_INPUT", summary: "반복을 읽지 못했습니다." };
  let days = [];
  let start = first;
  if (type === "weekly") {
    days = [...new Set((repeat.days || []).map((day) => WEEKDAYS.indexOf(day)).filter((n) => n >= 0))].sort();
    if (!days.length) days = [weekdayOf(first)];
    // 첫 날짜의 요일이 반복 요일이 아니면 그 뒤 첫 맞는 날이 첫 회차다(카드와 저장이 같게 코드가 옮긴다).
    for (let i = 0; i < 7 && !days.includes(weekdayOf(start)); i += 1) start = addDays(start, 1);
  }
  const season = String(seasonEnd || "").slice(0, 10);
  const until = repeat.until || (DATE_RE.test(season) && season >= start ? season : "");
  if (until && until < start) {
    return { error: "INVALID_INPUT", summary: "반복 끝 날짜가 첫 날짜보다 이릅니다." };
  }
  const endDate = until ? seoulRangeEdge(until, "end", at) : null;
  if (until && !endDate) return { error: "INVALID_INPUT", summary: "반복 끝 날짜가 없는 날짜입니다." };
  return {
    first: start,
    until,
    moved: start !== first,
    recurrence: { type, days, ...(endDate ? { endDate } : {}) },
  };
};

/** "매주 월·수, 2027년 2월 26일 (금)까지". 저장된 recurrence(또는 planRepeat 결과)를 같은 말로 적는다. */
export const repeatLabel = (recurrence, start, at) => {
  if (!isRecurring({ recurrence })) return "";
  const days = Array.isArray(recurrence.days) ? recurrence.days.filter((n) => Number.isInteger(n) && n >= 0 && n <= 6) : [];
  let head = "";
  let named = [];
  if (recurrence.type === "daily") head = "매일";
  else if (recurrence.type === "weekly") {
    named = days.length ? days : start ? [weekdayOf(seoulParts(new Date(start), at).date)] : [];
    head = named.length ? `매주 ${[...named].sort().map((n) => WEEKDAYS[n]).join("·")}` : "매주";
  } else if (recurrence.type === "monthly") {
    head = start ? `매달 ${Number(seoulParts(new Date(start), at).date.slice(8))}일` : "매달";
  } else return "";
  // 글은 그대로 두고 종류만 붙인다(다른 언어 화면의 카드 값 — core/say.js sayAs). 요일은 낱말 열쇠, 끝 날짜는 값(YYYY-MM-DD).
  const kind = `say.value.repeat${recurrence.type === "daily" ? "Daily" : recurrence.type === "weekly" ? "Weekly" : "Monthly"}${(recurrence.type === "weekly" && !named.length) || (recurrence.type === "monthly" && !start) ? "Any" : ""}`;
  const params = recurrence.type === "weekly" && named.length ? { daysSays: [...named].sort().map((n) => `read.weekday.${DAY_KEYS[n]}`).join(",") } : recurrence.type === "monthly" && start ? { date: Number(seoulParts(new Date(start), at).date.slice(8)) } : {};
  if (!recurrence.endDate) return sayAs(`${head}, 끝 날짜 없음`, `${kind}Open`, params).text;
  const lastDay = allDayParts(new Date(recurrence.endDate), at);
  return sayAs(`${head}, ${allDayLabel(allDayDate(lastDay), at)}까지`, kind, { ...params, dayTo: lastDay }).text;
};

const OCCURRENCE_DAY_LIMIT = 400;
const WEEKEND_LABEL_CAP = 4;

// 반복 규칙에 따라 그날에 회차가 있는가. first는 첫 회차 날짜(YYYY-MM-DD).
const occursOn = (recurrence, first, day) => {
  if (recurrence.type === "daily") return true;
  if (recurrence.type === "weekly") {
    const days = Array.isArray(recurrence.days) && recurrence.days.length ? recurrence.days : [weekdayOf(first)];
    return days.includes(weekdayOf(day));
  }
  if (recurrence.type === "monthly") return day.slice(8) === first.slice(8);
  return day === first;
};

/**
 * 일정이 실제로 걸리는 날 가운데 주말인 날: [{ t, label: "1월 2일(토)" }] (앞에서 네 개까지).
 * 카드 글에서 날짜를 훑으면 "1월 31일(일)까지" 같은 반복 끝 날짜나 고치기 전 날짜도 주말로 읽혀서(2026-12-12 측정),
 * 쓰기 도구가 저장할 값으로 회차를 직접 센다. t는 그날 UTC 자정(core/koDates.weekendDates와 같은 꼴).
 * @param {{ start?: Date|string, end?: Date|string, recurrence?: object|null }} event
 */
export const weekendDaysOf = ({ start, end, recurrence } = {}, at = undefined) => {
  if (!start) return [];
  const first = seoulParts(new Date(start), at).date;
  if (allDayDate(first) == null) return [];
  let dates = [];
  if (!isRecurring({ recurrence })) {
    const last = end ? seoulParts(new Date(end), at).date : first;
    dates = [...new Set([first, last])];
  } else {
    const until = recurrence.endDate ? allDayParts(new Date(recurrence.endDate), at) : addDays(first, 365);
    for (let i = 0, day = first; i < OCCURRENCE_DAY_LIMIT && day <= until; i += 1, day = addDays(day, 1)) {
      if (occursOn(recurrence, first, day)) dates.push(day);
    }
  }
  return dates
    .filter((day) => [0, 6].includes(weekdayOf(day)))
    .slice(0, WEEKEND_LABEL_CAP)
    .map((day) => {
      const date = allDayDate(day);
      return { t: date.getTime(), label: `${date.getUTCMonth() + 1}월 ${date.getUTCDate()}일(${WEEKDAYS[date.getUTCDay()]})` };
    });
};
