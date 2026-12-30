/**
 * 시간표(수강·담당 수업·메모)를 개인 캘린더 일정으로 맞춘다(POST /calendar-events/sync).
 *
 * 누구의 캘린더를 어디까지 바꾸는지를 여기 한곳에서 정한다.
 *  - 내 캘린더: 고른 학기의 시간표와 똑같이 맞춘다. 바뀐 수업은 고치고, 시간표에 없는 것과 겹친 것은 지운다.
 *  - 다른 사람의 캘린더(그 사람의 일정 화면을 열 때): 빠진 수업만 채운다. 이미 있는 일정은 고치거나 지우지 않는다.
 *    보는 사람이 고른 학기는 주인이 쓰는 학기와 다를 수 있어, 그 학기를 기준으로 남의 일정을 정리하면 안 된다.
 *    채울 수 있는 사람은 그 학기에 그 사람의 수강을 읽는 사람과 같다(services/enrollmentQueries.js).
 *    메모는 본인만 읽으므로 채우지 않는다(services/calendarReadAccess.js).
 */
import mongoose from "mongoose";
import { CalendarEvent, Enrollment, Registration, Syllabus } from "../models/index.js";
import { FIELD_INVALID, FIELD_REQUIRED, __NOT_FOUND } from "../messages/index.js";
import { defaultNameForOwner } from "./creatorLocale.js";
import { isObjectIdString } from "./enrollmentAccess.js";
import { enrollmentListAccessFor } from "./enrollmentQueries.js";
import { firstWeeklyBlockSpan } from "./timetableEventTime.js";
import { blockWeekday } from "../utils/weekday.js";

/** 시간표에서 온 일정의 출처. 직접 만든 일정(manual)과 활동 마감(altForm)은 이 동기화가 건드리지 않는다. */
const TIMETABLE_SOURCES = ["enrollment", "syllabus", "memo"];

const failure = (status, message) => ({ status, body: { message } });

const roomText = (classroom) => (classroom ? `강의실: ${classroom}` : "");

/** 수강 중인 수업의 일정 재료 */
const enrolledClassBlocks = async (academyId, ownerId, season) => {
  const enrollments = await Enrollment(academyId)
    .find({ season, student: ownerId })
    .select("_id classTitle time classroom syllabus isHiddenFromCalendar")
    .lean();
  return enrollments
    .filter((enrollment) => !enrollment.isHiddenFromCalendar)
    .flatMap((enrollment) =>
      (enrollment.time || []).map((block, idx) => ({
        block,
        event: {
          sourceType: "enrollment",
          sourceId: `enrollment_${enrollment._id}_${idx}`,
          syllabusId: enrollment.syllabus,
          title: enrollment.classTitle,
          description: roomText(enrollment.classroom),
          color: "#4285f4",
        },
      }))
    );
};

/** 담당 수업(멘토링)의 일정 재료 */
const taughtClassBlocks = async (academyId, ownerId, season) => {
  const syllabuses = await Syllabus(academyId)
    .find({ season, "teachers._id": ownerId })
    .select("classTitle time classroom teachers")
    .lean();
  return syllabuses
    .filter((syllabus) => {
      const me = syllabus.teachers?.find((teacher) => String(teacher._id) === ownerId);
      return me && !me.isHiddenFromCalendar;
    })
    .flatMap((syllabus) =>
      (syllabus.time || []).map((block, idx) => ({
        block,
        event: {
          sourceType: "syllabus",
          sourceId: `syllabus_${syllabus._id}_${idx}`,
          title: syllabus.classTitle,
          description: roomText(syllabus.classroom),
          color: "#34a853",
        },
      }))
    );
};

/** 시간표 메모의 일정 재료 */
const memoBlocks = async (academyId, ownerId, registration) => {
  const memos = (registration.memos || []).filter((memo) => memo.day && memo.start && memo.end);
  if (memos.length === 0) return [];
  const untitled = await defaultNameForOwner(academyId, ownerId, "memo"); // 이름 없는 메모의 제목은 일정 주인의 화면 언어로
  return memos.map((memo) => ({
    block: memo,
    event: {
      sourceType: "memo",
      sourceId: `memo_${registration._id}_${memo._id}`,
      title: memo.title || untitled,
      description: memo.memo || "",
      color: "#ff9800",
    },
  }));
};

/** 재료를 학기 동안 매주 반복하는 개인 일정으로 바꾼다. 요일이나 시각이 없거나 학기를 벗어나는 칸은 뺀다. */
const weeklyEvents = (blocks, { ownerId, registration, zone }) => {
  const periodStart = new Date(registration.period.start);
  const periodEnd = new Date(registration.period.end);
  return blocks.flatMap(({ block, event }) => {
    const span = firstWeeklyBlockSpan(
      { periodStart, periodEnd, weekday: blockWeekday(block), start: block.start, end: block.end },
      zone
    );
    if (!span) return [];
    return {
      ...event,
      start: span.start,
      end: span.end,
      isAllDay: false,
      scope: "personal",
      school: registration.school,
      user: ownerId,
      recurrence: { type: "weekly", endDate: periodEnd },
    };
  });
};

const sameValue = (a, b) => String(a ?? "") === String(b ?? "");
const sameTime = (a, b) => new Date(a ?? NaN).getTime() === new Date(b ?? NaN).getTime();
const TEXT_FIELDS = ["title", "description", "color", "isAllDay", "scope", "school", "syllabusId"];

