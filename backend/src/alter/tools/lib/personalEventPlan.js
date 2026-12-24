/**
 * 개인 일정 수정·삭제 카드에 보일 문구와 저장할 값.
 * 카드를 만들 때와 누를 때 같은 계산을 한다.
 */

import { eventAlertWords, planAlert } from "./eventAlerts.js";
import { allDayDate, allDayLabel, allDayParts, seoulDateTime, seoulLabel, seoulParts } from "./wallTime.js";
import { isRecurring, planRepeat, repeatLabel } from "./eventRepeat.js";
import { saidPieces, sayAs, sayParts } from "../../core/say.js";

export { isRecurring };

const HOUR_MS = 60 * 60 * 1000;


export const eventLabel = (event, at) => {
  const start = new Date(event.start);
  const end = new Date(event.end);
  // 글은 그대로이고, 옆에 날짜 값(ISO)을 실어 다른 언어 화면이 그 언어의 날짜로 그린다(core/say.js sayAs — saidOf(글)로 찾는다).
  if (event.isAllDay) {
    const first = allDayLabel(start, at);
    const last = allDayLabel(end, at);
    const days = { day: start.toISOString().slice(0, 10), dayTo: end.toISOString().slice(0, 10) };
    return first === last ? sayAs(`${first} 종일`, "say.value.allDay", { day: days.day }).text : sayAs(`${first} ~ ${last} 종일`, "say.value.allDayRange", days).text;
  }
  // 끝이 다른 날이면(여러 날·자정 넘김) 끝 날짜까지 적어 카드와 저장이 같게 보이게 한다.
  const sameDay = seoulParts(start, at).date === seoulParts(end, at).date;
  const text = `${seoulLabel(start, at)} ~ ${sameDay ? seoulParts(end, at).time : seoulLabel(end, at)}`;
  return sayAs(text, sameDay ? "say.value.timeRange" : "say.value.atRange", { at: start.toISOString(), [sameDay ? "until" : "to"]: end.toISOString() }).text;
};

const CHANGE_KEYS = ["title", "date", "endDate", "startTime", "endTime", "allDay", "memo", "repeat", "remindBefore"];

/**
 * 반복 일정에 date를 주면 반복 전체를 그날로 옮기는지, 한 회차만 옮기는지 갈라지지 않는다.
 * 한 회차만이면 occurrence(그 회차 날짜)를 쓴다(#762: 반복에서 그 회차를 빼고 일정 한 건으로 둔다).
 */
export const ONE_OCCURRENCE =
  "반복 일정에는 date를 쓸 수 없습니다. 한 회차만 옮기거나 바꾸려면 occurrence에 그 회차의 원래 날짜(YYYY-MM-DD)를 넣고, 옮길 날짜가 다르면 date도 함께 넣으세요(다른 회차는 그대로). 반복 전체를 바꾸려면 date 없이 시각·repeat만 바꾸세요.";

/** 일정 글과 반복 글. "2026년 12월 14일 (월) 09:00 ~ 10:00, 매주 월·수, 2027년 2월 26일 (금)까지" */
export const eventLabelWithRepeat = (event, at) => {
  const repeat = repeatLabel(event.recurrence, event.start, at);
  return repeat ? sayParts(`${eventLabel(event, at)}, ${repeat}`, [...saidPieces(eventLabel(event, at)), ...saidPieces(repeat)]) : eventLabel(event, at);
};

/**
 * 바꿀 값과 바꾼 뒤 일정. 고칠 수 없으면 { error, summary }.
 * 반복 일정은 반복 전체를 고친다. data.repeat가 있으면 반복을 그 값으로 바꾼다(끝 날짜는 propose가 채운다).
 */
