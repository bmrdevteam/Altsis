/**
 * Scheduler Queue Service
 * @namespace Services.SchedulerQueue
 *
 * @description Redis Sorted Set 기반 스케줄러 큐 관리
 * Event start notifications와 reminders를 Sorted Set으로 관리하여
 * 폴링 대신 시간 기반 조회로 효율적으로 처리
 */

import { client } from "../_database/redis/index.js";
import {
  CalendarEvent,
  NotificationSetting,
  Reminder,
} from "../models/index.js";
import { conn } from "../_database/mongodb/index.js";
import { logger } from "../log/logger.js";
import { recurrenceSpans } from "../utils/calendarRecurrence.js";
import { schoolTimeZone } from "../utils/schoolTime.js";
import { loadSchoolTimeZone } from "./academyTimeZone.js";

const NOTIFICATIONS_KEY = "scheduler:notifications";
const REMINDERS_KEY = "scheduler:reminders";
const REVERSE_INDEX_TTL = 7 * 24 * 60 * 60; // 7일

// ========== Helper: getNextRecurringInstance ==========

/**
 * 반복 일정의 다음 발생 시각을 계산
 * @param {Object} event - CalendarEvent document
 * @param {Date} fromTime - 이 시각 이후의 다음 인스턴스를 찾음
 * @param {string} [zone] - 학교 시간대(없으면 서울)
 * @returns {Date|null} 다음 인스턴스 시작 시각, 없으면 null
 */
export function getNextRecurringInstance(event, fromTime, zone) {
  // 회차는 캘린더 화면과 같은 utils/calendarRecurrence.js로 센다(#2535). 빼낸 회차(exdates, #762)는 건너뛴다.
  const type = event.recurrence?.type;
  if (!type || type === "none") return null;
  const from = new Date(new Date(fromTime).getTime() + 1);
  const horizon = new Date(from.getTime() + NEXT_HORIZON_MS);
  const span = recurrenceSpans(event, from, horizon, { zone }).find((s) => s.start > fromTime);
  return span ? span.start : null;
}

const NEXT_HORIZON_MS = 400 * 24 * 60 * 60 * 1000;

// ========== 일정 리마인더의 시각 ==========

const FALLBACK_REMINDER_MINUTES = 15;

/**
 * 이 일정의 리마인더를 몇 분 전에 울릴지. 「기본 설정」이면 일정 주인의 알림 설정을 여기서 읽는다.
 * 부르는 쪽이 넘기게 하면 빠뜨린 곳이 15분으로 등록된다.
 * @param {string} academyId
 * @param {Object} event - CalendarEvent document
 * @returns {Promise<number>}
 */
async function eventReminderMinutes(academyId, event) {
  if (!event.reminder.useDefault) return event.reminder.minutesBefore || FALLBACK_REMINDER_MINUTES;
  const setting = await NotificationSetting(academyId).findOne({ user: event.user }).select("settings.eventReminderDefault").lean();
  return setting?.settings?.eventReminderDefault || FALLBACK_REMINDER_MINUTES;
}

/**
 * 울리는 순간(dueAt)부터 일정 시작까지 남은 분. 알림 글에 쓴다.
 * 설정은 등록한 뒤에 바뀔 수 있어, 설정값이 아니라 실제로 남은 시간을 센다.
 * @param {Object} event - CalendarEvent document
 * @param {number} dueAt - 큐에 적힌 시각(ms)
 * @param {string} [zone] - 학교 시간대(없으면 서울)
 * @returns {number}
 */
export function minutesUntilStart(event, dueAt, zone) {
  const start = getNextRecurringInstance(event, new Date(dueAt), zone) ?? new Date(event.start);
  return Math.max(0, Math.round((start.getTime() - dueAt) / 60000));
}

/** 앞으로 울릴 수 있는, 직접 만든 시간 일정의 조건. 반복 없는 것과 반복하는 것으로 나눈다. */
const upcomingManualEvents = (now) => ({
  single: {
    sourceType: { $in: ["manual", null] },
    isAllDay: false,
    $or: [
      { "recurrence.type": "none" },
      { "recurrence.type": { $exists: false } },
      { recurrence: { $exists: false } },
    ],
    start: { $gt: now },
  },
  recurring: {
    sourceType: { $in: ["manual", null] },
    isAllDay: false,
    "recurrence.type": { $in: ["daily", "weekly", "monthly"] },
    $or: [
      { "recurrence.endDate": { $gte: now } },
      { "recurrence.endDate": { $exists: false } },
      { "recurrence.endDate": null },
    ],
  },
});

