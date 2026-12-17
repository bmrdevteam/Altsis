/**
 * 하루 정리의 수업 준비 줄과 볼 기간 바꾸기. tools/defs/getMyDay.tool.js에서 옮김(도구 파일 크기 래칫).
 */

import { addDays, eventSpan, spanLabel } from "./dayAgenda.js";
import { asksPrep, saysThisWeek } from "../../routing/rules/dayAsk.js";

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

