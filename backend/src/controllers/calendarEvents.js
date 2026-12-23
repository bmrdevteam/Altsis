/**
 * CalendarEventAPI namespace
 * @namespace APIs.CalendarEventAPI
 * @see TCalendarEvent in {@link Models.CalendarEvent}
 */

import mongoose from "mongoose";
import { logger } from "../log/logger.js";
import { isParentAccount } from "../services/parentAccess.js";
import { emitDomainEvent } from "../events/domainEvents.js";
import { CalendarEvent, Enrollment, Syllabus, Registration, UserCalendar } from "../models/index.js";
import { EVENT_END_BEFORE_START } from "../models/CalendarEvent.js";
import { defaultName } from "../utils/defaultNames.js";
import { localesOfUsers } from "../services/creatorLocale.js";
import {
  FIELD_REQUIRED,
  FIELD_INVALID,
  PERMISSION_DENIED,
  __NOT_FOUND,
} from "../messages/index.js";
import {
  registerEventNotification,
  removeEventNotification,
  registerEventReminder,
  removeEventReminder,
} from "../services/schedulerQueue.js";
import {
  canAssignEventToCalendar,
  canManageSchoolCalendar,
  personalEventVisibilityFilter,
} from "../utils/calendarAuth.js";
import { recurrenceSpans } from "../utils/calendarRecurrence.js";
import {
  OCCURRENCE_ERRORS,
  detachedEventData,
  excludeOccurrence,
  shiftSeriesFromOccurrence,
} from "../services/calendarOccurrence.js";

/**
 * 학교 캘린더 calendarId를 비관리자가 쓰지 못하게 하고,
 * 타인 개인 캘린더에 일정을 붙이지 못하게 한다.
 * @returns {Promise<{ error?: { status: number, message: string } }>}
 */
const assertAssignableCalendar = async (academyId, user, calendarId) => {
  if (!calendarId) return {};
  if (!mongoose.Types.ObjectId.isValid(calendarId)) {
    return { error: { status: 400, message: FIELD_INVALID("calendarId") } };
  }
  const calendar = await UserCalendar(academyId).findById(calendarId);
  if (!calendar) {
    return { error: { status: 404, message: __NOT_FOUND("userCalendar") } };
  }
  if (!canAssignEventToCalendar(user, calendar)) {
    return { error: { status: 403, message: PERMISSION_DENIED } };
  }
  return {};
};

const DAY_MAP = { "일": 0, "월": 1, "화": 2, "수": 3, "목": 4, "금": 5, "토": 6 };

/**
 * @memberof APIs.CalendarEventAPI
 * @function CCalendarEvent API
 * @description 캘린더 일정 생성 API
 * @version 1.0.0
 */