/**
 * 「기본 리마인더 시간」을 바꾸면 그 설정을 따르는 일정을 새 시각으로 다시 건다.
 * 같은 회차의 큐 항목은 글이 같아 시각만 바뀐다. 새 시각이 이미 지났으면 전에 건 시각에 울린다.
 * @param {string} academyId
 * @param {unknown} userId
 */
export async function refreshDefaultReminders(academyId, userId) {
  try {
    const { single, recurring } = upcomingManualEvents(new Date());
    const events = await CalendarEvent(academyId)
      .find({ user: userId, "reminder.enabled": true, "reminder.useDefault": true, $and: [{ $or: [single, recurring] }] })
      .lean();
    if (events.length === 0) return;
    const zone = await loadSchoolTimeZone(academyId);
    for (const event of events) await registerEventReminder(academyId, event, { zone });
  } catch (err) {
    logger.error(`refreshDefaultReminders failed: ${err.message}`);
  }
}

// ========== Internal Helpers ==========

/**
 * Sorted Set member 문자열 생성
 */
function buildMember({ academyId, type, eventId, reminderId, instanceDate }) {
  const obj = { academyId, type };
  if (eventId) obj.eventId = eventId;
  if (reminderId) obj.reminderId = reminderId;
  if (instanceDate) obj.instanceDate = instanceDate;
  return JSON.stringify(obj);
}

/**
 * Sorted Set에 추가하고 역인덱스도 함께 관리
 */
async function addToSortedSet(sortedSetKey, academyId, entityId, member, score) {
  await client.v4.zAdd(sortedSetKey, { score, value: member });
  if (entityId) {
    const reverseKey = `scheduler:event-members:${academyId}:${entityId}`;
    await client.v4.sAdd(reverseKey, `${sortedSetKey}::${member}`);
    await client.v4.expire(reverseKey, REVERSE_INDEX_TTL);
  }
}

/**
 * 역인덱스를 이용해 특정 엔티티의 모든 Sorted Set 항목 삭제
 */
async function removeEntriesByEntityId(academyId, entityId) {
  const reverseKey = `scheduler:event-members:${academyId}:${entityId}`;
  try {
    const entries = await client.v4.sMembers(reverseKey);
    if (entries.length > 0) {
      // entries 형식: "sortedSetKey::memberJson"
      for (const entry of entries) {
        const separatorIdx = entry.indexOf("::");
        if (separatorIdx === -1) continue;
        const setKey = entry.substring(0, separatorIdx);
        const member = entry.substring(separatorIdx + 2);
        await client.v4.zRem(setKey, member);
      }
      await client.v4.del(reverseKey);
    }
  } catch (err) {
    logger.error(`removeEntriesByEntityId failed: ${err.message}`);
  }
}

// ========== Queue Management Functions ==========

/**
 * 이벤트 시작 알림을 Sorted Set에 등록
 * @param {string} academyId
 * @param {Object} event - CalendarEvent document
 * @param {{ zone?: string }} [options] zone: 학교 시간대(주지 않으면 반복 일정일 때 학원에서 읽는다)
 */
