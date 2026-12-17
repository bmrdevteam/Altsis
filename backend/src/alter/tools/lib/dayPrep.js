/**
 * 하루 정리의 수업 준비 줄과 볼 기간 바꾸기. tools/defs/getMyDay.tool.js에서 옮김(도구 파일 크기 래칫).
 */

import { addDays, eventSpan, spanLabel } from "./dayAgenda.js";
import { seoulDateTime } from "./wallTime.js";
import { asksPrep, saidDaySpan, saysThisWeek } from "../../routing/rules/dayAsk.js";

/** YYYY-MM-DD의 요일(0=일). 날짜만 셈하므로 시간대와 상관없다. */
export const weekdayOf = (date) => {
  const [y, m, d] = String(date).split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
};
export const PREP_LIMIT = 4;

/**
 * 오늘(또는 보는 첫날)부터 until까지 내 수업을 수업 이름별로 묶어 준비할 차례로 준다.
 * "2학년 과학: 12월 14일(월) 11:25부터 3번" — 가장 가까운 수업이 앞이다. 지난 수업은 넣지 않는다.
 * @returns {{ lines: string[], nearest: string }}
 */
export const classPrepLines = (events = [], fromDay, untilDay, limit = PREP_LIMIT) => {
  const groups = new Map();
  for (const item of events) {
    if (item?.kind !== "class") continue;
    const span = eventSpan(item);
    if (!span || span.from < fromDay || span.from > untilDay) continue;
    const name = String(item.title || "").trim();
    if (!name) continue;
    const group = groups.get(name);
    if (group) group.count += 1;
    else groups.set(name, { name, first: item, count: 1 });
  }
  const ordered = [...groups.values()];
  const lines = ordered
    .slice(0, limit)
    // 조사 고정: "부터"는 앞말 받침과 상관없다.
    .map(({ name, first, count }) => `${name}: ${spanLabel(first)}${count > 1 ? `부터 ${count}번` : ""}`);
  if (ordered.length > limit) lines.push(`그 밖의 수업 ${ordered.length - limit}개`);
  const nearest = ordered.length ? `${spanLabel(ordered[0].first)} 「${ordered[0].name}」` : "";
  return { lines, nearest };
};

/**
 * 한 주를 봐 달라는데 그 주의 학교 날(월~금)이 모두 지났고 준비를 묻는 말이면, 준비는 다음 주가 대상이다.
 * 토요일에 "이번 주 수업 준비"를 물었더니 이미 끝난 월~금 수업을 준비 목록으로 냈다(#757).
 * 다음 주 월요일을 돌려준다. 바꿀 일이 아니면 "".
 */
export const prepWeekShift = ({ from, days, today, message }) => {
  if (days < 5 || from > today || !asksPrep(message)) return "";
  const to = addDays(from, days - 1);
  for (let day = today; day <= to; day = addDays(day, 1)) {
    const w = weekdayOf(day);
    if (w >= 1 && w <= 5) return "";
  }
  let next = addDays(today, 1);
  while (weekdayOf(next) !== 1) next = addDays(next, 1);
  return next;
};


/**
 * 「이번 주」를 월~일로 읽으려 하면 캘린더 화면(주간 보기 일~토)과 같은 오늘이 든 일~토로 읽는다(#901).
 * 12/13(일) 지난 월~일, 12/15(화) 12/14~12/20으로 읽어 캘린더의 12/13~12/19와 어긋나고 12/13 일정이 빠졌다.
 * 바꿀 첫날(일요일)을 돌려준다. 바꿀 일이 아니면 "". 준비를 묻는 말은 prepWeekShift가 다음 주로 본다.
 */
export const calendarWeekShift = ({ from, days, today, message }) => {
  const start = addDays(today, -weekdayOf(today)), said = String(message || "");
  if (days < 5 || from === start || !saysThisWeek(said) || asksPrep(said)) return "";
  return from <= today && addDays(from, days - 1) >= today ? start : "";
};

const nearKey = (month, day, today) => {
  const year = Number(String(today).slice(0, 4));
  const keys = [year - 1, year, year + 1].map((y) => `${y}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`);
  const gap = (key) => Math.abs(Date.parse(key) - Date.parse(today));
  return keys.filter((key) => !Number.isNaN(Date.parse(key))).sort((a, b) => gap(a) - gap(b))[0] || "";
};

/**
 * 사용자가 말한 기간(「12월 21일부터 25일까지」)을 읽을 첫날과 날 수로. 모델이 준 date·days보다 앞선다
 * (r6 db-week: 21~25일을 물었는데 달력 한 주 20~26일로 읽음). 7일이 넘거나 거꾸로면 null(모델 인자를 그대로 씀).
 * @returns {{ from: string, days: number } | null}
 */
export const saidSpanDays = (message, today) => {
  const span = saidDaySpan(message);
  const from = span && nearKey(span.month, span.day, today);
  let to = span && nearKey(span.endMonth, span.endDay, today);
  if (!from || !to) return null;
  if (to < from) to = `${Number(to.slice(0, 4)) + 1}${to.slice(4)}`;
  const days = Math.round((Date.parse(to) - Date.parse(from)) / 86400000) + 1;
  return days >= 1 && days <= 7 ? { from, days } : null;
};

/**
 * get_my_day가 읽을 첫날·날 수. 사용자가 말한 기간이 모델 인자보다 앞서고(said), 그다음 모델의 date·days(1~7), 없으면 오늘 하루.
 * 기간 바꾸기(shifted)로 다시 부른 것은 말한 기간을 보지 않는다.
 */
export const viewSpan = (args = {}, today, message) => {
  const said = args.shifted ? null : saidSpanDays(message, today);
  const from = said?.from || (args.date && seoulDateTime(args.date, "00:00") ? args.date : today);
  const days = said?.days || (Number.isInteger(args.days) ? Math.min(7, Math.max(1, args.days)) : 1);
  return { from, days, said };
};