export const create = async (req, res) => {
  try {
    for (let field of ["title", "start", "end", "scope"]) {
      if (!(field in req.body)) {
        return res.status(400).send({ message: FIELD_REQUIRED(field) });
      }
    }

    if (!["school", "personal"].includes(req.body.scope)) {
      return res.status(400).send({ message: FIELD_INVALID("scope") });
    }

    if (req.body.scope === "school" && !canManageSchoolCalendar(req.user, req.body.school)) {
      return res.status(403).send({ message: PERMISSION_DENIED });
    }

    const calendarCheck = await assertAssignableCalendar(
      req.user.academyId,
      req.user,
      req.body.calendarId
    );
    if (calendarCheck.error) {
      return res
        .status(calendarCheck.error.status)
        .send({ message: calendarCheck.error.message });
    }

    const eventData = {
      title: req.body.title,
      description: req.body.description || "",
      start: new Date(req.body.start),
      end: new Date(req.body.end),
      isAllDay: req.body.isAllDay || false,
      scope: req.body.scope,
      user: req.user._id,
      color: req.body.color || "#4285f4",
      calendarId: req.body.calendarId || undefined,
    };

    if (!req.body.school) {
      return res.status(400).send({ message: FIELD_REQUIRED("school") });
    }
    eventData.school = req.body.school;
    if (eventData.end < eventData.start) {
      return res.status(400).send({ message: EVENT_END_BEFORE_START });
    }

    if (req.body.recurrence) {
      eventData.recurrence = {
        type: req.body.recurrence.type || "none",
        endDate: req.body.recurrence.endDate
          ? new Date(req.body.recurrence.endDate)
          : undefined,
        days: req.body.recurrence.days || [],
      };
    }

    if (req.body.reminder) {
      eventData.reminder = {
        enabled: req.body.reminder.enabled ?? false,
        minutesBefore: req.body.reminder.minutesBefore,
        useDefault: req.body.reminder.useDefault ?? true,
      };
    }

    if (req.body.scheduleStart) {
      eventData.scheduleStart = {
        enabled: req.body.scheduleStart.enabled ?? false,
      };
    }

    eventData.notifySchool =
      req.body.scope === "school" && req.body.notifySchool === true;

    const calendarEvent = await CalendarEvent(req.user.academyId).create(
      eventData
    );

    emitDomainEvent("calendar_created", {
      academyId: req.user.academyId,
      entityType: "calendarEvent",
      entityId: String(calendarEvent._id),
      actorUserId: String(req.user._id),
      title: calendarEvent.title,
      calendarScope: eventData.scope === "school" ? "school" : "personal",
    });

    // 스케줄러 큐에 등록 (fire-and-forget; 옵트인 게이트는 register* 내부)
    if (calendarEvent.scheduleStart?.enabled) {
      registerEventNotification(req.user.academyId, calendarEvent).catch((err) =>
        logger.error(`Failed to register event notification: ${err.message}`)
      );
    }
    if (calendarEvent.reminder?.enabled) {
      registerEventReminder(req.user.academyId, calendarEvent).catch((err) =>
        logger.error(`Failed to register event reminder: ${err.message}`)
      );
    }

    return res.status(200).send({ calendarEvent });
  } catch (err) {
    logger.error(err.message);
    return res.status(500).send({ message: "서버 오류가 발생했습니다." });
  }
};

/**
 * @memberof APIs.CalendarEventAPI
 * @function RCalendarEvents API
 * @description 캘린더 일정 조회 API (반복 일정 확장 포함)
 * @version 1.0.0
 */
export const find = async (req, res) => {
  try {
    const { startDate, endDate, scope, school, user: userId } = req.query;

    if (!startDate || !endDate) {
      return res.status(400).send({ message: FIELD_REQUIRED("startDate") });
    }

    const queryStart = new Date(startDate);
    const queryEnd = new Date(endDate);

    /* 학부모는 자기 일정과 자녀의 일정만 본다(#2363) */
    const parentViewer = isParentAccount(req.user);
    if (parentViewer && userId && String(userId) !== String(req.user._id)) {
      const isChild =
        mongoose.Types.ObjectId.isValid(String(userId)) &&
        (await Registration(req.user.academyId).exists({
          user: userId,
          "parents.user": req.user._id,
        }));
      if (!isChild) {
        return res.status(403).send({ message: PERMISSION_DENIED });
      }
    }

    const query = {
      dismissed: { $ne: true },
      $or: [
        // Non-recurring events within range
        {
          "recurrence.type": "none",
          start: { $lte: queryEnd },
          end: { $gte: queryStart },
        },
        // Recurring events with endDate within range
        {
          "recurrence.type": { $ne: "none" },
          start: { $lte: queryEnd },
          "recurrence.endDate": { $gte: queryStart },
        },
        // Recurring events with no endDate (infinite)
        {
          "recurrence.type": { $ne: "none" },
          start: { $lte: queryEnd },
          "recurrence.endDate": null,
        },
      ],
    };

    if (scope) {
      query.scope = scope;
    }

    if (school) {
      query.school = school;
    }

    // For personal scope, show only user's own events + school events
    if (!scope) {
      const targetUser = userId || req.user._id;
      query.$and = [
        {
          $or: [
            { scope: "school" },
            { scope: "personal", user: targetUser },
          ],
        },
      ];

      if (String(targetUser) !== String(req.user._id)) {
        const privateCals = await UserCalendar(req.user.academyId)
          .find({
            user: targetUser,
            scope: "personal",
            isPrivate: true,
          })
          .select("_id")
          .lean();
        const visFilter = personalEventVisibilityFilter({
          viewerId: req.user._id,
          targetUserId: targetUser,
          privateCalendarIds: privateCals.map((c) => c._id),
        });
        if (visFilter) {
          query.$and.push(visFilter);
        }
      }
    } else if (scope === "personal" && (!userId || parentViewer)) {
      query.user = req.user._id;
    }

    const events = await CalendarEvent(req.user.academyId).find(query).lean();

    // Expand recurring events
    const expandedEvents = [];
    for (const event of events) {
      if (event.recurrence?.type === "none" || !event.recurrence?.type) {
        expandedEvents.push(event);
      } else {
        const instances = expandRecurringEvent(event, queryStart, queryEnd);
        expandedEvents.push(...instances);
      }
    }

    return res.status(200).send({ calendarEvents: expandedEvents });
  } catch (err) {
    logger.error(err.message);
    return res.status(500).send({ message: "서버 오류가 발생했습니다." });
  }
};

