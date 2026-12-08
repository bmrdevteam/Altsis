/**
 * 본인 개인 일정과 리마인더를 만든다. 화면 API와 Alter 쓰기 도구가 같은 저장 경로를 쓴다.
 * 학생 데이터와 학교 일정은 건드리지 않는다.
 */

import { logger } from "../log/logger.js";
import { emitDomainEvent } from "../events/domainEvents.js";
import { CalendarEvent, Reminder } from "../models/index.js";
import { registerStandaloneReminder } from "./schedulerQueue.js";

/**
 * @param {{ academyId: string, user: object, schoolId: string, title: string, start: Date, end: Date, isAllDay?: boolean, description?: string }} input
 */
export const createPersonalCalendarEvent = async ({
  academyId,
  user,
  schoolId,
  title,
  start,
  end,
  isAllDay = false,
  description = "",
}) => {
  const calendarEvent = await CalendarEvent(academyId).create({
    title,
    description,
    start,
    end,
    isAllDay: isAllDay === true,
    scope: "personal",
    school: schoolId,
    user: user._id,
  });
  emitDomainEvent("calendar_created", {
    academyId,
    entityType: "calendarEvent",
    entityId: String(calendarEvent._id),
    actorUserId: String(user._id),
    title: calendarEvent.title,
    calendarScope: "personal",
  });
  return calendarEvent;
};

/**
 * 등록 시점에는 알림을 보내지 않는다. 스케줄러가 리마인더 시각에 한 번 보낸다.
 * @param {{ academyId: string, user: object, title: string, reminderTime: Date, memo?: string }} input
 */
export const createPersonalReminder = async ({ academyId, user, title, reminderTime, memo = "" }) => {
  const reminder = await Reminder(academyId).create({
    user: user._id,
    userId: user.userId,
    userName: user.userName,
    title,
    memo,
    reminderTime,
  });
  registerStandaloneReminder(academyId, reminder).catch((err) =>
    logger.error(`Failed to register standalone reminder: ${err.message}`)
  );
  return reminder;
};