export async function registerEventNotification(academyId, event, { zone } = {}) {
  try {
    if (!event || event.isAllDay) return;
    if (event.sourceType && event.sourceType !== "manual") return;
    // 일정 시작 알림 옵트인 (기본 OFF; 필드 없으면 미등록)
    if (event.scheduleStart?.enabled !== true) return;

    const now = new Date();
    const recurrenceType = event.recurrence?.type;

    if (!recurrenceType || recurrenceType === "none") {
      // 비반복: 이벤트 시작 시각에 등록
      const startTime = new Date(event.start).getTime();
      if (startTime <= now.getTime()) return;

      const member = buildMember({
        academyId,
        type: "eventStart",
        eventId: String(event._id),
      });
      await addToSortedSet(
        NOTIFICATIONS_KEY,
        academyId,
        String(event._id),
        member,
        startTime
      );
    } else {
      // 반복: 다음 인스턴스만 등록
      const eventZone = zone ?? (await loadSchoolTimeZone(academyId));
      const nextInstance = getNextRecurringInstance(event, now, eventZone);
      if (!nextInstance) return;

      const member = buildMember({
        academyId,
        type: "eventStart",
        eventId: String(event._id),
        instanceDate: nextInstance.toISOString().split("T")[0],
      });
      await addToSortedSet(
        NOTIFICATIONS_KEY,
        academyId,
        String(event._id),
        member,
        nextInstance.getTime()
      );
    }
  } catch (err) {
    logger.error(`registerEventNotification failed: ${err.message}`);
  }
}

/**
 * 이벤트의 모든 알림 항목을 Sorted Set에서 제거
 * @param {string} academyId
 * @param {string} eventId
 */
export async function removeEventNotification(academyId, eventId) {
  try {
    await removeEntriesByEntityId(academyId, eventId);
  } catch (err) {
    logger.error(`removeEventNotification failed: ${err.message}`);
  }
}

/**
 * 이벤트 기반 리마인더를 Sorted Set에 등록
 * @param {string} academyId
 * @param {Object} event - CalendarEvent document
 * @param {{ zone?: string }} [options] zone: 학교 시간대(주지 않으면 반복 일정일 때 학원에서 읽는다)
 */
export async function registerEventReminder(academyId, event, { zone } = {}) {
  try {
    if (!event || event.isAllDay) return;
    if (!event.reminder?.enabled) return;
    if (event.sourceType && event.sourceType !== "manual") return;

    const minutesBefore = await eventReminderMinutes(academyId, event);

    const now = new Date();
    const recurrenceType = event.recurrence?.type;

    if (!recurrenceType || recurrenceType === "none") {
      // 비반복
      const eventStart = new Date(event.start);
      const reminderTime = new Date(
        eventStart.getTime() - minutesBefore * 60 * 1000
      );
      if (reminderTime.getTime() <= now.getTime()) return;

      const member = buildMember({
        academyId,
        type: "eventReminder",
        eventId: String(event._id),
      });
      await addToSortedSet(
        REMINDERS_KEY,
        academyId,
        String(event._id),
        member,
        reminderTime.getTime()
      );
    } else {
      // 반복: 다음 인스턴스의 리마인더 시각 계산
      const eventZone = zone ?? (await loadSchoolTimeZone(academyId));
      const nextInstance = getNextRecurringInstance(event, now, eventZone);
      if (!nextInstance) return;

      let reminderTime = new Date(
        nextInstance.getTime() - minutesBefore * 60 * 1000
      );

      // 리마인더 시각이 이미 지났으면 다음 인스턴스로
      if (reminderTime.getTime() <= now.getTime()) {
        const nextNextInstance = getNextRecurringInstance(event, nextInstance, eventZone);
        if (!nextNextInstance) return;
        reminderTime = new Date(
          nextNextInstance.getTime() - minutesBefore * 60 * 1000
        );
        if (reminderTime.getTime() <= now.getTime()) return;

        const member = buildMember({
          academyId,
          type: "eventReminder",
          eventId: String(event._id),
          instanceDate: nextNextInstance.toISOString().split("T")[0],
        });
        await addToSortedSet(
          REMINDERS_KEY,
          academyId,
          String(event._id),
          member,
          reminderTime.getTime()
        );
      } else {
        const member = buildMember({
          academyId,
          type: "eventReminder",
          eventId: String(event._id),
          instanceDate: nextInstance.toISOString().split("T")[0],
        });
        await addToSortedSet(
          REMINDERS_KEY,
          academyId,
          String(event._id),
          member,
          reminderTime.getTime()
        );
      }
    }
  } catch (err) {
    logger.error(`registerEventReminder failed: ${err.message}`);
  }
}

/**
 * 이벤트의 모든 리마인더 항목을 Sorted Set에서 제거
 * (removeEventNotification과 같은 역인덱스 사용)
 * @param {string} academyId
 * @param {string} eventId
 */
