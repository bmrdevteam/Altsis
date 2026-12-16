/**
 * EnrollmentAPI namespace
 * @namespace APIs.EnrollmentAPI
 * @see TEnrollment in {@link Models.Enrollment}
 */

import { Enrollment, Syllabus, Registration, CalendarEvent, Board, Season } from "../models/index.js";
import { isSchoolManager } from "../utils/schoolManager.js";
import {
  isStudentEditableField,
  isTeacherEditableField,
  resolveFormEvaluation,
} from "../utils/evaluationForm.js";
import { getIoEnrollment } from "../utils/webSocket.js";
import { logger } from "../log/logger.js";
import { sendAutoNotification } from "../services/notifications.js";
import {
  checkEnrollmentTarget,
  decideEnrollmentListAccess,
  hideOthersPrivateFields,
  isObjectIdString,
  isOwnEnrollmentQuery,
  parseEnrollmentListQuery,
} from "../services/enrollmentAccess.js";
import { syncBoardChatParticipants } from "../services/boardChat.js";
import PQueue from "p-queue";
import _ from "lodash";
import {
  CREDIT_LIMIT_EXCEEDED,
  FIELD_INVALID,
  FIELD_IN_USE,
  FIELD_REQUIRED,
  PERMISSION_DENIED,
  STUDENTS_FULL,
  SYLLABUS_NOT_CONFIRMED,
  TIME_DUPLICATED,
  __NOT_FOUND,
} from "../messages/index.js";

/**
 * @memberof APIs.EnrollmentAPI
 * @function *common
 *
 * @param {Object} req
 * @param {Object} res
 *
 * @throws {}
 * | status | message          | description                       |
 * | :----- | :--------------- | :-------------------------------- |
 * | 404    | ENROLLMENT_NOT_FOUND | if enrollment is not found  |
 */

const isTimeOverlapped = (enrollments, syllabus) => {
  const unavailableTime = _.flatten(
    enrollments.map((enrollment) => enrollment.time)
  );
  const unavailableTimeLabels = _([...unavailableTime, ...syllabus.time])
    .groupBy((x) => x.label)
    .pickBy((x) => x.length > 1)
    .keys()
    .value();
  return unavailableTimeLabels.length != 0;
};

// create a new queue, and pass how many you want to exec at once
const queue = new PQueue({ concurrency: 1 });

let taskRequested = 0;
let taskCompleted = 0;
let taskActivated = 0;

// active event handler
queue.on("active", () => {
  taskActivated += 1;
});

// next event(task completed normally or with an error) handler
queue.on("next", () => {
  taskCompleted += 1;
});

// Add task to the queue.
async function queueEnroll(req) {
  return queue.add(() => exec(req));
}

