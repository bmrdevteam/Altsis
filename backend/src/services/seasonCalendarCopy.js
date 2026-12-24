/**
 * 학기를 복사할 때 캘린더 일정의 날짜를 새 학기 기간으로 옮기는 셈.
 * 컨트롤러가 서버 시간대의 getDay·setHours로 셈하던 것을 학교 시간대의 벽시계로 옮겼다. 서울에서는 같은 시각이 나온다.
 */
import { DEFAULT_TIME_ZONE, dateOnlyKey, fromWallClock, wallClock } from "../utils/schoolTime.js";

const DAY_MS = 24 * 60 * 60 * 1000;

/** 새 기간 시작일부터 반복 일정의 첫 회차가 오는 날(벽시계 0시). 매달은 그달에 없는 날이면 그달 말일. */
const firstDayIn = (type, startWall, periodWall) => {
  const wall = new Date(periodWall);
  if (type === "weekly") {
    wall.setUTCDate(wall.getUTCDate() + ((startWall.getUTCDay() - wall.getUTCDay() + 7) % 7));
  } else if (type === "monthly") {
    const dayOfMonth = startWall.getUTCDate();
    wall.setUTCDate(dayOfMonth);
    if (wall < periodWall) {
      wall.setUTCMonth(wall.getUTCMonth() + 1);
      wall.setUTCDate(dayOfMonth);
    }
    if (wall.getUTCDate() !== dayOfMonth) wall.setUTCDate(0);
  }
  return wall;
};

/**
 * 반복 일정을 새 학기 기간으로 옮긴다: 요일(매주)·날(매달)과 벽시계 시각은 그대로, 반복은 새 기간 끝까지.
 * @param {object} event 반복 일정(lean)
 * @param {Date} newPeriodStart 새 학기 시작(날짜 글을 Date로 — UTC 0시 정각)
 * @param {Date} newPeriodEnd 새 학기 끝
 * @param {string} [zone] 학교 시간대
 * @returns {object|null} 새 일정 값. 매일·매주·매달이 아니거나 첫 회차가 기간 끝보다 늦으면 null
 */
export const adjustRecurringEventDates = (event, newPeriodStart, newPeriodEnd, zone = DEFAULT_TIME_ZONE) => {
  const { type } = event.recurrence;
  if (!["weekly", "daily", "monthly"].includes(type)) return null;
  const eventStart = new Date(event.start);
  const duration = new Date(event.end).getTime() - eventStart.getTime();
  const startWall = wallClock(eventStart, zone);
  const periodWall = new Date(`${dateOnlyKey(newPeriodStart, zone)}T00:00:00.000Z`);
  const wall = firstDayIn(type, startWall, periodWall);
  wall.setUTCHours(startWall.getUTCHours(), startWall.getUTCMinutes(), startWall.getUTCSeconds(), startWall.getUTCMilliseconds());
  const newStart = fromWallClock(wall, zone);
  if (newStart > newPeriodEnd) return null;
  return {
    ...event,
    _id: undefined,
    start: newStart,
    end: new Date(newStart.getTime() + duration),
    recurrence: { type, endDate: newPeriodEnd },
  };
};

/**
 * 반복 없는 학교 일정을 날 수만큼 옮긴다. 시각이 있는 일정은 벽시계를 지키고(서머타임을 넘어도 같은 시각),
 * 종일 일정(UTC 0시로 저장한 날짜)과 날 수가 정수가 아닌 경우는 흐른 시간만큼 옮긴다.
 * @param {object} event 일정(lean)
 * @param {number} dayOffset 새 학기 시작 − 원래 학기 시작(일)
 * @param {string} [zone] 학교 시간대
 * @returns {object} 새 일정 값
 */
export const shiftEventByDays = (event, dayOffset, zone = DEFAULT_TIME_ZONE) => {
  const shiftMs = dayOffset * DAY_MS;
  const byWall = !event.isAllDay && Number.isInteger(dayOffset);
  const move = (value) => {
    const date = new Date(value);
    return byWall ? fromWallClock(new Date(wallClock(date, zone).getTime() + shiftMs), zone) : new Date(date.getTime() + shiftMs);
  };
  return { ...event, _id: undefined, start: move(event.start), end: move(event.end) };
};
