/**
 * ReminderAPI namespace
 * @namespace APIs.ReminderAPI
 * @see TReminder in {@link Models.Reminder}
 */
import { logger } from "../log/logger.js";
import {
  Reminder,
  CalendarEvent,
  NotificationSetting,
} from "../models/index.js";
import {
  FIELD_REQUIRED,
  __NOT_FOUND,
} from "../messages/index.js";
import { createPersonalReminder } from "../services/personalPlannerWrites.js";
import {
  completePersonalReminder,
  deletePersonalReminder,
  listDoneReminders,
  listOpenReminders,
  reopenPersonalReminder,
  updatePersonalReminder,
} from "../services/personalReminders.js";
import { getUpcomingRecurringInstances } from "../services/upcomingRecurrence.js";


/**
 * @memberof APIs.ReminderAPI
 * @function create
 * @description 독립 리마인더 생성
 */
export const create = async (req, res) => {
  try {
    for (const field of ["title", "reminderTime"]) {
      if (!(field in req.body)) {
        return res.status(400).send({ message: FIELD_REQUIRED(field) });
      }
    }

    const reminder = await createPersonalReminder({
      academyId: req.user.academyId,
      user: req.user,
      title: req.body.title,
      memo: req.body.memo || "",
      reminderTime: new Date(req.body.reminderTime),
    });

    return res.status(200).send({ reminder });
  } catch (err) {
    logger.error(err.message);
    return res.status(500).send({ message: "서버 오류가 발생했습니다." });
  }
};

/**
 * @memberof APIs.ReminderAPI
 * @function findUpcoming
 * @description 24시간 이내 리마인더 통합 조회 (독립 + 이벤트 기반)
 */
export const findUpcoming = async (req, res) => {
  try {
    // range=done이면 완료한 내 리마인더만: 완료를 되돌리거나 지울 수 있게(#1224 13라운드).
    if (req.query?.range === "done") {
      const done = await listDoneReminders(req.user.academyId, req.user);
      return res.status(200).send({ reminders: done.map((r) => ({ type: "standalone", reminderTime: new Date(r.reminderTime).toISOString(), data: r })) });
    }
    const now = new Date();
    const next24h = new Date(now.getTime() + 24 * 60 * 60 * 1000);

    // 1. 독립 리마인더 조회 (미완료: 과거 미통보 포함 + 24시간 이내).
    // range=all이면 끝내지 않은 것 전부: 24시간 밖에 만든 리마인더를 보고 지울 길이 없었다(#1224).
    const standaloneReminders = req.query?.range === "all"
      ? await listOpenReminders(req.user.academyId, req.user)
      : await Reminder(req.user.academyId)
      .find({
        user: req.user._id,
        completed: false,
        $or: [
          { reminderTime: { $gte: now, $lte: next24h } },
          { reminderTime: { $lt: now }, notified: false },
        ],
      })
      .sort({ reminderTime: 1 })
      .lean();

    // 2. 이벤트 기반 리마인더 조회
    const eventReminders = [];

    // 사용자 기본 설정 조회
    let defaultMinutes = 15;
    const settingDoc = await NotificationSetting(req.user.academyId).findOne({
      user: req.user._id,
    });
    if (settingDoc?.settings?.eventReminderDefault) {
      defaultMinutes = settingDoc.settings.eventReminderDefault;
    }

    // reminder.enabled=true인 이벤트 조회
    // 24시간 + 최대 리마인더 시간(1440분=1일)을 고려하여 검색 범위 확장
    const maxReminderMinutes = 1440;
    const searchEnd = new Date(
      next24h.getTime() + maxReminderMinutes * 60 * 1000
    );

    // 비반복 이벤트
    const nonRecurringEvents = await CalendarEvent(req.user.academyId)
      .find({
        "reminder.enabled": true,
        isAllDay: false,
        sourceType: { $in: ["manual", null] },
        $or: [
          { "recurrence.type": "none" },
          { "recurrence.type": { $exists: false } },
          { recurrence: { $exists: false } },
        ],
        $and: [
          {
            $or: [
              { user: req.user._id },
              { scope: "school" },
            ],
          },
        ],
        start: { $gte: now, $lte: searchEnd },
      })
      .lean();

    for (const event of nonRecurringEvents) {
      const minutesBefore = event.reminder.useDefault
        ? defaultMinutes
        : event.reminder.minutesBefore || defaultMinutes;
      const reminderTime = new Date(
        new Date(event.start).getTime() - minutesBefore * 60 * 1000
      );

      if (reminderTime >= now && reminderTime <= next24h) {
        eventReminders.push({
          type: "event",
          reminderTime: reminderTime.toISOString(),
          data: {
            _id: String(event._id),
            title: event.title,
            eventStart: new Date(event.start).toISOString(),
            reminderTime: reminderTime.toISOString(),
            minutesBefore,
            color: event.color,
            isRecurring: false,
          },
        });
      }
    }

    // 반복 이벤트
    const recurringEvents = await CalendarEvent(req.user.academyId)
      .find({
        "reminder.enabled": true,
        isAllDay: false,
        sourceType: { $in: ["manual", null] },
        "recurrence.type": { $in: ["daily", "weekly", "monthly"] },
        start: { $lte: searchEnd },
        $or: [
          { "recurrence.endDate": { $gte: now } },
          { "recurrence.endDate": { $exists: false } },
          { "recurrence.endDate": null },
        ],
        $and: [
          {
            $or: [
              { user: req.user._id },
              { scope: "school" },
            ],
          },
        ],
      })
      .lean();

    for (const event of recurringEvents) {
      const minutesBefore = event.reminder.useDefault
        ? defaultMinutes
        : event.reminder.minutesBefore || defaultMinutes;

      const instances = getUpcomingRecurringInstances(event, now, searchEnd);
      for (const instance of instances) {
        const reminderTime = new Date(
          instance.start.getTime() - minutesBefore * 60 * 1000
        );

        if (reminderTime >= now && reminderTime <= next24h) {
          eventReminders.push({
            type: "event",
            reminderTime: reminderTime.toISOString(),
            data: {
              _id: String(event._id),
              title: instance.title,
              eventStart: instance.start.toISOString(),
              reminderTime: reminderTime.toISOString(),
              minutesBefore,
              color: instance.color,
              isRecurring: true,
            },
          });
        }
      }
    }

    // 3. 통합 및 정렬
    const reminders = [
      ...standaloneReminders.map((r) => ({
        type: "standalone",
        reminderTime: new Date(r.reminderTime).toISOString(),
        data: r,
      })),
      ...eventReminders,
    ].sort(
      (a, b) =>
        new Date(a.reminderTime).getTime() -
        new Date(b.reminderTime).getTime()
    );

    return res.status(200).send({ reminders });
  } catch (err) {
    logger.error(err.message);
    return res.status(500).send({ message: "서버 오류가 발생했습니다." });
  }
};