export const planEventUpdate = (event, data, at) => {
  if (isRecurring(event) && data.date !== undefined) return { error: "INVALID_INPUT", summary: ONE_OCCURRENCE };
  // 여러 날 일정의 마지막 날(#785). 없으면 고치기에서 종료일을 바꿀 길이 없어, 만든 여러 날 일정을 늘리거나 줄이지 못했다.
  if (data.endDate !== undefined && (isRecurring(event) || data.repeat)) {
    return { error: "INVALID_INPUT", summary: "반복 일정은 하루 안의 일정만 됩니다(캘린더 화면도 같습니다). 여러 날로 바꾸려면 반복을 없앤 일정이어야 합니다." };
  }
  if (!CHANGE_KEYS.some((key) => data[key] !== undefined)) {
    return { error: "INVALID_INPUT", summary: "바꿀 내용이 없습니다." };
  }
  const wasAllDay = event.isAllDay === true;
  const oldStart = new Date(event.start);
  const oldEnd = new Date(event.end);
  const date = data.date ?? (wasAllDay ? allDayParts(oldStart, at) : seoulParts(oldStart, at).date);
  const allDay = data.allDay === true || (data.allDay === undefined && !data.startTime && !data.endTime && wasAllDay);
  let start;
  let end;
  if (allDay) {
    if (data.startTime || data.endTime) {
      return { error: "INVALID_INPUT", summary: "종일 일정에는 시각을 넣을 수 없습니다." };
    }
    start = allDayDate(date);
    if (!start) return { error: "INVALID_INPUT", summary: "없는 날짜입니다." };
    if (data.endDate !== undefined) {
      // 종일 일정의 끝은 마지막 날 0시로 저장한다(만들기·캘린더 화면과 같다).
      end = allDayDate(data.endDate);
      if (!end) return { error: "INVALID_INPUT", summary: "없는 날짜입니다." };
      if (end < start) return { error: "INVALID_INPUT", summary: "마지막 날이 첫날보다 이릅니다." };
    } else {
      const span = wasAllDay ? Math.max(0, oldEnd - oldStart) : 0;
      end = new Date(start.getTime() + span);
    }
  } else {
    const startTime = data.startTime ?? (wasAllDay ? null : seoulParts(oldStart, at).time);
    if (!startTime) return { error: "INVALID_INPUT", summary: "시각이 있는 일정으로 바꾸려면 시작 시각이 필요합니다." };
    start = seoulDateTime(date, startTime, at);
    if (!start) return { error: "INVALID_INPUT", summary: "없는 날짜입니다." };
    // 끝 시각을 주지 않으면 원래 길이를 지킨다. 여러 날·자정을 넘는 일정도 그대로 옮겨진다.
    if (data.endDate !== undefined) end = seoulDateTime(data.endDate, data.endTime ?? (wasAllDay ? startTime : seoulParts(oldEnd, at).time), at);
    else if (data.endTime) end = seoulDateTime(date, data.endTime, at);
    else if (!wasAllDay) end = new Date(start.getTime() + Math.max(0, oldEnd - oldStart));
    else end = new Date(start.getTime() + HOUR_MS);
    if (!end || end <= start) return { error: "INVALID_INPUT", summary: "끝 시각이 시작 시각보다 늦어야 합니다." };
  }
  const patch = {
    title: data.title ?? event.title,
    start,
    end,
    isAllDay: allDay,
    description: data.memo ?? event.description ?? "",
  };
  if (data.repeat) {
    const rule = planRepeat(data.repeat, date, "", at);
    if (rule.error) return rule;
    // 요일을 바꾸면 첫 회차가 그 주의 맞는 요일로 옮겨진다. 시각·길이는 그대로 둔다.
    if (rule.moved) {
      const shift = allDayDate(rule.first).getTime() - allDayDate(date).getTime();
      patch.start = new Date(patch.start.getTime() + shift);
      patch.end = new Date(patch.end.getTime() + shift);
    }
    patch.recurrence = rule.recurrence;
  }
  // 알림(#769): 일정 시작 알림과 리마인더를 화면 선택지대로 바꾼다. 바꾸지 않으면 건드리지 않는다.
  const alert = planAlert(data.remindBefore, allDay);
  if (alert?.error) return alert;
  if (alert) {
    patch.reminder = alert.reminder;
    patch.scheduleStart = alert.scheduleStart;
  }
  const after = { ...patch, recurrence: patch.recurrence || event.recurrence };
  return {
    patch,
    ...(alert ? { alertBefore: eventAlertWords(event), alertAfter: alert.text } : {}),
    before: eventLabelWithRepeat(event, at),
    after: eventLabelWithRepeat(after, at),
  };
};

/** 카드를 만들 때 본 일정 상태. 누를 때 같지 않으면 카드와 다른 값이 저장되므로 멈춘다. */
export const eventPin = (event, at) =>
  JSON.stringify([
    String(event.title || ""),
    new Date(event.start).toISOString(),
    new Date(event.end).toISOString(),
    event.isAllDay === true,
    String(event.description || ""),
    // 반복은 반복 일정에만 적는다(반복 아닌 일정의 pin은 예전과 같다).
    ...(isRecurring(event) ? [repeatLabel(event.recurrence, event.start, at)] : []),
  ]);

export const CHANGED_SINCE_CARD = "카드를 만든 뒤 일정이 바뀌었습니다. 다시 요청해 주세요.";