/**
 * @memberof APIs.CalendarEventAPI
 * @function UCalendarEvent API
 * @description 캘린더 일정 수정 API
 * @version 1.0.0
 */
export const update = async (req, res) => {
  try {
    const event = await CalendarEvent(req.user.academyId).findById(
      req.params._id
    );
    if (!event) {
      return res.status(404).send({ message: __NOT_FOUND("calendarEvent") });
    }

    if (event.scope === "school") {
      if (!canManageSchoolCalendar(req.user, event.school)) {
        return res.status(403).send({ message: PERMISSION_DENIED });
      }
    } else if (String(event.user) !== String(req.user._id)) {
      return res.status(403).send({ message: PERMISSION_DENIED });
    }

    if ("calendarId" in req.body) {
      const calendarCheck = await assertAssignableCalendar(
        req.user.academyId,
        req.user,
        req.body.calendarId
      );
      if (calendarCheck.error) {
        return res
          .status(calendarCheck.error.status)
          .send({ message: calendarCheck.error.message });
      }
    }

    // 반복 일정의 누른 회차만(applyTo "this"): 반복에서 그 회차를 빼고 반복 없는 일정 한 건으로 둔다(#762).
    if (req.body.applyTo === "this" && req.body.occurrence) {
      return await updateOneOccurrence(req, res, event);
    }
    // 반복 전체(applyTo "series"): 누른 회차에서 옮긴 만큼만 반복 시작을 옮긴다.
    if (req.body.applyTo === "series" && req.body.occurrence && req.body.start && req.body.end) {
      const shifted = shiftSeriesFromOccurrence(event, req.body.occurrence, req.body.start, req.body.end);
      if (shifted) {
        req.body.start = shifted.start.toISOString();
        req.body.end = shifted.end.toISOString();
      }
    }

    const allowedFields = [
      "title",
      "description",
      "start",
      "end",
      "isAllDay",
      "recurrence",
      "color",
      "calendarId",
      "reminder",
      "scheduleStart",
      "notifySchool",
    ];
    for (const field of allowedFields) {
      if (field in req.body) {
        if (field === "start" || field === "end") {
          event[field] = new Date(req.body[field]);
        } else if (field === "recurrence") {
          event.recurrence = {
            type: req.body.recurrence.type || "none",
            endDate: req.body.recurrence.endDate
              ? new Date(req.body.recurrence.endDate)
              : undefined,
            days: req.body.recurrence.days || [],
            // 빼낸 회차는 반복을 고쳐도 남긴다(반복을 끄면 필요 없다).
            ...(req.body.recurrence.type && req.body.recurrence.type !== "none" && event.recurrence?.exdates?.length
              ? { exdates: [...event.recurrence.exdates] }
              : {}),
          };
        } else if (field === "reminder") {
          event.reminder = {
            enabled: req.body.reminder.enabled ?? false,
            minutesBefore: req.body.reminder.minutesBefore,
            useDefault: req.body.reminder.useDefault ?? true,
          };
        } else if (field === "scheduleStart") {
          event.scheduleStart = {
            enabled: req.body.scheduleStart.enabled ?? false,
          };
        } else if (field === "notifySchool") {
          event.notifySchool =
            event.scope === "school" && req.body.notifySchool === true;
        } else {
          event[field] = req.body[field];
        }
      }
    }

    // personal 등으로 scope가 바뀌지 않더라도, school이 아니면 강제 OFF
    if (event.scope !== "school") {
      event.notifySchool = false;
    }
    if (event.end < event.start) {
      return res.status(400).send({ message: EVENT_END_BEFORE_START });
    }

    await event.save();

    // 스케줄러 큐 재등록 — 제거를 끝낸 뒤 등록해야 reverse index 레이스 방지
    const academyId = req.user.academyId;
    const eventId = String(event._id);
    try {
      await removeEventNotification(academyId, eventId);
      await removeEventReminder(academyId, eventId);
      if (event.scheduleStart?.enabled) {
        await registerEventNotification(academyId, event);
      }
      if (event.reminder?.enabled) {
        await registerEventReminder(academyId, event);
      }
    } catch (err) {
      logger.error(`Failed to refresh event scheduler queue: ${err.message}`);
    }

    return res.status(200).send({ calendarEvent: event });
  } catch (err) {
    logger.error(err.message);
    return res.status(500).send({ message: "서버 오류가 발생했습니다." });
  }
};