export async function removeEventReminder(academyId, eventId) {
  // removeEventNotification이 역인덱스 전체를 삭제하므로
  // 별도 호출은 이미 역인덱스가 삭제된 후에는 no-op
  // 하지만 안전하게 동일 로직 실행
  try {
    await removeEntriesByEntityId(academyId, eventId);
  } catch (err) {
    logger.error(`removeEventReminder failed: ${err.message}`);
  }
}

/**
 * 독립 리마인더의 큐 항목. 시각과 상관없이 리마인더 하나에 늘 같은 글이라, 넣기(zAdd)는 있던 항목의 시각만 바꾸고
 * 지우기(zRem)는 명령 하나로 끝난다. 역인덱스를 읽어 지우던 때는 뒤따라 넣은 새 시각까지 지워 알림이 사라졌다.
 */
const standaloneMember = (academyId, reminderId) =>
  buildMember({ academyId, type: "standaloneReminder", reminderId: String(reminderId) });

/**
 * 독립 리마인더를 Sorted Set에 넣는다. 이미 있으면 시각을 바꾼다(먼저 지울 필요 없음).
 * @param {string} academyId
 * @param {Object} reminder - Reminder document
 */
export async function registerStandaloneReminder(academyId, reminder) {
  try {
    if (reminder.completed || reminder.notified) return;
    const reminderTime = new Date(reminder.reminderTime).getTime();
    // 이미 도래했거나 직전이면 다음 cron 틱에서 처리되도록 현재 시각으로 등록
    const score = Math.max(reminderTime, Date.now());
    await client.v4.zAdd(REMINDERS_KEY, { score, value: standaloneMember(academyId, reminder._id) });
  } catch (err) {
    logger.error(`registerStandaloneReminder failed: ${err.message}`);
  }
}

/**
 * 독립 리마인더를 Sorted Set에서 제거
 * @param {string} academyId
 * @param {string} reminderId
 */
export async function removeStandaloneReminder(academyId, reminderId) {
  try {
    await client.v4.zRem(REMINDERS_KEY, standaloneMember(academyId, reminderId));
  } catch (err) {
    logger.error(`removeStandaloneReminder failed: ${err.message}`);
  }
}

// ========== Startup Sync ==========

/**
 * 서버 시작 시 MongoDB → Redis Sorted Set 일괄 동기화
 * 기존 Redis 데이터를 초기화 후 재구축
 * @param {Array} academies - 활성 아카데미 목록
 */
export async function syncAllToRedis(academies) {
  logger.info("Starting scheduler Redis sync...");
  const now = new Date();
  let eventCount = 0;
  let reminderCount = 0;

  // 기존 스케줄러 데이터 초기화
  try {
    await client.v4.del(NOTIFICATIONS_KEY);
    await client.v4.del(REMINDERS_KEY);
  } catch (err) {
    logger.error(`Failed to clear scheduler Redis keys: ${err.message}`);
  }

  for (const academy of academies) {
    const academyId = academy.academyId;
    if (!conn[academyId]) continue;
    const zone = schoolTimeZone({ academy });

    try {
      // 1. 직접 만든 앞으로의 일정(반복 없는 것, 반복하는 것)
      const { single, recurring } = upcomingManualEvents(now);
      const upcomingEvents = await CalendarEvent(academyId).find({ $or: [single, recurring] }).lean();

      for (const event of upcomingEvents) {
        await registerEventNotification(academyId, event, { zone });
        await registerEventReminder(academyId, event, { zone });
        eventCount++;
      }

      // 2. 미처리 독립 리마인더
      const pendingReminders = await Reminder(academyId)
        .find({
          completed: false,
          notified: false,
          reminderTime: { $gt: now },
        })
        .lean();

      for (const reminder of pendingReminders) {
        await registerStandaloneReminder(academyId, reminder);
        reminderCount++;
      }
    } catch (err) {
      logger.error(
        `syncAllToRedis failed for academy ${academyId}: ${err.message}`
      );
    }
  }

  logger.info(
    `Scheduler Redis sync complete: ${eventCount} events, ${reminderCount} reminders registered`
  );
}
