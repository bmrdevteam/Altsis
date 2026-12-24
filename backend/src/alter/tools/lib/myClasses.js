/**
 * 내 수업 시간을 수업 시간표(Syllabus.time·Enrollment.time)에서 바로 기간의 회차로 편다.
 *
 * 캘린더의 수업 일정은 화면(홈·캘린더)이 열릴 때 syncEnrollments가 개인 일정으로 복사해 둔 것이다.
 * 그래서 수업을 개설·승인한 뒤 화면을 열지 않은 선생님은 Alter에게 「12월 18일 수업 0개」로 보였다
 * (2026-12-17 하루 정리 측정 기준선: 과학 탐구 수업이 금1·금3에 있는데 하루 정리·내 일정 모두 수업 없음).
 * 수업이 언제인지의 원본은 시간표다. 복사본이 있으면 그것을 쓰고(사용자가 한 날만 옮기거나 지운 것을 살림),
 * 복사본이 없는 수업 시간만 여기서 채운다. 시각은 한국 시간으로 셈한다.
 */

import { CalendarEvent, Enrollment, Registration, Syllabus } from "../../../models/index.js";
import { blockDay } from "./timeBlock.js";
import { allDayParts, seoulDateTime, seoulParts } from "./wallTime.js";

const DAY_MS = 24 * 60 * 60 * 1000;
const DAY_INDEX = { 일: 0, 월: 1, 화: 2, 수: 3, 목: 4, 금: 5, 토: 6 };
export const CLASS_SOURCES = Object.freeze(["enrollment", "syllabus"]);
const HM_RE = /^([01]?\d|2[0-3]):[0-5]\d$/;

const addDays = (date, n) => {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d) + n * DAY_MS).toISOString().slice(0, 10);
};
const weekday = (date) => {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
};
const pad = (hm) => (hm.length === 4 ? `0${hm}` : hm);
const squash = (text) => String(text || "").replace(/\s+/g, "").toLowerCase();

/**
 * 수업 시간 블록을 기간 [queryStart, queryEnd] 안의 회차로 편다. 학기 등록 기간(period) 밖의 날은 넣지 않는다.
 * @param {{ sources: { sourceType: string, id: string, title: string, classroom?: string, time: object[] }[],
 *   period?: { start?: Date|string, end?: Date|string }, queryStart: Date, queryEnd: Date, skip?: Set<string> }} input
 *   skip: 이미 캘린더에 복사본이 있는 sourceId(`syllabus_<id>_<idx>`).
 * @returns {object[]} 개인 일정과 같은 모양(title·start·end·sourceType·sourceId·description).
 */
export const classOccurrences = ({ sources = [], period = {}, queryStart, queryEnd, skip = new Set(), at = undefined }) => {
  if (!(queryStart instanceof Date) || !(queryEnd instanceof Date)) return [];
  const periodStart = period?.start ? new Date(period.start) : null;
  const periodEnd = period?.end ? new Date(period.end) : null;
  const firstDay = seoulParts(queryStart, at).date;
  const lastDay = seoulParts(queryEnd, at).date;
  const out = [];
  for (const source of sources) {
    (source.time || []).forEach((block, idx) => {
      const sourceId = `${source.sourceType}_${source.id}_${idx}`;
      const day = DAY_INDEX[blockDay(block)];
      const startHm = String(block?.start || "").trim();
      const endHm = String(block?.end || "").trim();
      if (skip.has(sourceId) || day == null || !HM_RE.test(startHm) || !HM_RE.test(endHm)) return;
      for (let date = firstDay; date <= lastDay; date = addDays(date, 1)) {
        if (weekday(date) !== day) continue;
        const start = seoulDateTime(date, pad(startHm), at);
        const end = seoulDateTime(date, pad(endHm), at);
        if (!start || !end || end < queryStart || start > queryEnd) continue;
        // 학기 등록 기간은 날짜로 본다(기간 끝날 0시로 저장된 곳이 있어 시각으로 비교하면 마지막 날이 빠진다).
        if (periodStart && date < allDayParts(periodStart, at)) continue;
        if (periodEnd && date > allDayParts(periodEnd, at)) continue;
        out.push({
          _id: `${sourceId}_${date}`,
          sourceType: source.sourceType,
          sourceId,
          title: source.title,
          description: source.classroom ? `강의실: ${source.classroom}` : "",
          start,
          end,
          isAllDay: false,
          scope: "personal",
          fromTimetable: true,
        });
      }
    });
  }
  return out.sort((a, b) => a.start - b.start);
};

/** title 거르기: 띄어쓰기·대소문자 무시, 일부도 됨(personalCalendar의 titleFilter와 같은 뜻). */
export const titleMatches = (title, wanted) => !wanted || squash(title).includes(squash(wanted));

/**
 * 이번 학기 내 수업(담당 수업·수강 수업) 중 캘린더에 복사본이 없는 시간을 기간 회차로 읽는다.
 * 화면이 숨긴 수업(isHiddenFromCalendar)은 넣지 않는다(syncEnrollments와 같은 규칙).
 */
export const listTimetableClasses = async (academyId, userId, seasonId, queryStart, queryEnd, { title, at } = {}) => {
  if (!academyId || !userId || !seasonId) return [];
  const registration = await Registration(academyId).findOne({ season: seasonId, user: userId }).select("role period").lean();
  if (!registration) return [];
  const [enrollments, syllabi, synced] = await Promise.all([
    Enrollment(academyId)
      .find({ season: seasonId, student: userId, isHiddenFromCalendar: { $ne: true } })
      .select("_id classTitle time classroom")
      .lean(),
    registration.role === "teacher"
      ? Syllabus(academyId).find({ season: seasonId, "teachers._id": userId }).select("_id classTitle time classroom teachers").lean()
      : [],
    // 지운(dismissed) 복사본도 센다. 사용자가 캘린더에서 지운 수업을 다시 살리지 않는다.
    CalendarEvent(academyId)
      .find({ scope: "personal", user: userId, sourceType: { $in: CLASS_SOURCES } })
      .select("sourceId")
      .lean(),
  ]);
  const skip = new Set((synced || []).map((event) => String(event?.sourceId || "")).filter(Boolean));
  const sources = [
    ...(enrollments || []).map((e) => ({ sourceType: "enrollment", id: String(e._id), title: e.classTitle, classroom: e.classroom, time: e.time })),
    ...(syllabi || [])
      .filter((s) => !(s.teachers || []).find((t) => String(t?._id) === String(userId))?.isHiddenFromCalendar)
      .map((s) => ({ sourceType: "syllabus", id: String(s._id), title: s.classTitle, classroom: s.classroom, time: s.time })),
  ].filter((source) => titleMatches(source.title, title));
  return classOccurrences({ sources, period: registration.period, queryStart, queryEnd, skip, at });
};