/**
 * @memberof APIs.CalendarEventAPI
 * @function DCalendarEvent API
 * @description 캘린더 일정 삭제 API
 * @version 1.0.0
 */
export const remove = async (req, res) => {
  try {
    const event = await CalendarEvent(req.user.academyId).findById(
      req.params._id
    );
    if (!event) {
      return res.status(404).send({ message: __NOT_FOUND("calendarEvent") });
    }

    if (event.scope === "school") {
      if (!canManageSchoolCalendar(req.user, event.school)) {
        return res.status(403).send({ message: PERMISSION_DENIED });
      }
    } else if (String(event.user) !== String(req.user._id)) {
      return res.status(403).send({ message: PERMISSION_DENIED });
    }

    // 반복 일정의 그 회차만 지우기(?occurrence=): 반복에서 그 회차를 뺀다(#762).
    if (req.query?.occurrence) {
      const skipped = excludeOccurrence(event, req.query.occurrence);
      if (skipped.error) {
        return res.status(400).send({ message: OCCURRENCE_ERRORS[skipped.error] });
      }
      await event.save();
      await refreshEventQueue(req.user.academyId, event);
      return res.status(200).send({ calendarEvent: event, skippedOccurrence: skipped.key });
    }

    // 스케줄러 큐에서 제거
    const academyId = req.user.academyId;
    const eventId = String(event._id);
    removeEventNotification(academyId, eventId).catch((err) =>
      logger.error(`Failed to remove event notification: ${err.message}`)
    );
    removeEventReminder(academyId, eventId).catch((err) =>
      logger.error(`Failed to remove event reminder: ${err.message}`)
    );

    // 메모 이벤트는 원본 메모도 함께 삭제하여 완전히 제거
    if (event.sourceType === "memo" && event.sourceId) {
      const parts = event.sourceId.split("_");
      // sourceId format: memo_${registrationId}_${memoId}
      if (parts.length >= 3) {
        const registrationId = parts[1];
        const memoId = parts.slice(2).join("_");
        await Registration(req.user.academyId).updateOne(
          { _id: registrationId },
          { $pull: { memos: { _id: memoId } } }
        );
      }
      await event.deleteOne();
    }
    // 다른 동기화된 이벤트는 소프트 삭제 (다음 동기화 시 재생성 방지)
    else if (event.sourceType && event.sourceType !== "manual") {
      event.dismissed = true;
      await event.save();
    } else {
      await event.deleteOne();
    }
    return res.status(200).send();
  } catch (err) {
    logger.error(err.message);
    return res.status(500).send({ message: "서버 오류가 발생했습니다." });
  }
};