// Exec CEnrollment
const exec = async (req) => {
  try {
    const _Enrollment = Enrollment(req.user.academyId);

    // 1. syllabus 조회
    const syllabus = await Syllabus(req.user.academyId).findById(
      req.body.syllabus
    );
    if (!syllabus) {
      const err = new Error(__NOT_FOUND("syllabus"));
      err.status = 404;
      throw err;
    }

    // 2. registration 조회
    const registration = await Registration(req.user.academyId).findById(
      req.body.registration
    );
    if (!registration) {
      const err = new Error(__NOT_FOUND("registration"));
      err.status = 404;
      throw err;
    }

    // 2-1. 등록·수업·학기가 같은 학기·학교이고 그 학기가 열려 있는지(신청하는 사람과 상관없이 먼저 본다)
    const season = await Season(req.user.academyId)
      .findById(syllabus.season)
      .select("school isActivated maxCredit");
    const target = checkEnrollmentTarget({ syllabus, registration, season });
    if (!target.ok) {
      const err = new Error(target.message);
      err.status = target.status;
      throw err;
    }

    // 3. 이미 신청한 수업인지 확인
    const exEnrollments = await _Enrollment.find({
      student: registration.user,
      season: syllabus.season,
    });
    if (_.find(exEnrollments, { syllabus: syllabus._id })) {
      const err = new Error(FIELD_IN_USE("enrollment"));
      err.status = 409;
      throw err;
    }

    // 4. 수강정원 확인
    if (syllabus.limit !== 0 && syllabus.count >= syllabus.limit) {
      const err = new Error(STUDENTS_FULL);
      err.status = 409;
      throw err;
    }

    // 4-1. 최대 신청 학점 확인
    if (season.maxCredit > 0) {
      const currentPoints = _.sumBy(exEnrollments, (e) => e.point || 0);
      if (currentPoints + (syllabus.point || 0) > season.maxCredit) {
        const err = new Error(CREDIT_LIMIT_EXCEEDED);
        err.status = 409;
        throw err;
      }
    }

    // 5. 수강신청 가능한 시간인가?
    if (isTimeOverlapped(exEnrollments, syllabus)) {
      const err = new Error(TIME_DUPLICATED);
      err.status = 409;
      throw err;
    }

    /* 6~8단계는 요청이 들어온 시점에서 이미 검증되었을 가능성이 높음 */

    // 6. 승인된 수업인지 확인
    for (let i = 0; i < syllabus.teachers.length; i++) {
      if (!syllabus.teachers[i].confirmed) {
        const err = new Error(SYLLABUS_NOT_CONFIRMED);
        err.status = 409;
        throw err;
      }
    }

    // 7. 권한 검사
    let isMentorInvitation = false;

    // 7-1. 사용자가 수강신청을 직접 하는 경우
    if (req.user._id.equals(registration.user)) {
      if (!registration.permissionEnrollmentV2) {
        const err = new Error(PERMISSION_DENIED);
        err.status = 403;
        throw err;
      }
    }
    // 7-2. 멘토가 수강생을 초대하는 경우
    else if (_.find(syllabus.teachers, { _id: req.user._id }) || isSchoolManager(req.user, syllabus.school)) {
      const teacherRegistration = await Registration(
        req.user.academyId
      ).findOne({ season: syllabus.season, user: req.user._id });
      if (!teacherRegistration) {
        const err = new Error(__NOT_FOUND("teacherRegistration"));
        err.status = 404;
        throw err;
      }
      if (!teacherRegistration.permissionEnrollmentV2) {
        const err = new Error(PERMISSION_DENIED);
        err.status = 403;
        throw err;
      }
      isMentorInvitation = true;
    }
    // 7-3. 모두 아닌 경우
    else {
      const err = new Error(PERMISSION_DENIED);
      err.status = 403;
      throw err;
    }

    // 8. 수강신청 완료 (enrollment 생성)
    const enrollment = new _Enrollment({
      ...syllabus.getSubdocument(),
      student: registration.user,
      studentId: registration.userId,
      studentName: registration.userName,
      studentGrade: registration.grade,
    });

    // 9. evaluation 동기화
    enrollment.evaluation = {};
    // 다른 시즌에 같은 수업이 있는 경우
    const eYear = await _Enrollment.findOne({
      school: enrollment.school,
      year: enrollment.year,
      student: enrollment.student,
      subject: enrollment.subject,
    });
    if (eYear) {
      for (let obj of registration.formEvaluation) {
        if (obj.combineBy === "year") {
          enrollment.evaluation[obj.label] =
            eYear.evaluation[obj.label] || "";
        }
      }
    }
    // 같은 시즌에 같은 수업이 있는 경우
    const eTerm = _.find(exEnrollments, (e) =>
      _.isEqual(enrollment.subject, e.subject)
    );
    if (eTerm) {
      for (let obj of registration.formEvaluation) {
        enrollment.evaluation[obj.label] = eTerm.evaluation[obj.label] || "";
      }
    }
    await enrollment.save();
    syllabus.count = syllabus.count + 1;
    await syllabus.save();

    // 10. 수업 보드(altBoard) 멤버 동기화
    if (syllabus.altBoard) {
      try {
        const board = await Board(req.user.academyId).findById(syllabus.altBoard);
        if (board && board.isActive) {
          const studentId = registration.user.toString();
          if (!board.altBoardRole?.has(studentId)) {
            board.altBoardRole = board.altBoardRole || new Map();
            board.altBoardRole.set(studentId, "respondent");

            const alreadyInMembers = board.members?.users?.some(
              (u) => u.user?.toString() === studentId
            );
            if (!alreadyInMembers) {
              board.members.users.push({
                user: registration.user,
                userId: registration.userId,
                userName: registration.userName,
              });
            }
            board.markModified("altBoardRole");
            board.markModified("members");
            await board.save();
            await syncBoardChatParticipants(req.user.academyId, board);
          }
        }
      } catch (boardErr) {
        logger.warn(`Failed to sync altBoard member on enroll: ${boardErr.message}`);
      }
    }

    // 11. 멘토 초대인 경우 알림 발송
    if (isMentorInvitation) {
      try {
        await sendAutoNotification({
          academyId: req.user.academyId,
          toUserList: [
            {
              user: registration.user,
              userId: registration.userId,
              userName: registration.userName,
            },
          ],
          notificationType: "classInvitation",
          category: "수업 초대",
          title: `${syllabus.classTitle} 수업에 초대되었습니다`,
          description: `${req.user.userName}님이 ${syllabus.classTitle} 수업에 초대하였습니다.`,
          relatedEntity: {
            type: "enrollment",
            id: enrollment._id,
          },
          fromUser: req.user,
        });
      } catch (notifErr) {
        logger.warn(`Failed to send class invitation notification: ${notifErr.message}`);
      }
    }
  } catch (err) {
    throw err;
  }
};