/**
 * @memberof APIs.ReminderAPI
 * @function complete
 * @description 리마인더 완료 처리
 */
export const complete = async (req, res) => {
  try {
    const reminder = await completePersonalReminder({ academyId: req.user.academyId, user: req.user, id: req.params._id });
    if (!reminder) {
      return res.status(404).send({ message: __NOT_FOUND("reminder") });
    }
    return res.status(200).send({ reminder });
  } catch (err) {
    logger.error(err.message);
    return res.status(500).send({ message: "서버 오류가 발생했습니다." });
  }
};

/**
 * @memberof APIs.ReminderAPI
 * @function reopen
 * @description 리마인더 완료 되돌리기
 */
export const reopen = async (req, res) => {
  try {
    const reminder = await reopenPersonalReminder({ academyId: req.user.academyId, user: req.user, id: req.params._id });
    if (!reminder) return res.status(404).send({ message: __NOT_FOUND("reminder") });
    return res.status(200).send({ reminder });
  } catch (err) {
    logger.error(err.message);
    return res.status(500).send({ message: "서버 오류가 발생했습니다." });
  }
};

/**
 * @memberof APIs.ReminderAPI
 * @function update
 * @description 리마인더 수정
 */
export const update = async (req, res) => {
  try {
    const patch = {};
    for (const key of ["title", "memo", "reminderTime"]) if (req.body[key] !== undefined) patch[key] = req.body[key];
    const reminder = await updatePersonalReminder({ academyId: req.user.academyId, user: req.user, id: req.params._id, patch });
    if (!reminder) {
      return res.status(404).send({ message: __NOT_FOUND("reminder") });
    }
    return res.status(200).send({ reminder });
  } catch (err) {
    logger.error(err.message);
    return res.status(500).send({ message: "서버 오류가 발생했습니다." });
  }
};

/**
 * @memberof APIs.ReminderAPI
 * @function remove
 * @description 리마인더 삭제
 */
export const remove = async (req, res) => {
  try {
    const removed = await deletePersonalReminder({ academyId: req.user.academyId, user: req.user, id: req.params._id });
    if (!removed) {
      return res.status(404).send({ message: __NOT_FOUND("reminder") });
    }
    return res.status(200).send();
  } catch (err) {
    logger.error(err.message);
    return res.status(500).send({ message: "서버 오류가 발생했습니다." });
  }
};