/**
 * @memberof APIs.CalendarEventAPI
 * @function SyncEnrollments API
 * @description 수강/멘토링 일정을 매주 반복 캘린더 일정으로 동기화
 * @version 1.0.0
 */
export const syncEnrollments = async (req, res) => {
  try {
    const { season, targetUser } = req.body;
    if (!season) {
      return res.status(400).send({ message: FIELD_REQUIRED("season") });
    }

    // 타인 일정 동기화 허용
    let syncUserId = req.user._id;
    if (targetUser && String(targetUser) !== String(req.user._id)) {
      syncUserId = targetUser;
    }

    const registration = await Registration(req.user.academyId).findOne({
      season,
      user: syncUserId,
    });
    if (!registration || !registration.period) {
      return res.status(404).send({ message: __NOT_FOUND("registration") });
    }

    const periodStart = new Date(registration.period.start);
    const periodEnd = new Date(registration.period.end);
    const syncSchool = registration.school;

    const eventsToCreate = [];

    // 1. Student enrollments
    const enrollments = await Enrollment(req.user.academyId)
      .find({ season, student: syncUserId })
      .select("_id classTitle time classroom syllabus isHiddenFromCalendar")
      .lean();

    for (const enrollment of enrollments) {
      if (enrollment.isHiddenFromCalendar) continue;
      if (!enrollment.time || enrollment.time.length === 0) continue;

      for (let idx = 0; idx < enrollment.time.length; idx++) {
        const timeBlock = enrollment.time[idx];
        const sourceId = `enrollment_${enrollment._id}_${idx}`;

        const firstDate = getFirstOccurrence(periodStart, DAY_MAP[timeBlock.day]);
        if (!firstDate || firstDate > periodEnd) continue;

        const [startH, startM] = timeBlock.start.split(":").map(Number);
        const [endH, endM] = timeBlock.end.split(":").map(Number);

        const start = new Date(firstDate);
        start.setHours(startH, startM, 0, 0);
        const end = new Date(firstDate);
        end.setHours(endH, endM, 0, 0);

        eventsToCreate.push({
          sourceType: "enrollment",
          sourceId,
          syllabusId: enrollment.syllabus,
          title: enrollment.classTitle,
          description: enrollment.classroom ? `강의실: ${enrollment.classroom}` : "",
          start,
          end,
          isAllDay: false,
          scope: "personal",
          school: syncSchool,
          user: syncUserId,
          recurrence: { type: "weekly", endDate: periodEnd },
          color: "#4285f4",
        });
      }
    }

    // 2. Teacher syllabuses (mentoring)
    if (registration.role === "teacher") {
      const syllabuses = await Syllabus(req.user.academyId)
        .find({ season, "teachers._id": syncUserId })
        .select("classTitle time classroom teachers")
        .lean();

      for (const syllabus of syllabuses) {
        const teacherEntry = syllabus.teachers?.find(
          (t) => String(t._id) === String(syncUserId)
        );
        if (!teacherEntry) continue;
        if (teacherEntry.isHiddenFromCalendar) continue;
        if (!syllabus.time || syllabus.time.length === 0) continue;

        for (let idx = 0; idx < syllabus.time.length; idx++) {
          const timeBlock = syllabus.time[idx];
          const sourceId = `syllabus_${syllabus._id}_${idx}`;

          const firstDate = getFirstOccurrence(periodStart, DAY_MAP[timeBlock.day]);
          if (!firstDate || firstDate > periodEnd) continue;

          const [startH, startM] = timeBlock.start.split(":").map(Number);
          const [endH, endM] = timeBlock.end.split(":").map(Number);

          const start = new Date(firstDate);
          start.setHours(startH, startM, 0, 0);
          const end = new Date(firstDate);
          end.setHours(endH, endM, 0, 0);

          eventsToCreate.push({
            sourceType: "syllabus",
            sourceId,
            title: syllabus.classTitle,
            description: syllabus.classroom ? `강의실: ${syllabus.classroom}` : "",
            start,
            end,
            isAllDay: false,
            scope: "personal",
            school: syncSchool,
            user: syncUserId,
            recurrence: { type: "weekly", endDate: periodEnd },
            color: "#34a853",
          });
        }
      }
    }

    // 3. Memos
    if (registration.memos && registration.memos.length > 0) {
      // 이름 없는 메모의 기본 제목은 그 일정 주인의 화면 언어로 붙인다.
      const memoTitle = defaultName("memo", (await localesOfUsers(req.user.academyId, [syncUserId]))(syncUserId));
      for (const memo of registration.memos) {
        if (!memo.day || !memo.start || !memo.end) continue;

        const sourceId = `memo_${registration._id}_${memo._id}`;
        const firstDate = getFirstOccurrence(periodStart, DAY_MAP[memo.day]);
        if (!firstDate || firstDate > periodEnd) continue;

        const [startH, startM] = memo.start.split(":").map(Number);
        const [endH, endM] = memo.end.split(":").map(Number);

        const start = new Date(firstDate);
        start.setHours(startH, startM, 0, 0);
        const end = new Date(firstDate);
        end.setHours(endH, endM, 0, 0);

        eventsToCreate.push({
          sourceType: "memo",
          sourceId,
          title: memo.title || memoTitle,
          description: memo.memo || "",
          start,
          end,
          isAllDay: false,
          scope: "personal",
          school: syncSchool,
          user: syncUserId,
          recurrence: { type: "weekly", endDate: periodEnd },
          color: "#ff9800",
        });
      }
    }

    // Upsert: skip events that already exist (by sourceId)
    let created = 0;
    const currentSourceIds = new Set(eventsToCreate.map((e) => e.sourceId));

    const memoOps = [];
    const otherOps = [];

    for (const eventData of eventsToCreate) {
      const filter = {
        user: syncUserId,
        sourceType: eventData.sourceType,
        sourceId: eventData.sourceId,
      };
      if (eventData.sourceType === "memo") {
        memoOps.push({
          updateOne: { filter, update: { $setOnInsert: eventData }, upsert: true },
        });
      } else {
        otherOps.push({
          updateOne: { filter, update: { $set: eventData }, upsert: true },
        });
      }
    }

    if (otherOps.length > 0) {
      const result = await CalendarEvent(req.user.academyId).bulkWrite(otherOps, { ordered: false });
      created += result.upsertedCount;
    }
    if (memoOps.length > 0) {
      const result = await CalendarEvent(req.user.academyId).bulkWrite(memoOps, { ordered: false });
      created += result.upsertedCount;
    }

    // 삭제된 enrollment/syllabus의 고아 이벤트 정리 및 중복 제거
    const currentSourceIdArray = Array.from(currentSourceIds);

    // 1. 고아 이벤트 일괄 삭제 (sourceId가 더 이상 유효하지 않은 이벤트)
    const deleteResult = await CalendarEvent(req.user.academyId).deleteMany({
      user: syncUserId,
      sourceType: { $in: ["enrollment", "syllabus", "memo"] },
      sourceId: { $nin: currentSourceIdArray },
    });
    let removed = deleteResult.deletedCount;

    // 2. 중복 이벤트 정리 (같은 sourceId가 여러 개인 경우 최신 1개만 유지)
    const duplicates = await CalendarEvent(req.user.academyId).aggregate([
      {
        $match: {
          user: new mongoose.Types.ObjectId(syncUserId),
          sourceType: { $in: ["enrollment", "syllabus", "memo"] },
          sourceId: { $in: currentSourceIdArray },
        },
      },
      { $sort: { updatedAt: -1 } },
      { $group: { _id: "$sourceId", latestId: { $first: "$_id" }, count: { $sum: 1 } } },
      { $match: { count: { $gt: 1 } } },
    ]);

    if (duplicates.length > 0) {
      const keepIds = duplicates.map((d) => d.latestId);
      const dupSourceIds = duplicates.map((d) => d._id);
      const dupResult = await CalendarEvent(req.user.academyId).deleteMany({
        user: syncUserId,
        sourceId: { $in: dupSourceIds },
        _id: { $nin: keepIds },
      });
      removed += dupResult.deletedCount;
    }

    // 3. 레거시 altForm school-scope 이벤트 정리 (개인 일정으로 전환됨)
    const legacyAltFormResult = await CalendarEvent(req.user.academyId).deleteMany({
      sourceType: "altForm",
      scope: "school",
    });
    removed += legacyAltFormResult.deletedCount;

    return res.status(200).send({ synced: created, removed, total: eventsToCreate.length });
  } catch (err) {
    logger.error(err.message);
    return res.status(500).send({ message: "서버 오류가 발생했습니다." });
  }
};

