/**
 * 본인 개인 일정과 리마인더를 만들고, 직접 만든 개인 일정을 고치거나 지운다. 화면 API와 Alter 쓰기 도구가 같은 저장 경로를 쓴다.
 * 학생 데이터와 학교 일정은 건드리지 않는다.
 */

import mongoose from "mongoose";
import { logger } from "../log/logger.js";
import { emitDomainEvent } from "../events/domainEvents.js";
import { CalendarEvent, Reminder } from "../models/index.js";
import {
  registerEventNotification,
  registerEventReminder,
  registerStandaloneReminder,
  removeEventNotification,
  removeEventReminder,
} from "./schedulerQueue.js";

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
 * @param {{ academyId: string, user: object, title: string, reminderTime: Date, memo?: string, files?: object[] }} input
 */
export const createPersonalReminder = async ({ academyId, user, title, reminderTime, memo = "", files }) => {
  const reminder = await Reminder(academyId).create({
    user: user._id,
    userId: user.userId,
    userName: user.userName,
    title,
    memo,
    reminderTime,
    files,
  });
  registerStandaloneReminder(academyId, reminder).catch((err) =>
    logger.error(`Failed to register standalone reminder: ${err.message}`)
  );
  return reminder;
};

/** 직접 만든 본인 개인 일정만 Alter가 고치거나 지운다. 동기화된 수업·메모 일정은 화면에서만 다룬다. */
export const isEditablePersonalEvent = (event, user) =>
  !!event &&
  event.scope === "personal" &&
  String(event.user) === String(user?._id) &&
  (!event.sourceType || event.sourceType === "manual") &&
  event.dismissed !== true;

/** 본인이 직접 만든 개인 일정. 아니면 null. */
export const findEditablePersonalEvent = async (academyId, user, eventId) => {
  if (!mongoose.isValidObjectId(eventId)) return null;
  const event = await CalendarEvent(academyId).findById(eventId);
  return isEditablePersonalEvent(event, user) ? event : null;
};

const refreshEventQueue = async (academyId, event) => {
  const eventId = String(event._id);
  try {
    await removeEventNotification(academyId, eventId);
    await removeEventReminder(academyId, eventId);
    if (event.scheduleStart?.enabled) await registerEventNotification(academyId, event);
    if (event.reminder?.enabled) await registerEventReminder(academyId, event);
  } catch (err) {
    logger.error(`Failed to refresh event scheduler queue: ${err.message}`);
  }
};

/**
 * 제목·시각·종일·메모만 바꾼다. 본인 일정이 아니면 null.
 * @param {{ academyId: string, user: object, eventId: string, patch: { title?: string, start?: Date, end?: Date, isAllDay?: boolean, description?: string } }} input
 */
export const updatePersonalCalendarEvent = async ({ academyId, user, eventId, patch }) => {
  const event = await findEditablePersonalEvent(academyId, user, eventId);
  if (!event) return null;
  for (const field of ["title", "start", "end", "isAllDay", "description"]) {
    if (patch[field] !== undefined) event[field] = patch[field];
  }
  event.notifySchool = false;
  await event.save();
  // 알림 대기열(Redis)을 기다리지 않는다. 지우기와 같다. Redis가 느리거나 없으면 저장 요청이
  // 끝나지 않았다(테스트에서 시간 초과로 드러남). 대기열 오류는 refreshEventQueue가 기록한다.
  refreshEventQueue(academyId, event);
  return event;
};

/** 본인 개인 일정 하나를 지운다. 반복 일정이면 반복 전체가 지워진다. 본인 일정이 아니면 null. */
export const deletePersonalCalendarEvent = async ({ academyId, user, eventId }) => {
  const event = await findEditablePersonalEvent(academyId, user, eventId);
  if (!event) return null;
  const id = String(event._id);
  removeEventNotification(academyId, id).catch((err) =>
    logger.error(`Failed to remove event notification: ${err.message}`)
  );
  removeEventReminder(academyId, id).catch((err) =>
    logger.error(`Failed to remove event reminder: ${err.message}`)
  );
  await event.deleteOne();
  return event;
};