export const getTaskCompleted = () => {
  return taskCompleted;
};

export const getTaskRequested = () => {
  return taskRequested;
};

/**
 * @memberof APIs.EnrollmentAPI
 * @function CEnrollment API
 * @description 수강신청 API
 * @version 2.0.0
 *
 * @param {Object} req
 *
 * @param {"POST"} req.method
 * @param {"/enrollments"} req.url
 *
 * @param {Object} req.user
 *
 * @param {Object} req.body
 * @param {string} req.body.syllabus - ObjectId of syllabus
 * @param {string} req.body.registration - ObjectId of registration
 * @param {string?} req.body.socketId
 *
 * @param {Object} res
 *
 * @throws {}
 * | status | message          | description                       |
 * | :----- | :--------------- | :-------------------------------- |
 * | 409    | ENROLLMENT_IN_USE | if enrollment is already made  |
 * | 409    | STUDENTS_FULL | if syllabus.limit!==0 and syllabus.count>=syllabus.limit  |
 * | 409    | TIME_DUPLICATED | if time is duplicated  |
 *
 */
export const enroll = async (req, res) => {
  try {
    for (let field of ["syllabus", "registration"]) {
      if (!(field in req.body)) {
        return res.status(400).send({ message: FIELD_REQUIRED(field) });
      }
      if (!isObjectIdString(req.body[field])) {
        return res.status(400).send({ message: FIELD_INVALID(field) });
      }
    }

    const taskIdx = ++taskRequested;

    // send waiting order to user with socket
    if ("socketId" in req.body && taskIdx - taskCompleted > 10) {
      getIoEnrollment()
        .to(req.body.socketId)
        .emit("responseWaitingOrder", {
          waitingOrder: taskIdx - taskCompleted,
          waitingBehind: 0,
          taskIdx,
        });
    }

    try {
      await queueEnroll(req, res);
    } catch (err) {
      // 이미 수강 중·정원 초과·시간 겹침 같은 까닭은 그대로 보낸다(화면이 MESSAGE로 옮기고, Alter도 까닭을 말한다).
      // 전에는 모두 "서버 오류"로 보내 화면 초대 실패 목록이 "알 수 없는 에러"만 보였다(#781).
      const status = Number(err.status) || 500;
      return res.status(status).send({ message: status < 500 && err.message ? err.message : "서버 오류가 발생했습니다." });
    }
    return res.status(200).send({});
  } catch (err) {
    logger.error(err.message);
    return res.status(500).send({ message: "서버 오류가 발생했습니다." });
  }
};

/**
 * @memberof APIs.EnrollmentAPI
 * @function REnrollments API
 * @description 수강 정보 목록 조회 API
 * @version 2.0.0
 *
 * @param {Object} req
 *
 * @param {"GET"} req.method
 * @param {"/enrollments"} req.url
 *
 * @param {Object} req.query
 * @param {string?} req.query.syllabus - ObjectId of syllabus
 * @param {string?} req.query.season - ObjectId of season
 * @param {string?} req.query.student - ObjectId of student
 *
 * @param {Object} req.user
 *
 * @param {Object} res
 * @param {Object[]} res.enrollments
 *
 */