/**
 * Find the first occurrence of a given day of week on or after a start date
 * @param {Date} startDate
 * @param {number} targetDay - 0=Sunday, 1=Monday, ...
 * @returns {Date}
 */
function getFirstOccurrence(startDate, targetDay) {
  if (targetDay === undefined || targetDay === null) return null;
  const date = new Date(startDate);
  const currentDay = date.getDay();
  const diff = (targetDay - currentDay + 7) % 7;
  date.setDate(date.getDate() + diff);
  return date;
}

/** 일정을 고친 뒤 알림 대기열을 다시 건다(제거를 끝낸 뒤 등록해야 reverse index 레이스가 없다). */
async function refreshEventQueue(academyId, event) {
  const eventId = String(event._id);
  try {
    await removeEventNotification(academyId, eventId);
    await removeEventReminder(academyId, eventId);
    if (event.scheduleStart?.enabled) await registerEventNotification(academyId, event);
    if (event.reminder?.enabled) await registerEventReminder(academyId, event);
  } catch (err) {
    logger.error(`Failed to refresh event scheduler queue: ${err.message}`);
  }
}

/**
 * 반복 일정의 한 회차만 고친다: 반복에서 그 회차를 빼고(recurrence.exdates), 고친 값으로 반복 없는 일정 한 건을 만든다.
 * 응답의 calendarEvent는 새 일정, series는 회차를 뺀 반복 일정.
 */
