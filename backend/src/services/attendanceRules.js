/**
 * 수업 출석부 규칙을 한곳에 둔다.
 *
 * 출석부는 수업(syllabus)·날짜·학생마다 한 줄이다. 상태는 출석·지각·조퇴·결석 넷이고,
 * 출석이 아닌 상태에는 사유(질병·미인정·기타)와 메모를 붙일 수 있다.
 * 누가 쓰고 읽는지, 어떤 날짜가 수업 날인지, 입력값이 맞는지를 여기서 정한다.
 *
 * 이 파일은 DB를 부르지 않는다. 컨트롤러가 필요한 문서를 읽어 넘기고, 여기서는 판정만 한다(시험이 DB 없이 돈다).
 */

import { isSchoolManager } from "../utils/schoolManager.js";
import { isParentAccount } from "./parentAccess.js";
import { blockWeekday } from "../utils/weekday.js";
import { FIELD_INVALID, FIELD_REQUIRED } from "../messages/index.js";

export const ATTENDANCE_STATUSES = ["present", "late", "early", "absent"];
export const ATTENDANCE_REASONS = ["sick", "unexcused", "other"];
export const ATTENDANCE_MEMO_MAX = 200;

/** 한 번에 만들 수 있는 수업 날 수의 상한. 학기 기간이 잘못 들어가도 끝없이 돌지 않게 한다. */
const MAX_SESSIONS = 400;

const OBJECT_ID = /^[0-9a-f]{24}$/i;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

const deny = (status, message) => ({ ok: false, status, message });

/** 문자열 ObjectId인지. 객체·배열(쿼리 연산자)은 받지 않는다. */
export const isObjectIdString = (value) => typeof value === "string" && OBJECT_ID.test(value);