/**
 * @memberof APIs.EnrollmentAPI
 * @function REnrollment API
 * @description 수강 정보 조회 API
 * @version 2.0.0
 *
 * @param {Object} req
 *
 * @param {"GET"} req.method
 * @param {"/enrollments/:_id"} req.url
 *
 * @param {Object} req.user
 *
 * @param {Object} res
 * @param {Object} res.enrollment
 *
 */
export const find = async (req, res) => {
  try {
    if (req.params._id) {
      const enrollment = await Enrollment(req.user.academyId).findById(
        req.params._id
      );
      if (!enrollment) {
        return res.status(404).send({ message: __NOT_FOUND("enrollment") });
      }

      if (!enrollment.student.equals(req.user._id)) {
        return res.status(403).send({ message: PERMISSION_DENIED });
      }

      const registration = await Registration(req.user.academyId).findOne({
        season: enrollment.season,
        user: req.user._id,
      });
      if (!registration) {
        return res.status(404).send({ message: __NOT_FOUND("registration") });
      }
      const evaluation = {};
      for (let item of registration.formEvaluation) {
        if (item.auth.view.student) {
          evaluation[item.label] = enrollment.evaluation[item.label];
        }
      }
      enrollment.evaluation = evaluation;

      return res.status(200).send({ enrollment });
    }

    // 목록: 쿼리를 그대로 넘기지 않고 services/enrollmentAccess의 규칙으로 읽을 범위를 정한다.
    const parsed = parseEnrollmentListQuery(req.query);
    if (!parsed.ok) {
      return res.status(parsed.status).send({ message: parsed.message });
    }
    const { query } = parsed;
    const academyId = req.user.academyId;
    const own = isOwnEnrollmentQuery(req.user, query);

    const syllabus =
      !own && query.syllabus
        ? await Syllabus(academyId).findById(query.syllabus).select("school season teachers").lean()
        : null;
    const seasonId = own ? null : syllabus?.season ?? query.season;
    const season =
      !syllabus && seasonId
        ? await Season(academyId).findById(seasonId).select("school").lean()
        : null;
    const viewerInSeason = seasonId
      ? Boolean(await Registration(academyId).exists({ season: seasonId, user: req.user._id }))
      : false;

    const access = decideEnrollmentListAccess({ user: req.user, query, syllabus, season, viewerInSeason });
    if (!access.ok) {
      return res.status(access.status).send({ message: access.message });
    }

    const enrollments = await Enrollment(academyId)
      .find(access.filter)
      .select("-evaluation")
      .lean();

    return res.status(200).send({ enrollments: hideOthersPrivateFields(enrollments, req.user._id) });
  } catch (err) {
    logger.error(err.message);
    return res.status(500).send({ message: "서버 오류가 발생했습니다." });
  }
};

/**
 * @memberof APIs.EnrollmentAPI
 * @function REnrollmentsWithEvaluation API
 * @description 평가 목록 조회 API
 * @version 2.0.0
 *
 * @param {Object} req
 *
 * @param {"GET"} req.method
 * @param {"/enrollments/evaluations"} req.url
 *
 * @param {Object} req.query
 * @param {string?} req.query.syllabus - ObjectId of syllabus
 * @param {string?} req.query.school - ObjectId of school
 * @param {string?} req.query.student - ObjectId of student
 *
 * @param {Object} req.user
 *
 * @param {Object} res
 * @param {Object[]} res.enrollments
 * @param {Object?} res.syllabus - if req.query.syllabus is used
 *
 */
