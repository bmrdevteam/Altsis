/**
 * Attendance namespace
 * @namespace APIs.AttendanceAPI
 *
 * 수업 출석부. 담당 교사와 학교 관리자가 입력하고, 학생은 자기 출석만 본다.
 * 판정 규칙은 services/attendanceRules.js에 있다.
 */

import { Attendance, Enrollment, Season, Syllabus } from "../models/index.js";
import { logger } from "../log/logger.js";
import { FIELD_INVALID, FIELD_REQUIRED, PERMISSION_DENIED, __NOT_FOUND } from "../messages/index.js";
import {
  canManageAttendance,
  isObjectIdString,
  listSessionDates,
  isInPeriod,
  parseAttendanceInput,
  parseMarkAllInput,
  toAttendanceView,
} from "../services/attendanceRules.js";

const SERVER_ERROR = { message: "서버 오류가 발생했습니다." };

const loadSyllabus = (academyId, _id) =>
  Syllabus(academyId).findById(_id).select("school season teachers time").lean();

/**
 * @memberof APIs.AttendanceAPI
 * @function RAttendances API
 * @description 수업 출석부 조회. 교사·학교 관리자는 모든 학생, 수강생은 자기 출석만 받는다.
 * @version 1.0.0
 *
 * @param {Object} req
 * @param {"GET"} req.method
 * @param {"/attendances?syllabus=ObjectId"} req.url
 *
 * @param {Object} res
 * @param {boolean} res.canEdit - 출석을 입력할 수 있는지
 * @param {string[]} res.sessions - 시간표와 학기 기간으로 만든 수업 날짜
 * @param {Object[]} res.records - 출석 기록. 학생에게는 메모를 비워 보낸다
 */
/** 출석 날짜가 그 수업 학기 기간 안인가(#2556). */
const dateInSeason = async (academyId, syllabus, date) => {
  const season = await Season(academyId).findById(syllabus.season).select("period").lean();
  return isInPeriod(date, season?.period);
};

export const find = async (req, res) => {
  try {
    if (!("syllabus" in req.query)) {
      return res.status(400).send({ message: FIELD_REQUIRED("syllabus") });
    }
    if (!isObjectIdString(req.query.syllabus)) {
      return res.status(400).send({ message: FIELD_INVALID("syllabus") });
    }
    const academyId = req.user.academyId;
    const syllabus = await loadSyllabus(academyId, req.query.syllabus);
    if (!syllabus) return res.status(404).send({ message: __NOT_FOUND("syllabus") });

    const canEdit = canManageAttendance(req.user, syllabus);
    if (!canEdit) {
      const enrolled = await Enrollment(academyId).exists({
        syllabus: syllabus._id,
        student: req.user._id,
      });
      if (!enrolled) return res.status(403).send({ message: PERMISSION_DENIED });
    }

    const season = await Season(academyId).findById(syllabus.season).select("period").lean();
    const sessions = listSessionDates({ time: syllabus.time, period: season?.period });
    const records = await Attendance(academyId)
      .find(canEdit ? { syllabus: syllabus._id } : { syllabus: syllabus._id, student: req.user._id })
      .sort({ date: 1 });

    return res.status(200).send({
      canEdit,
      sessions,
      period: season?.period ? { start: season.period.start, end: season.period.end } : null,
      // 메모는 교사가 적는 기록이라 학생에게는 보내지 않는다.
      records: records.map((record) => {
        const view = toAttendanceView(record);
        return canEdit ? view : { ...view, memo: "" };
      }),
    });
  } catch (err) {
    logger.error(err.message);
    return res.status(500).send(SERVER_ERROR);
  }
};

/**
 * 한 칸을 쓴다. 같은 칸을 두 요청이 동시에 처음 만들면 늦은 쪽은 앞 줄을 고친다.
 * keepExisting이면 이미 있는 칸은 건드리지 않는다(모두 출석).
 */
const writeRecord = async (academyId, syllabus, value, updatedBy, { keepExisting = false } = {}) => {
  const model = Attendance(academyId);
  const key = { syllabus: syllabus._id, date: value.date, student: value.student };
  const fields = { status: value.status, reason: value.reason, memo: value.memo, updatedBy };
  const overwrite = (doc) => {
    if (keepExisting) return doc;
    doc.set(fields);
    return doc.save();
  };
  const existing = await model.findOne(key);
  if (existing) return overwrite(existing);
  try {
    return await new model({ ...key, season: syllabus.season, school: syllabus.school, ...fields }).save();
  } catch (err) {
    if (err?.code !== 11000) throw err;
    return overwrite(await model.findOne(key));
  }
};