async function updateOneOccurrence(req, res, event) {
  const skipped = excludeOccurrence(event, req.body.occurrence);
  if (skipped.error) {
    return res.status(400).send({ message: OCCURRENCE_ERRORS[skipped.error] });
  }
  const data = detachedEventData(event, skipped.span, req.body);
  if (!(data.end >= data.start)) {
    return res.status(400).send({ message: EVENT_END_BEFORE_START });
  }
  const academyId = req.user.academyId;
  const single = await CalendarEvent(academyId).create(data);
  await event.save();
  await refreshEventQueue(academyId, event);
  if (single.reminder?.enabled) {
    registerEventReminder(academyId, single).catch((err) =>
      logger.error(`Failed to register event reminder: ${err.message}`)
    );
  }
  return res.status(200).send({ calendarEvent: single, series: event, skippedOccurrence: skipped.key });
}

/**
 * Expand a recurring event into individual instances within a date range.
 * 회차 계산은 utils/calendarRecurrence.js 하나를 Alter 일정 도구와 함께 쓴다.
 */
function expandRecurringEvent(event, queryStart, queryEnd) {
  // 회차는 반복 일정의 모든 칸을 그대로 담는다(반복이 아닌 일정과 같게). 예전에는 칸을 골라 담아
  // 리마인더·시작 알림·학교 알림이 빠졌고, 「반복 전체」 수정 창이 꺼진 값으로 열려 그대로 저장됐다(#2534).
  const sharedFields = {
    ...event,
    recurrenceParentId: event._id,
    isRecurrenceInstance: true,
  };
  return recurrenceSpans(event, queryStart, queryEnd).map(({ start, end }) => ({
    ...sharedFields,
    start,
    end,
  }));
}