export const findEvaluations = async (req, res) => {
  try {
    if ("syllabus" in req.query) {
      const syllabus = await Syllabus(req.user.academyId).findById(
        req.query.syllabus
      );
      if (!syllabus) {
        return res.status(404).send({ message: __NOT_FOUND("syllabus") });
      }

      if (
        !_.find(syllabus.teachers, { _id: req.user._id }) &&
        !isSchoolManager(req.user, syllabus.school)
      ) {
        return res.status(403).send({ message: PERMISSION_DENIED });
      }
      const enrollments = await Enrollment(req.user.academyId)
        .find({
          syllabus: req.query.syllabus,
        })
        .select(["-info"]);

      return res.status(200).send({
        syllabus: syllabus.getSubdocument(),
        enrollments: enrollments.map((e) => {
          return {
            _id: e._id,
            student: e.student,
            studentId: e.studentId,
            studentName: e.studentName,
            studentGrade: e.studentGrade,
            evaluation: e.evaluation,
            createdAt: e.createdAt,
            updatedAt: e.updatedAt,
          };
        }),
      });
    }
    if ("school" in req.query && "student" in req.query) {
      const isOwnData = req.user._id.toString() === req.query.student;
      const staff = isSchoolManager(req.user, req.query.school);
      if (
        !isOwnData &&
        !staff &&
        !(await Registration(req.user.academyId).findOne({
          user: req.user._id,
          role: "teacher",
        }))
      ) {
        return res.status(403).send({ message: PERMISSION_DENIED });
      }

      const enrollments = await Enrollment(req.user.academyId)
        .find({ school: req.query.school, student: req.query.student })
        .select("-info");
      return res.status(200).send({ enrollments });
    }
    return res.status(403).send({ message: PERMISSION_DENIED });
  } catch (err) {
    logger.error(err.message);
    return res.status(500).send({ message: "서버 오류가 발생했습니다." });
  }
};

/**
 * @memberof APIs.EnrollmentAPI
 * @function UEvaluation API
 * @description 평가 수정 API
 * @version 2.0.0
 *
 * @param {Object} req
 *
 * @param {"PUT"} req.method
 * @param {"/enrollments/:_id/evaluation"} req.url
 *
 * @param {Object} req.user
 *
 * @param {Object} req.body
 * @param {Object} req.body.evaluation
 *
 * @param {Object} res
 *
 */
export const updateEvaluation = async (req, res) => {
  try {
    if (!("evaluation" in req.body)) {
      return res.status(400).send({ message: FIELD_REQUIRED("evaluation") });
    }

    const enrollment = await Enrollment(req.user.academyId).findById(
      req.params._id
    );
    if (!enrollment) {
      return res.status(404).send({ message: __NOT_FOUND("enrollment") });
    }

    let byMentor = false;
    let byStudent = false;
    if (_.find(enrollment.teachers, { _id: req.user._id }) || isSchoolManager(req.user, enrollment.school)) {
      byMentor = true;
    }
    if (enrollment.student.equals(req.user._id)) {
      byStudent = true;
    }
    if (!byMentor && !byStudent) {
      return res.status(403).send({ message: PERMISSION_DENIED });
    }

    // 유저 권한 확인
    const registration = await Registration(req.user.academyId).findOne({
      season: enrollment.season,
      user: req.user._id,
    });
    if (!registration) {
      return res.status(404).send({ message: __NOT_FOUND("registration") });
    }
    const schoolManager = isSchoolManager(req.user, enrollment.school);
    if (!registration.permissionEvaluationV2 && !(byMentor && schoolManager)) {
      return res.status(403).send({ message: PERMISSION_DENIED });
    }

    let formEvaluation = registration.formEvaluation;
    if (!Array.isArray(formEvaluation) || formEvaluation.length === 0) {
      const season = await Season(req.user.academyId)
        .findById(enrollment.season)
        .select("formEvaluation")
        .lean();
      formEvaluation = resolveFormEvaluation(
        formEvaluation,
        season?.formEvaluation
      );
    }

    const enrollmentsByTerm = await Enrollment(req.user.academyId)
      .find({
        _id: { $ne: enrollment._id },
        season: enrollment.season,
        student: enrollment.student,
        subject: enrollment.subject,
      })
      .select("+evaluation");

    const enrollmentsByYear = await Enrollment(req.user.academyId)
      .find({
        _id: { $ne: enrollment._id },
        school: enrollment.school,
        year: enrollment.year,
        term: { $ne: enrollment.term },
        student: enrollment.student,
        subject: enrollment.subject,
      })
      .select("+evaluation");

    for (let label in req.body.evaluation) {
      const obj = _.find(formEvaluation, { label });
      if (
        (byMentor && isTeacherEditableField(obj)) ||
        (byStudent && isStudentEditableField(obj))
      ) {
        enrollment.evaluation = {
          ...enrollment.evaluation,
          [label]: req.body.evaluation[label],
        };
        if (obj.combineBy === "term") {
          for (let e of enrollmentsByTerm)
            Object.assign(e.evaluation || {}, {
              [label]: req.body.evaluation[label],
            });
        } else {
          for (let e of enrollmentsByTerm)
            Object.assign(e.evaluation || {}, {
              [label]: req.body.evaluation[label],
            });
          for (let e of enrollmentsByYear)
            Object.assign(e.evaluation || {}, {
              [label]: req.body.evaluation[label],
            });
        }
      }
    }

    /* save documents */
    for (let e of [enrollment, ...enrollmentsByTerm, ...enrollmentsByYear]) {
      await e.save();
    }

    return res.status(200).send();
  } catch (err) {
    logger.error(err.message);
    return res.status(500).send({ message: "서버 오류가 발생했습니다." });
  }
};