/**
 * @memberof APIs.AttendanceAPI
 * @function UAttendance API
 * @description 출석 한 칸 저장(자동 저장). status가 null이면 그 칸을 지운다.
 * @version 1.0.0
 *
 * @param {Object} req
 * @param {"PUT"} req.method
 * @param {"/attendances"} req.url
 * @param {Object} req.body
 * @param {string} req.body.syllabus
 * @param {string} req.body.student
 * @param {string} req.body.date - "YYYY-MM-DD"
 * @param {string|null} req.body.status - present | late | early | absent | null
 * @param {string} [req.body.reason] - sick | unexcused | other
 * @param {string} [req.body.memo]
 *
 * @param {Object} res
 * @param {Object|null} res.attendance
 */
export const update = async (req, res) => {
  try {
    const parsed = parseAttendanceInput(req.body);
    if (!parsed.ok) return res.status(parsed.status).send({ message: parsed.message });
    const value = parsed.value;
    const academyId = req.user.academyId;

    const syllabus = await loadSyllabus(academyId, value.syllabus);
    if (!syllabus) return res.status(404).send({ message: __NOT_FOUND("syllabus") });
    if (!canManageAttendance(req.user, syllabus)) {
      return res.status(403).send({ message: PERMISSION_DENIED });
    }
    // 지우기는 학기 밖 날짜도 받는다: 이미 잘못 적힌 칸을 지울 수 있게
    if (value.status !== null && !(await dateInSeason(academyId, syllabus, value.date))) {
      return res.status(400).send({ message: FIELD_INVALID("date") });
    }
    const enrolled = await Enrollment(academyId).exists({
      syllabus: syllabus._id,
      student: value.student,
    });
    if (!enrolled) return res.status(404).send({ message: __NOT_FOUND("enrollment") });

    if (value.status === null) {
      await Attendance(academyId).deleteOne({
        syllabus: syllabus._id,
        date: value.date,
        student: value.student,
      });
      return res.status(200).send({ attendance: null });
    }

    const record = await writeRecord(academyId, syllabus, value, req.user._id);
    return res.status(200).send({ attendance: toAttendanceView(record) });
  } catch (err) {
    logger.error(err.message);
    return res.status(500).send(SERVER_ERROR);
  }
};

/**
 * @memberof APIs.AttendanceAPI
 * @function CMarkAllPresent API
 * @description 모두 출석. 그날 아직 기록이 없는 수강생만 출석으로 채운다. 이미 적은 칸은 그대로 둔다.
 * @version 1.0.0
 *
 * @param {Object} req
 * @param {"POST"} req.method
 * @param {"/attendances/mark-all"} req.url
 * @param {Object} req.body
 * @param {string} req.body.syllabus
 * @param {string} req.body.date - "YYYY-MM-DD"
 *
 * @param {Object} res
 * @param {Object[]} res.records - 그날의 출석 기록 전체
 */
export const markAllPresent = async (req, res) => {
  try {
    const parsed = parseMarkAllInput(req.body);
    if (!parsed.ok) return res.status(parsed.status).send({ message: parsed.message });
    const { date } = parsed.value;
    const academyId = req.user.academyId;

    const syllabus = await loadSyllabus(academyId, parsed.value.syllabus);
    if (!syllabus) return res.status(404).send({ message: __NOT_FOUND("syllabus") });
    if (!canManageAttendance(req.user, syllabus)) {
      return res.status(403).send({ message: PERMISSION_DENIED });
    }
    if (!(await dateInSeason(academyId, syllabus, date))) {
      return res.status(400).send({ message: FIELD_INVALID("date") });
    }

    const enrollments = await Enrollment(academyId)
      .find({ syllabus: syllabus._id })
      .select("student")
      .lean();
    const done = await Attendance(academyId)
      .find({ syllabus: syllabus._id, date })
      .select("student")
      .lean();
    const doneIds = new Set(done.map((row) => String(row.student)));
    const missing = enrollments.filter((row) => !doneIds.has(String(row.student)));

    // 메모 암호화 플러그인이 저장 훅에서 서명을 붙이므로 insertMany 대신 한 줄씩 저장한다.
    await Promise.all(
      missing.map((row) =>
        writeRecord(
          academyId,
          syllabus,
          { date, student: row.student, status: "present", reason: "", memo: "" },
          req.user._id,
          { keepExisting: true }
        )
      )
    );

    const records = await Attendance(academyId).find({ syllabus: syllabus._id, date });
    return res.status(200).send({ records: records.map(toAttendanceView) });
  } catch (err) {
    logger.error(err.message);
    return res.status(500).send(SERVER_ERROR);
  }
};
