/**
 * 개인 일정 수정·삭제 카드에 보일 문구와 저장할 값.
 * 카드를 만들 때와 누를 때 같은 계산을 한다.
 */

import { allDayDate, allDayLabel, allDayParts, seoulDateTime, seoulLabel, seoulParts } from "./wallTime.js";

const HOUR_MS = 60 * 60 * 1000;

export const isRecurring = (event) => !!event?.recurrence?.type && event.recurrence.type !== "none";

export const eventLabel = (event) => {
  const start = new Date(event.start);
  const end = new Date(event.end);
  if (event.isAllDay) {
    const first = allDayLabel(start);
    const last = allDayLabel(end);
    return first === last ? `${first} 종일` : `${first} ~ ${last} 종일`;
  }
  // 끝이 다른 날이면(여러 날·자정 넘김) 끝 날짜까지 적어 카드와 저장이 같게 보이게 한다.
  const sameDay = seoulParts(start).date === seoulParts(end).date;
  return `${seoulLabel(start)} ~ ${sameDay ? seoulParts(end).time : seoulLabel(end)}`;
};

const CHANGE_KEYS = ["title", "date", "startTime", "endTime", "allDay", "memo"];

/** 바꿀 값과 바꾼 뒤 일정. 고칠 수 없으면 { error, summary }. */
export const planEventUpdate = (event, data) => {
  if (isRecurring(event)) {
    return { error: "INVALID_INPUT", summary: "반복 일정은 캘린더 화면에서 고쳐 주세요." };
  }
  if (!CHANGE_KEYS.some((key) => data[key] !== undefined)) {
    return { error: "INVALID_INPUT", summary: "바꿀 내용이 없습니다." };
  }
  const wasAllDay = event.isAllDay === true;
  const oldStart = new Date(event.start);
  const oldEnd = new Date(event.end);
  const date = data.date ?? (wasAllDay ? allDayParts(oldStart) : seoulParts(oldStart).date);
  const allDay = data.allDay === true || (data.allDay === undefined && !data.startTime && !data.endTime && wasAllDay);
  let start;
  let end;
  if (allDay) {
    if (data.startTime || data.endTime) {
      return { error: "INVALID_INPUT", summary: "종일 일정에는 시각을 넣을 수 없습니다." };
    }
    start = allDayDate(date);
    if (!start) return { error: "INVALID_INPUT", summary: "없는 날짜입니다." };
    const span = wasAllDay ? Math.max(0, oldEnd - oldStart) : 0;
    end = new Date(start.getTime() + span);
  } else {
    const startTime = data.startTime ?? (wasAllDay ? null : seoulParts(oldStart).time);
    if (!startTime) return { error: "INVALID_INPUT", summary: "시각이 있는 일정으로 바꾸려면 시작 시각이 필요합니다." };
    start = seoulDateTime(date, startTime);
    if (!start) return { error: "INVALID_INPUT", summary: "없는 날짜입니다." };
    // 끝 시각을 주지 않으면 원래 길이를 지킨다. 여러 날·자정을 넘는 일정도 그대로 옮겨진다.
    if (data.endTime) end = seoulDateTime(date, data.endTime);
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
  return { patch, before: eventLabel(event), after: eventLabel(patch) };
};

/** 카드를 만들 때 본 일정 상태. 누를 때 같지 않으면 카드와 다른 값이 저장되므로 멈춘다. */
export const eventPin = (event) =>
  JSON.stringify([
    String(event.title || ""),
    new Date(event.start).toISOString(),
    new Date(event.end).toISOString(),
    event.isAllDay === true,
    String(event.description || ""),
  ]);

export const CHANGED_SINCE_CARD = "카드를 만든 뒤 일정이 바뀌었습니다. 다시 요청해 주세요.";