/**
 * @memberof APIs.EnrollmentAPI
 * @function UEnrollmentMemo API
 * @description 수강 정보 메모 수정 API
 * @version 2.0.0
 *
 * @param {Object} req
 *
 * @param {"PUT"} req.method
 * @param {"/enrollments/:_id/memo"} req.url
 *
 * @param {Object} req.user
 *
 * @param {Object} req.body
 * @param {string} req.body.memo
 *
 * @param {Object} res
 *
 */
export const updateMemo = async (req, res) => {
  try {
    if (!("memo" in req.body)) {
      return re.status(400).send({ message: FIELD_REQUIRED("memo") });
    }
    const enrollment = await Enrollment(req.user.academyId).findById(
      req.params._id
    );
    if (!enrollment) {
      return res.status(404).send({ message: __NOT_FOUND("enrollment") });
    }
    if (!enrollment.student.equals(req.user._id)) {
      return res.status(403).send({ message: PERMISSION_DENIED });
    }

    enrollment.memo = req.body.memo;
    await enrollment.save();
    return res.status(200).send();
  } catch (err) {
    logger.error(err.message);
    return res.status(500).send({ message: "서버 오류가 발생했습니다." });
  }
};

/**
 * @memberof APIs.EnrollmentAPI
 * @function UHideEnrollmentFromCalendar API
 * @description 캘린더(수강 중인 수업)에서 숨김 설정 API
 * @version 2.0.0
 *
 * @param {Object} req
 *
 * @param {"PUT"} req.method
 * @param {"/enrollments/:_id/hide"} req.url
 *
 * @param {Object} req.user
 *
 * @param {Object} req.body
 *
 * @param {Object} res
 *
 */
export const hideFromCalendar = async (req, res) => {
  try {
    const enrollment = await Enrollment(req.user.academyId).findById(
      req.params._id
    );
    if (!enrollment) {
      return res.status(404).send({ message: __NOT_FOUND("enrollment") });
    }
    if (!enrollment.student.equals(req.user._id)) {
      return res.status(403).send({ message: PERMISSION_DENIED });
    }

    enrollment.isHiddenFromCalendar = true;
    await enrollment.save();
    return res.status(200).send();
  } catch (err) {
    logger.error(err.message);
    return res.status(500).send({ message: "서버 오류가 발생했습니다." });
  }
};

/**
 * @memberof APIs.EnrollmentAPI
 * @function UShowEnrollmentOnCalendar API
 * @description 캘린더(수강 중인 수업)에서 조회 설정 API
 * @version 2.0.0
 *
 * @param {Object} req
 *
 * @param {"PUT"} req.method
 * @param {"/enrollments/:_id/show"} req.url
 *
 * @param {Object} req.user
 *
 * @param {Object} req.body
 *
 * @param {Object} res
 *
 */