/** 캘린더에 있는 일정이 시간표에서 새로 만든 값과 같은지 */
const matchesTimetable = (saved, event) =>
  TEXT_FIELDS.every((field) => sameValue(saved[field], event[field])) &&
  sameTime(saved.start, event.start) &&
  sameTime(saved.end, event.end) &&
  saved.recurrence?.type === event.recurrence.type &&
  sameTime(saved.recurrence?.endDate, event.recurrence.endDate) &&
  !saved.recurrence?.exdates?.length;

/** 주인의 캘린더에 이미 있는 것과 견줘, 새로 만들 일정과 시간표와 달라진 일정을 가린다. */
const compareWithSaved = async (academyId, ownerId, events) => {
  const saved = await CalendarEvent(academyId)
    .find({ user: ownerId, sourceId: { $in: events.map((event) => event.sourceId) } })
    .select([...TEXT_FIELDS, "sourceId", "start", "end", "recurrence"].join(" "))
    .lean();
  const savedOf = new Map();
  for (const one of saved) savedOf.set(one.sourceId, [...(savedOf.get(one.sourceId) ?? []), one]);
  return {
    missing: events.filter((event) => !savedOf.has(event.sourceId)),
    changed: events.filter((event) => savedOf.get(event.sourceId)?.some((one) => !matchesTimetable(one, event))),
  };
};

/**
 * 출처(sourceId)가 같은 일정이 없으면 만들고, 있으면 새 값으로 고친다(overwrite를 끄면 그대로 둔다).
 * @returns {Promise<number>} 새로 만든 수
 */
const upsertBySource = async (academyId, events, { overwrite }) => {
  if (events.length === 0) return 0;
  const ops = events.map((event) => ({
    updateOne: {
      filter: { user: event.user, sourceType: event.sourceType, sourceId: event.sourceId },
      update: overwrite ? { $set: event } : { $setOnInsert: event },
      upsert: true,
    },
  }));
  const result = await CalendarEvent(academyId).bulkWrite(ops, { ordered: false });
  return result.upsertedCount;
};

/** 내 캘린더에서 지금 시간표에 없는 일정과 겹친 일정을 지운다. 본인이 부른 동기화에서만 쓴다. */
const removeOwnLeftovers = async (academyId, ownerId, sourceIds) => {
  const orphans = await CalendarEvent(academyId).deleteMany({
    user: ownerId,
    sourceType: { $in: TIMETABLE_SOURCES },
    sourceId: { $nin: sourceIds },
  });
  let removed = orphans.deletedCount;

  // 같은 sourceId가 여러 개면 가장 최근 것만 남긴다
  const duplicates = await CalendarEvent(academyId).aggregate([
    {
      $match: {
        user: new mongoose.Types.ObjectId(ownerId),
        sourceType: { $in: TIMETABLE_SOURCES },
        sourceId: { $in: sourceIds },
      },
    },
    { $sort: { updatedAt: -1 } },
    { $group: { _id: "$sourceId", latestId: { $first: "$_id" }, count: { $sum: 1 } } },
    { $match: { count: { $gt: 1 } } },
  ]);
  if (duplicates.length > 0) {
    const extra = await CalendarEvent(academyId).deleteMany({
      user: ownerId,
      sourceId: { $in: duplicates.map((group) => group._id) },
      _id: { $nin: duplicates.map((group) => group.latestId) },
    });
    removed += extra.deletedCount;
  }

  // 예전에 학교 일정으로 만들던 활동 마감(altForm)을 정리한다(지금은 사람마다 개인 일정이다)
  const legacy = await CalendarEvent(academyId).deleteMany({ sourceType: "altForm", scope: "school" });
  return removed + legacy.deletedCount;
};

/**
 * @param {{ _id: unknown, academyId: string, auth?: string, schools?: unknown[] }} viewer req.user
 * @param {{ season?: unknown, targetUser?: unknown }} request targetUser를 주지 않으면 본인
 * @param {{ zone?: string }} [options] 학교 시간대
 * @returns {Promise<{ status: number, body: object }>}
 */
export const syncClassCalendar = async (viewer, { season, targetUser } = {}, { zone } = {}) => {
  if (!season) return failure(400, FIELD_REQUIRED("season"));
  if (!isObjectIdString(season)) return failure(400, FIELD_INVALID("season"));
  if (targetUser && !isObjectIdString(targetUser)) return failure(400, FIELD_INVALID("targetUser"));

  const { academyId } = viewer;
  const ownerId = String(targetUser || viewer._id).toLowerCase();
  const own = ownerId === String(viewer._id);
  if (!own) {
    const access = await enrollmentListAccessFor(viewer, { season, student: ownerId });
    if (!access.ok) return failure(access.status, access.message);
  }

  const registration = await Registration(academyId).findOne({ season, user: ownerId });
  if (!registration || !registration.period) return failure(404, __NOT_FOUND("registration"));

  const blocks = [
    ...(await enrolledClassBlocks(academyId, ownerId, season)),
    ...(registration.role === "teacher" ? await taughtClassBlocks(academyId, ownerId, season) : []),
    ...(own ? await memoBlocks(academyId, ownerId, registration) : []),
  ];
  const events = weeklyEvents(blocks, { ownerId, registration, zone });

  const { missing, changed } = await compareWithSaved(academyId, ownerId, events);
  const synced = await upsertBySource(academyId, missing, { overwrite: false });
  if (!own) return { status: 200, body: { synced, updated: 0, removed: 0, total: events.length } };

  // 메모에서 온 일정은 주인이 캘린더에서 고친 값을 둔다
  const outdated = changed.filter((event) => event.sourceType !== "memo");
  await upsertBySource(academyId, outdated, { overwrite: true });
  const removed = await removeOwnLeftovers(academyId, ownerId, events.map((event) => event.sourceId));
  return { status: 200, body: { synced, updated: outdated.length, removed, total: events.length } };
};