/** "YYYY-MM-DD" 꼴이고 달력에 있는 날짜인지. */
export const isDateString = (value) => {
  if (typeof value !== "string" || !DATE.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
};

/**
 * 시간표 칸(syllabus.time)에서 수업 요일(0=일 … 6=토)을 뽑는다.
 * 요일을 읽는 규칙은 utils/weekday.js.
 *
 * @param {{ day?: string, label?: string }[] | undefined} time
 * @returns {number[]} 오름차순, 중복 없음
 */
export const classWeekdays = (time) => {
  const days = new Set();
  for (const block of Array.isArray(time) ? time : []) {
    const weekday = blockWeekday(block);
    if (weekday !== null) days.add(weekday);
  }
  return [...days].sort((a, b) => a - b);
};

/**
 * 학기 기간 안에서 수업 요일에 해당하는 날짜를 모두 뽑는다.
 * 기간이나 요일이 없으면 빈 배열이다(교사는 기록이 있는 날짜만 보게 된다).
 *
 * @param {{ time?: object[], period?: { start?: string, end?: string } | null }} args
 * @returns {string[]} "YYYY-MM-DD" 오름차순
 */
export const listSessionDates = ({ time, period }) => {
  const weekdays = classWeekdays(time);
  if (!weekdays.length || !isDateString(period?.start) || !isDateString(period?.end)) return [];
  const end = new Date(`${period.end}T00:00:00Z`);
  const dates = [];
  for (
    let day = new Date(`${period.start}T00:00:00Z`);
    day <= end && dates.length < MAX_SESSIONS;
    day.setUTCDate(day.getUTCDate() + 1)
  ) {
    if (weekdays.includes(day.getUTCDay())) dates.push(day.toISOString().slice(0, 10));
  }
  return dates;
};

/**
 * 출석을 입력할 수 있는 사람: 수업 담당 교사(_id 또는 아이디가 같음)와 그 학교 관리자.
 * 화면의 isCourseMentor와 같은 규칙이다.
 *
 * @param {{ _id?: unknown, userId?: string }} user
 * @param {{ school?: unknown, teachers?: { _id?: unknown, userId?: string }[] }} syllabus
 */
export const canManageAttendance = (user, syllabus) => {
  if (!user || !syllabus) return false;
  if (isSchoolManager(user, syllabus.school)) return true;
  if (isParentAccount(user)) return false;
  const meId = user._id != null ? String(user._id) : "";
  const meLogin = user.userId || "";
  return (Array.isArray(syllabus.teachers) ? syllabus.teachers : []).some(
    (teacher) =>
      (meId !== "" && teacher?._id != null && String(teacher._id) === meId) ||
      (meLogin !== "" && teacher?.userId === meLogin)
  );
};

/**
 * 학기 기간 안의 날짜인가(#2556). 기간이 없으면 막지 않는다. 키보드로 연도를 쓰다 「0002-12-23」처럼 저장되던 것을 서버에서도 막는다.
 * @param {string} date "YYYY-MM-DD"
 * @param {{start?: string, end?: string} | null | undefined} period
 */
export const isInPeriod = (date, period) =>
  !isDateString(period?.start) || !isDateString(period?.end) || (date >= period.start && date <= period.end);

/**
 * 출석 한 칸 저장 요청을 확인한다. status가 null이면 그 칸을 지운다.
 * 출석(present)에는 사유를 두지 않는다.
 *
 * @param {Record<string, unknown>} body
 * @returns {{ ok: true, value: { syllabus: string, student: string, date: string, status: string | null, reason: string, memo: string } } | { ok: false, status: number, message: string }}
 */
export const parseAttendanceInput = (body = {}) => {
  for (const field of ["syllabus", "student"]) {
    if (!(field in body)) return deny(400, FIELD_REQUIRED(field));
    if (!isObjectIdString(body[field])) return deny(400, FIELD_INVALID(field));
  }
  if (!("date" in body)) return deny(400, FIELD_REQUIRED("date"));
  if (!isDateString(body.date)) return deny(400, FIELD_INVALID("date"));
  if (!("status" in body)) return deny(400, FIELD_REQUIRED("status"));
  const status = body.status ?? null;
  if (status !== null && !ATTENDANCE_STATUSES.includes(status)) {
    return deny(400, FIELD_INVALID("status"));
  }
  const reason = body.reason ?? "";
  if (reason !== "" && !ATTENDANCE_REASONS.includes(reason)) return deny(400, FIELD_INVALID("reason"));
  const memo = body.memo ?? "";
  if (typeof memo !== "string" || memo.length > ATTENDANCE_MEMO_MAX) return deny(400, FIELD_INVALID("memo"));
  return {
    ok: true,
    value: {
      syllabus: body.syllabus,
      student: body.student,
      date: body.date,
      status,
      reason: status === null || status === "present" ? "" : reason,
      memo: status === null ? "" : memo.trim(),
    },
  };
};

/**
 * "모두 출석" 요청을 확인한다. 그날 아직 기록이 없는 학생만 출석으로 채운다.
 *
 * @param {Record<string, unknown>} body
 */
export const parseMarkAllInput = (body = {}) => {
  if (!("syllabus" in body)) return deny(400, FIELD_REQUIRED("syllabus"));
  if (!isObjectIdString(body.syllabus)) return deny(400, FIELD_INVALID("syllabus"));
  if (!("date" in body)) return deny(400, FIELD_REQUIRED("date"));
  if (!isDateString(body.date)) return deny(400, FIELD_INVALID("date"));
  return { ok: true, value: { syllabus: body.syllabus, date: body.date } };
};

/**
 * 응답으로 보낼 출석 한 줄. 내부 필드(_ct 등)는 빼고 화면이 쓰는 값만 남긴다.
 *
 * @param {object} record
 */
export const toAttendanceView = (record) => ({
  _id: String(record._id),
  student: String(record.student),
  date: record.date,
  status: record.status,
  reason: record.reason || "",
  memo: record.memo || "",
  updatedAt: record.updatedAt,
});

/**
 * 상태별 합계.
 *
 * @param {{ status: string }[]} records
 * @returns {{ present: number, late: number, early: number, absent: number }}
 */
export const summarizeAttendance = (records) => {
  const summary = { present: 0, late: 0, early: 0, absent: 0 };
  for (const record of Array.isArray(records) ? records : []) {
    if (record && record.status in summary) summary[record.status] += 1;
  }
  return summary;
};