export const showOnCalendar = async (req, res) => {
  try {
    const enrollment = await Enrollment(req.user.academyId).findById(
      req.params._id
    );
    if (!enrollment) {
      return res.status(404).send({ message: __NOT_FOUND("enrollment") });
    }
    if (!enrollment.student.equals(req.user._id)) {
      return res.status(403).send({ message: PERMISSION_DENIED });
    }

    enrollment.isHiddenFromCalendar = false;
    await enrollment.save();
    return res.status(200).send();
  } catch (err) {
    logger.error(err.message);
    return res.status(500).send({ message: "서버 오류가 발생했습니다." });
  }
};

/**
 * @memberof APIs.EnrollmentAPI
 * @function DEnrollment API
 * @description 수강 취소 API
 * @version 2.0.0
 *
 * @param {Object} req
 *
 * @param {"DELETE"} req.method
 * @param {"/enrollments/:_id"} req.url
 *
 * @param {Object} req.user
 *
 * @param {Object} res
 *
 */
export const remove = async (req, res) => {
  try {
    const enrollment = await Enrollment(req.user.academyId).findById(
      req.params._id
    );

    if (!enrollment) {
      return res.status(404).send({ message: __NOT_FOUND("enrollment") });
    }

    const isMentorCancellation =
      !enrollment.student.equals(req.user._id) &&
      (_.find(enrollment.teachers, { _id: req.user._id }) || isSchoolManager(req.user, enrollment.school));

    if (
      !enrollment.student.equals(req.user._id) &&
      !_.find(enrollment.teachers, { _id: req.user._id }) && !isSchoolManager(req.user, enrollment.school)) {
      return res.status(403).send({ message: PERMISSION_DENIED });
    }

    const registration = await Registration(req.user.academyId).findOne({
      season: enrollment.season,
      user: req.user._id,
    });
    if (!registration) {
      return res.status(404).send({ message: __NOT_FOUND("registration") });
    }
    if (!registration.permissionEnrollmentV2) {
      return res.status(403).send({ message: PERMISSION_DENIED });
    }

    // 삭제 전 수업 정보 저장 (알림용)
    const classTitle = enrollment.classTitle;
    const studentInfo = {
      user: enrollment.student,
      userId: enrollment.studentId,
      userName: enrollment.studentName,
    };

    await enrollment.remove();
    await Syllabus(req.user.academyId).findByIdAndUpdate(enrollment.syllabus, {
      $inc: { count: -1 },
    });

    // 관련 캘린더 이벤트 삭제
    await CalendarEvent(req.user.academyId).deleteMany({
      user: enrollment.student,
      sourceType: "enrollment",
      sourceId: { $regex: `^enrollment_${enrollment._id}_` },
    });

    // 수업 보드(altBoard) 멤버 제거
    const syllabus = await Syllabus(req.user.academyId).findById(enrollment.syllabus);
    if (syllabus?.altBoard) {
      try {
        const board = await Board(req.user.academyId).findById(syllabus.altBoard);
        if (board && board.isActive) {
          const studentId = enrollment.student.toString();
          if (board.altBoardRole?.has(studentId)) {
            board.altBoardRole.delete(studentId);
            board.members.users = (board.members.users || []).filter(
              (u) => u.user?.toString() !== studentId
            );
            board.markModified("altBoardRole");
            board.markModified("members");
            await board.save();
            await syncBoardChatParticipants(req.user.academyId, board);
          }
        }
      } catch (boardErr) {
        logger.warn(`Failed to sync altBoard member on unenroll: ${boardErr.message}`);
      }
    }

    // 멘토가 취소한 경우 학생에게 알림 발송
    if (isMentorCancellation) {
      try {
        await sendAutoNotification({
          academyId: req.user.academyId,
          toUserList: [studentInfo],
          notificationType: "classCancellation",
          category: "수업 취소",
          title: `${classTitle} 수업 초대가 취소되었습니다`,
          description: `${req.user.userName}님이 ${classTitle} 수업 초대를 취소하였습니다.`,
          relatedEntity: {
            type: "syllabus",
            id: enrollment.syllabus,
          },
          fromUser: req.user,
        });
      } catch (notifErr) {
        logger.warn(`Failed to send class cancellation notification: ${notifErr.message}`);
      }
    }

    return res.status(200).send();
  } catch (err) {
    logger.error(err.message);
    return res.status(500).send({ message: "서버 오류가 발생했습니다." });
  }
};
