/**
 * SyllabusAPI namespace
 * @namespace APIs.SyllabusAPI
 * @see TSyllabus in {@link Models.Syllabus}
 */
import { logger } from "../log/logger.js";
import {
  CLASSROOM_IN_USE,
  CONNECTED_ALREADY,
  FIELD_REQUIRED,
  INVALID_FILE_TYPE,
  LIMIT_FILE_SIZE,
  PERMISSION_DENIED,
  SYLLABUS_CONFIRMED_ALREADY,
  SYLLABUS_COUNT_EXCEEDS_LIMIT,
  SYLLABUS_ENROLLED_ALREADY,
  __NOT_FOUND,
} from "../messages/index.js";
import { courseMulter } from "../_s3/courseMulter.js";
import { tryCommitUpload } from "../services/academyStorage.js";
import {
  Board,
  Enrollment,
  Registration,
  School,
  Season,
  Syllabus,
} from "../models/index.js";
import { sendAutoNotification } from "../services/notifications.js";
import { syncBoardChatParticipants } from "../services/boardChat.js";
import { canManageBoard } from "../services/boards.js";
import {
  importEvaluationFromBoardForm,
  importEvaluationFromCsv,
} from "../services/evaluationImport.js";
import { getCourseTodosForUser } from "../services/schoolCourseTodos.js";
import { buildSyllabusListQuery } from "../utils/syllabusListQuery.js";
import { buildSyllabusTeachers } from "../utils/syllabusTeachers.js";
import { isSchoolManager } from "../utils/schoolManager.js";
import { resolveFormEvaluation } from "../utils/evaluationForm.js";
import _ from "lodash";

const isFullyConfirmed = (syllabus) =>
  _.filter(syllabus.teachers, { confirmed: true }).length ===
  syllabus.teachers.length;

const canWriteEvaluation = (registration, user, schoolRef) =>
  !!registration?.permissionEvaluationV2 || isSchoolManager(user, schoolRef);

const formEvaluationForRegistration = async (academyId, registration) => {
  const own = registration?.formEvaluation;
  if (Array.isArray(own) && own.length > 0) return own;
  const season = await Season(academyId)
    .findById(registration.season)
    .select("formEvaluation")
    .lean();
  return resolveFormEvaluation(own, season?.formEvaluation);
};

const isClassroomAvailable = async (
  academyId,
  season,
  classroom,
  time,
  syllabus = undefined
) => {
  if (classroom === "") return true;
  const exSyllabus = await Syllabus(academyId).findOne({
    _id: { $ne: syllabus?._id },
    season,
    classroom,
    "time.label": { $in: time.map((timeBlock) => timeBlock.label) },
  });

  return exSyllabus ? false : true;
};

/**
 * @memberof APIs.SyllabusAPI
 * @function *common
 *
 * @param {Object} req
 * @param {Object} res
 *
 * @throws {}
 * | status | message          | description                       |
 * | :----- | :--------------- | :-------------------------------- |
 * | 404    | SYLLABUS_NOT_FOUND | if syllabus is not found  |
 * | 403    | PERMISSION_DENIED | user has no permission for create/update/delete syllabus  |
 */

/**
 * @memberof APIs.SyllabusAPI
 * @function CSyllabus API
 * @description 강의계획서 생성 API
 * @version 2.0.0
 *
 * @param {Object} req
 *
 * @param {"POST"} req.method
 * @param {"/syllabuses"} req.url
 *
 * @param {Object} req.user
 *
 * @param {Object} req.body
 * @param {string} req.body.season - ObjectId of season
 * @param {string[]} req.body.subject
 * @param {string} req.body.classTitle
 * @param {Object[]} req.body.teachers
 * @param {Object[]} req.body.time
 * @param {string} req.body.classroom
 * @param {number} req.body.point
 * @param {number} req.body.limit
 * @param {Object} req.body.info
 *
 * @param {Object} res
 * @param {Object} res.syllabus - created syllabus
 *
 * @throws {}
 * | status | message          | description                       |
 * | :----- | :--------------- | :-------------------------------- |
 * | 400    | TEACHERS_REQUIRED | if teachers is empty or not an array |
 * | 400    | TEACHERS_INVALID | if a teacher lacks _id, userId or userName |
 * | 409    | CLASSROOM_IN_USE | if classroom is in use  |
 *
 *
 */
export const create = async (req, res) => {
  try {
    /* validation */
    for (let field of [
      "season",
      "subject",
      "classTitle",
      "teachers",
      "time",
      "classroom",
      "point",
      "limit",
    ]) {
      if (!(field in req.body)) {
        return res.status(400).send({ message: FIELD_REQUIRED(field) });
      }
    }

    /* 새 강의계획서의 교사는 모두 승인 전으로 시작한다(요청의 confirmed는 받지 않는다). */
    const teachersResult = buildSyllabusTeachers([], req.body.teachers);
    if (!teachersResult.ok) {
      return res.status(400).send({ message: teachersResult.message });
    }

    const user = req.user;

    /* 권한 확인 */
    const registration = await Registration(user.academyId).findOne({
      user: user._id,
      season: req.body.season,
    });
    if (!registration) {
      return res.status(404).send({ message: __NOT_FOUND("registration") });
    }
    if (!registration?.permissionSyllabusV2) {
      return res.status(403).send({ message: PERMISSION_DENIED });
    }

    /* 강의실 중복 확인 */
    if (
      !(await isClassroomAvailable(
        req.user.academyId,
        req.body.season,
        req.body.classroom,
        req.body.time
      ))
    ) {
      return res.status(409).send({ message: CLASSROOM_IN_USE });
    }

    const syllabus = await Syllabus(req.user.academyId).create({
      ...registration.getSubdocument(),
      classTitle: req.body.classTitle,
      time: req.body.time,
      classroom: req.body.classroom,
      subject: req.body.subject,
      point: req.body.point,
      limit: req.body.limit,
      info: req.body.info,
      teachers: teachersResult.teachers,
      temp: req.body.temp,
      ...(req.body.coverImage && { coverImage: req.body.coverImage }),
      ...(req.body.coverColor && { coverColor: req.body.coverColor }),
    });

    return res.status(200).send({ syllabus });
  } catch (err) {
    logger.error(err.message);
    return res.status(500).send({ message: "서버 오류가 발생했습니다." });
  }
};

/**
 * @memberof APIs.SyllabusAPI
 * @function RSyllabusCourseTodos API
 * @description 학기 수업 할 일 뱃지용 집계 (승인 / 개설 미승인 / 평가)
 *
 * @param {Object} req
 * @param {"GET"} req.method
 * @param {"/syllabuses/course-todos"} req.url
 * @param {Object} req.query
 * @param {string} req.query.school
 * @param {string?} req.query.season
 */
export const findCourseTodos = async (req, res) => {
  try {
    if (!("school" in req.query)) {
      return res.status(400).send({ message: FIELD_REQUIRED("school") });
    }

    const school = await School(req.user.academyId).findById(req.query.school);
    if (!school) {
      return res.status(404).send({ message: __NOT_FOUND("school") });
    }

    const seasonId = req.query.season || null;
    const { items, count } = await getCourseTodosForUser(
      req.user.academyId,
      school,
      req.user,
      seasonId
    );

    return res.status(200).send({ items, count });
  } catch (err) {
    logger.error(err.message);
    return res.status(500).send({ message: "서버 오류가 발생했습니다." });
  }
};

/**
 * @memberof APIs.SyllabusAPI
 * @function RSyllabuses API
 * @description 강의계획서 목록 조회 API
 * @version 2.0.0
 *
 * @param {Object} req
 *
 * @param {"GET"} req.method
 * @param {"/syllabuses"} req.url
 *
 * @param {Object} req.query
 * @param {string?} req.query.season - ObjectId of season
 * @param {string?} req.query.school - ObjectId of school
 * @param {string?} req.query.classroom
 * @param {string?} req.query.confirmed
 * @param {string?} req.query.user
 * @param {string?} req.query.teacher
 * @param {string?} req.query.student
 *
 * @param {Object} req.user
 *
 * @param {Object} res
 * @param {Object} res.syllabuses
 * @param {Object} res.enrollments - if req.query.student is given
 *
 */

/**
 * @memberof APIs.SyllabusAPI
 * @function RSyllabus API
 * @description 강의계획서 조회 API
 * @version 2.0.0
 *
 * @param {Object} req
 *
 * @param {"GET"} req.method
 * @param {"/syllabuses/:_id"} req.url
 *
 * @param {Object} req.user
 *
 * @param {Object} res
 * @param {Object} res.syllabus
 *
 */
export const find = async (req, res) => {
  try {
    if (req.params._id) {
      const syllabus = await Syllabus(req.user.academyId).findById(
        req.params._id
      );
      if (!syllabus) {
        return res.status(404).send({ message: __NOT_FOUND("syllabus") });
      }
      return res.status(200).send({ syllabus });
    }

    const query = buildSyllabusListQuery(req.query);

    // find by student with enrollments
    if ("student" in req.query) {
      const enrollments = await Enrollment(req.user.academyId)
        .find({
          season: req.query.season,
          student: req.query.student,
        })
        .select(["-evaluation", "-info"]);

      const syllabuses = await Syllabus(req.user.academyId)
        .find({ _id: { $in: enrollments.map((e) => e.syllabus) } })
        .select("-info");
      return res.status(200).send({ syllabuses, enrollments });
    }

    const syllabuses = await Syllabus(req.user.academyId)
      .find(query)
      .select("-info");
    return res.status(200).send({ syllabuses });
  } catch (err) {
    if (err) {
      logger.error(err.message);
      return res.status(500).send({ message: "서버 오류가 발생했습니다." });
    }
  }
};

/**
 * @memberof APIs.SyllabusAPI
 * @function UConfirmSyllabus API
 * @description 강의계획서 승인 API
 * @version 2.0.0
 *
 * @param {Object} req
 *
 * @param {"POST"} req.method
 * @param {"/syllabuses/:_id/confirm"} req.url
 *
 * @param {Object} req.user
 *
 * @param {Object} req.body
 *
 * @param {Object} res
 * @param {Object} res.syllabus - updated syllabus
 *
 */
export const confirm = async (req, res) => {
  try {
    const syllabus = await Syllabus(req.user.academyId).findById(
      req.params._id
    );
    if (!syllabus) {
      return res.status(404).send({ message: __NOT_FOUND("syllabus") });
    }
    for (let i = 0; i < syllabus.teachers.length; i++) {
      if (syllabus.teachers[i]._id.equals(req.user._id)) {
        syllabus.teachers[i].confirmed = true;
        await syllabus.save();

        // 알림 수신자 목록 생성
        const notificationRecipients = [];

        // 다른 교사들 추가
        const otherTeachers = syllabus.teachers.filter(
          (t) => !t._id.equals(req.user._id)
        );
        notificationRecipients.push(
          ...otherTeachers.map((t) => ({
            user: t._id,
            userId: t.userId,
            userName: t.userName,
          }))
        );

        // 수업 작성자가 교사 목록에 없고 승인자가 아닌 경우 추가
        const isCreatorTeacher = syllabus.teachers.some((t) =>
          t._id.equals(syllabus.user)
        );
        const isCreatorConfirmer = syllabus.user.equals(req.user._id);
        if (!isCreatorTeacher && !isCreatorConfirmer) {
          // 수업 작성자 정보 조회
          const creatorRegistration = await Registration(
            req.user.academyId
          ).findOne({
            season: syllabus.season,
            user: syllabus.user,
          });
          if (creatorRegistration) {
            notificationRecipients.push({
              user: creatorRegistration.user,
              userId: creatorRegistration.userId,
              userName: creatorRegistration.userName,
            });
          }
        }

        // 알림 발송
        if (notificationRecipients.length > 0) {
          try {
            await sendAutoNotification({
              academyId: req.user.academyId,
              toUserList: notificationRecipients,
              notificationType: "classApproval",
              category: "수업 승인",
              title: `${syllabus.classTitle} 수업이 승인되었습니다`,
              description: `${req.user.userName}님이 ${syllabus.classTitle} 수업을 승인하였습니다.`,
              relatedEntity: {
                type: "syllabus",
                id: syllabus._id,
              },
              fromUser: req.user,
            });
          } catch (notifErr) {
            logger.warn(`Failed to send class approval notification: ${notifErr.message}`);
          }
        }

        return res.status(200).send({ syllabus });
      }
    }
    return res.status(403).send({ message: PERMISSION_DENIED });
  } catch (err) {
    if (err) {
      logger.error(err.message);
      return res.status(500).send({ message: "서버 오류가 발생했습니다." });
    }
  }
};

/**
 * @memberof APIs.SyllabusAPI
 * @function UCancelConfirmSyllabus API
 * @description 강의계획서 승인 취소 API
 * @version 2.0.0
 *
 * @param {Object} req
 *
 * @param {"DELETE"} req.method
 * @param {"/syllabuses/:_id/confirm"} req.url
 *
 * @param {Object} req.user
 *
 * @param {Object} req.body
 *
 * @param {Object} res
 * @param {Object} res.syllabus - updated syllabus
 *
 */
export const cancelConfirm = async (req, res) => {
  try {
    const syllabus = await Syllabus(req.user.academyId).findById(
      req.params._id
    );
    if (!syllabus) {
      return res.status(404).send({ message: __NOT_FOUND("syllabus") });
    }

    for (let i = 0; i < syllabus.teachers.length; i++) {
      if (syllabus.teachers[i]._id.equals(req.user._id)) {
        if (syllabus.count > 0) {
          return res.status(409).send({
            message: SYLLABUS_ENROLLED_ALREADY,
          });
        }
        syllabus.teachers[i].confirmed = false;
        await syllabus.save();

        // 알림 수신자 목록 생성
        const notificationRecipients = [];

        // 다른 교사들 추가
        const otherTeachers = syllabus.teachers.filter(
          (t) => !t._id.equals(req.user._id)
        );
        notificationRecipients.push(
          ...otherTeachers.map((t) => ({
            user: t._id,
            userId: t.userId,
            userName: t.userName,
          }))
        );

        // 수업 작성자가 교사 목록에 없고 취소자가 아닌 경우 추가
        const isCreatorTeacher = syllabus.teachers.some((t) =>
          t._id.equals(syllabus.user)
        );
        const isCreatorCanceller = syllabus.user.equals(req.user._id);
        if (!isCreatorTeacher && !isCreatorCanceller) {
          // 수업 작성자 정보 조회
          const creatorRegistration = await Registration(
            req.user.academyId
          ).findOne({
            season: syllabus.season,
            user: syllabus.user,
          });
          if (creatorRegistration) {
            notificationRecipients.push({
              user: creatorRegistration.user,
              userId: creatorRegistration.userId,
              userName: creatorRegistration.userName,
            });
          }
        }

        // 알림 발송
        if (notificationRecipients.length > 0) {
          try {
            await sendAutoNotification({
              academyId: req.user.academyId,
              toUserList: notificationRecipients,
              notificationType: "classApprovalCancel",
              category: "수업 승인 취소",
              title: `${syllabus.classTitle} 수업 승인이 취소되었습니다`,
              description: `${req.user.userName}님이 ${syllabus.classTitle} 수업 승인을 취소하였습니다.`,
              relatedEntity: {
                type: "syllabus",
                id: syllabus._id,
              },
              fromUser: req.user,
            });
          } catch (notifErr) {
            logger.warn(`Failed to send class approval cancel notification: ${notifErr.message}`);
          }
        }

        return res.status(200).send({ syllabus });
      }
    }
    return res.status(403).send({ message: PERMISSION_DENIED });
  } catch (err) {
    if (err) {
      logger.error(err.message);
      return res.status(500).send({ message: "서버 오류가 발생했습니다." });
    }
  }
};

/**
 * @memberof APIs.SyllabusAPI
 * @function USyllabus API
 * @description 강의계획서 수정 API; 멘토가 이미 수강생이 있는 강의계획서를 수정하는 경우 시간은 변경되지 않는다. 교과목 변경은 USyllabusSubject API 별도 요청 필요.
 * 교사 목록(teachers)은 누가 교사인지만 바꾼다. 남아 있는 교사의 승인(confirmed)과 캘린더 숨김 설정은 그대로 유지되고, 새로 추가된 교사만 승인 전으로 시작한다. 요청의 confirmed 값은 쓰지 않는다.
 * @version 2.0.0
 *
 * @param {Object} req
 *
 * @param {"PUT"} req.method
 * @param {"/syllabuses/:_id"} req.url
 *
 * @param {Object} req.user
 *
 * @param {Object} req.body
 * @param {string[]} req.body.subject
 * @param {string} req.body.classTitle
 * @param {Object[]} req.body.teachers
 * @param {Object[]} req.body.time
 * @param {string} req.body.classroom
 * @param {number} req.body.point
 * @param {number} req.body.limit
 * @param {Object} req.body.info
 *
 * @param {Object} res
 * @param {Object} res.syllabus - updated syllabus
 *
 * @throws {}
 * | status | message          | description                       |
 * | :----- | :--------------- | :-------------------------------- |
 * | 400    | TEACHERS_REQUIRED | if teachers is empty or not an array |
 * | 400    | TEACHERS_INVALID | if a teacher lacks _id, userId or userName |
 * | 403    | SYLLABUS_CONFIRMED_ALREADY | if syllabus is fully confirmed |
 * | 403    | SYLLABUS_ENROLLED_ALREADY | if syllabus has at least one enrollment |
 * | 409    | SYLLABUS_COUNT_EXCEEDS_LIMIT | if number of enrollments exeeds limit |
 * | 409    | CLASSROOM_IN_USE | if classroom is in use  |
 *
 */
export const updateV2 = async (req, res) => {
  try {
    const fields = [
      "classTitle",
      "time",
      "point",
      "classroom",
      "subject",
      "teachers",
      "info",
      "limit",
    ];
    for (let field of fields) {
      if (!(field in req.body)) {
        return res.status(400).send({ message: FIELD_REQUIRED(field) });
      }
    }

    const user = req.user;

    const syllabus = await Syllabus(user.academyId).findById(req.params._id);
    if (!syllabus) {
      return res.status(404).send({ message: __NOT_FOUND("syllabus") });
    }

    /* 권한 확인 */
    const registration = await Registration(user.academyId).findOne({
      user: user._id,
      season: syllabus.season,
    });
    if (!registration) {
      return res.status(404).send({ message: __NOT_FOUND("registration") });
    }
    if (!registration?.permissionSyllabusV2) {
      return res.status(403).send({ message: PERMISSION_DENIED });
    }

    /*
     * 교사 목록: 요청에서는 누가 교사인지만 받고, 승인(confirmed)·캘린더 숨김은
     * 저장된 같은 교사의 값을 이어받는다. 새로 추가된 교사만 승인 전으로 시작한다.
     */
    const teachersResult = buildSyllabusTeachers(
      syllabus.teachers,
      req.body.teachers
    );
    if (!teachersResult.ok) {
      return res.status(400).send({ message: teachersResult.message });
    }
    const nextValues = {
      ..._.pick(req.body, fields),
      teachers: teachersResult.teachers,
    };

    /* 별도 확인이 필요한 수정 사항 확인 */
    const isUpdated = {
      time: !(
        syllabus.time.length === req.body.time.length &&
        syllabus.time.every(
          (timeBlock, idx) => timeBlock.label === req.body.time[idx].label
        )
      ),
      // syllabus.classroom과 req.body.classroom가 동시에 ''또는 undefined일 경우는 false를 반환한다.
      classroom: syllabus.classroom !== req.body.classroom && !(!syllabus.classroom && !req.body.classroom),
      subject: !_.isEqual(syllabus.subject, req.body.subject),
      limit: syllabus.limit !== req.body.limit,
    };

    /* optional fields */
    if ("coverImage" in req.body)
      syllabus.coverImage = req.body.coverImage || undefined;
    if ("coverColor" in req.body)
      syllabus.coverColor = req.body.coverColor || undefined;

    /* 1. user가 syllabus 작성자이고 멘토가 아닌 경우 */
    if (
      user._id.equals(syllabus.user) &&
      !_.find(syllabus.teachers, { _id: user._id }) && req.user.auth !== "manager"
    ) {
      // 승인이 완료된 강의계획서는 수정할 수 없다.
      if (isFullyConfirmed(syllabus)) {
        return res.status(403).send({
          message: SYLLABUS_CONFIRMED_ALREADY,
        });
      }
      // 수강생이 있는 경우 수정할 수 없다.
      if (syllabus.count > 0) {
        return res.status(403).send({
          message: SYLLABUS_ENROLLED_ALREADY,
        });
      }

      /* 강의실 중복 확인 */
      if (
        (isUpdated["time"] || isUpdated["classroom"]) &&
        !(await isClassroomAvailable(
          user.academyId,
          syllabus.season,
          req.body.classroom,
          req.body.time,
          syllabus
        ))
      ) {
        return res.status(409).send({ message: CLASSROOM_IN_USE });
      }

      /* 수정 */
      for (let field of fields) {
        syllabus[field] = nextValues[field];
      }
      await syllabus.save();

      return res.status(200).send({ syllabus });
    }

    /* 2. user가 syllabus 멘토인 경우 */
    if (_.find(syllabus.teachers, { _id: user._id }) || isSchoolManager(req.user, syllabus.school)) {
      /* 2-1. 수강생이 없는 경우 */
      if (syllabus.count === 0) {
        /* 강의실 중복 확인 */
        if (
          (isUpdated["time"] || isUpdated["classroom"]) &&
          !(await isClassroomAvailable(
            user.academyId,
            syllabus.season,
            req.body.classroom,
            req.body.time,
            syllabus
          ))
        ) {
          return res.status(409).send({ message: CLASSROOM_IN_USE });
        }
        /* 수정 */
        for (let field of fields) {
          syllabus[field] = nextValues[field];
        }
        await syllabus.save();

        return res.status(200).send({ syllabus });
      }

      /* 2-2. 수강생이 있는 경우 */
      /* 시간 변경 확인 */
      if (isUpdated["time"]) {
        return res.status(409).send({ message: SYLLABUS_ENROLLED_ALREADY });
      }

      /* 수강정원 초과 확인 */
      if (
        isUpdated["limit"] &&
        req.body.limit !== 0 &&
        req.body.limit < syllabus.count
      ) {
        return res.status(409).send({ message: SYLLABUS_COUNT_EXCEEDS_LIMIT });
      }

      const enrollments = await Enrollment(user.academyId).find({
        syllabus: syllabus._id,
      });
      /* 강의실 중복 확인 */
      if (
        (isUpdated["time"] || isUpdated["classroom"]) &&
        !(await isClassroomAvailable(
          user.academyId,
          syllabus.season,
          req.body.classroom,
          req.body.time,
          syllabus
        ))
      ) {
        return res.status(409).send({ message: CLASSROOM_IN_USE });
      }
      /* 수정 (subject 제외) */
      for (let field of fields) {
        if (field === "subject") continue;
        syllabus[field] = nextValues[field];
      }

      await Promise.all(
        enrollments.map((e) => {
          for (let field of fields) {
            e[field] = syllabus[field];
          }
          return e.save();
        })
      );

      await syllabus.save();
      return res.status(200).send({ syllabus });
    }

    return res.status(403).send({
      message: PERMISSION_DENIED,
    });
  } catch (err) {
    logger.error(err.message);
    return res.status(err.status || 500).send({ message: "서버 오류가 발생했습니다." });
  }
};

/**
 * @memberof APIs.SyllabusAPI
 * @function USyllabusSubject API
 * @description 강의계획서 교과목 수정 API
 * @version 2.0.0
 *
 * @param {Object} req
 *
 * @param {"PUT"} req.method
 * @param {"/syllabuses/:_id"} req.url
 *
 * @param {Object} req.user
 *
 * @param {Object} req.body
 * @param {string[]} req.body.subject
 *
 * @param {Object} res
 * @param {Object} res.syllabus - updated syllabus
 * @param {Object} res.changes - changes in enrollments.evaluation
 *
 */
export const updateSubject = async (req, res) => {
  try {
    if (!("subject" in req.body)) {
      return res.status(400).send({ message: FIELD_REQUIRED("subject") });
    }

    const user = req.user;

    const syllabus = await Syllabus(user.academyId).findById(req.params._id);
    if (!syllabus) {
      return res.status(404).send({ message: __NOT_FOUND("syllabus") });
    }

    // subject가 변경되었는지 확인
    const isUpdated = !_.isEqual(syllabus.subject, req.body.subject);
    if (!isUpdated) return res.status(200).send({ syllabus });

    /* 권한 확인 */
    const registration = await Registration(user.academyId).findOne({
      user: user._id,
      season: syllabus.season,
    });
    if (!registration) {
      return res.status(404).send({ message: __NOT_FOUND("registration") });
    }
    if (!registration?.permissionSyllabusV2) {
      return res.status(403).send({ message: PERMISSION_DENIED });
    }

    // user가 syllabus 멘토인지 확인
    if (!_.find(syllabus.teachers, { _id: user._id }) && req.user.auth !== "manager") {
      return res.status(403).send({
        message: PERMISSION_DENIED,
      });
    }

    const enrollments = await Enrollment(user.academyId)
      .find({
        syllabus: syllabus._id,
      })
      .select("+evaluation");

    const newSubject = req.body.subject;
    syllabus["subject"] = newSubject;

    const updates = [];
    const changes = [];

    // evaluation 동기화
    for (let enrollment of enrollments) {
      enrollment.subject = newSubject;
      const change = {
        labels: [],
        before: [],
        after: [],
      };

      const exEnrollmentsByYear = await Enrollment(user.academyId)
        .find({
          _id: { $ne: enrollment._id },
          school: enrollment.school,
          year: enrollment.year,
          student: enrollment.student,
          subject: enrollment.subject,
        })
        .select("+evaluation");

      const exEnrollmentsByTerm = _.filter(
        exEnrollmentsByYear,
        (_enrollment) => _enrollment.term === enrollment.term
      );

      let isUpdatedByTerm = false;
      let isUpdatedByYear = false;

      for (let obj of registration.formEvaluation) {
        // term으로 묶이는 평가 항목
        if (obj.combineBy === "term" && exEnrollmentsByTerm.length > 0) {
          // 변경되는 교과목의 기존 평가 사항이 있는 경우
          if (
            exEnrollmentsByTerm[0].evaluation &&
            exEnrollmentsByTerm[0].evaluation[obj.label] &&
            exEnrollmentsByTerm[0].evaluation[obj.label] !== ""
          ) {
            change.labels.push(obj.label);
            change.before.push(enrollment.evaluation[obj.label] ?? "");
            change.after.push(exEnrollmentsByTerm[0].evaluation[obj.label]);

            Object.assign(enrollment.evaluation || {}, {
              [obj.label]: exEnrollmentsByTerm[0].evaluation[obj.label],
            });
          }
          // 변경 전 평가 사항이 있는 경우
          else if (
            enrollment.evaluation[obj.label] &&
            enrollment.evaluation[obj.label] !== ""
          ) {
            for (let e of exEnrollmentsByTerm) {
              Object.assign(e.evaluation || {}, {
                [obj.label]: enrollment.evaluation[obj.label],
              });
            }
            isUpdatedByTerm = true;
          }
        }

        // year로 묶이는 평가 항목
        else if (obj.combineBy === "year" && exEnrollmentsByYear.length > 0) {
          // 변경되는 교과목의 기존 평가 사항이 있는 경우
          if (
            exEnrollmentsByYear[0].evaluation &&
            exEnrollmentsByYear[0].evaluation[obj.label] &&
            exEnrollmentsByYear[0].evaluation[obj.label] !== ""
          ) {
            change.labels.push(obj.label);
            change.before.push(enrollment.evaluation[obj.label] ?? "");
            change.after.push(exEnrollmentsByYear[0].evaluation[obj.label]);

            Object.assign(enrollment.evaluation || {}, {
              [obj.label]: exEnrollmentsByYear[0].evaluation[obj.label],
            });
          }
          // 변경 전 평가 사항이 있는 경우
          else if (
            enrollment.evaluation[obj.label] &&
            enrollment.evaluation[obj.label] !== ""
          ) {
            for (let e of exEnrollmentsByTerm)
              Object.assign(e.evaluation || {}, {
                [obj.label]: enrollment.evaluation[obj.label],
              });
            for (let e of exEnrollmentsByYear) {
              Object.assign(e.evaluation || {}, {
                [obj.label]: enrollment.evaluation[obj.label],
              });
            }
            isUpdatedByYear = true;
          }
        }
      }

      if (change.labels.length > 0) {
        changes.push({
          student: enrollment.student,
          studentId: enrollment.studentId,
          studentName: enrollment.studentName,
          ...change,
        });
      }

      updates.push(enrollment);
      if (isUpdatedByTerm && !isUpdatedByYear) {
        updates.push(...exEnrollmentsByTerm);
      } else if (isUpdatedByYear) {
        updates.push(...exEnrollmentsByYear);
      }
    }

    // save documents
    await syllabus.save();
    await Promise.all(updates.map((e) => e.save()));

    return res.status(200).send({ syllabus, changes });
  } catch (err) {
    logger.error(err.message);
    return res.status(err.status || 500).send({ message: "서버 오류가 발생했습니다." });
  }
};

/**
 * @memberof APIs.SyllabusAPI
 * @function UHideSyllabusFromCalendar API
 * @description 캘린더(멘토링 수업)에서 숨김 설정 API
 * @version 2.0.0
 *
 * @param {Object} req
 *
 * @param {"PUT"} req.method
 * @param {"/syllabuses/:_id/hide"} req.url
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
    const syllabus = await Syllabus(req.user.academyId).findById(
      req.params._id
    );
    if (!syllabus) {
      return res.status(404).send({ message: __NOT_FOUND("syllabus") });
    }

    const idx = _.findIndex(syllabus.teachers, (teacher) =>
      teacher._id.equals(req.user._id)
    );
    if (idx === -1) {
      return res.status(403).send({ message: PERMISSION_DENIED });
    }

    syllabus.teachers[idx].isHiddenFromCalendar = true;
    await syllabus.save();
    return res.status(200).send();
  } catch (err) {
    logger.error(err.message);
    return res.status(500).send({ message: "서버 오류가 발생했습니다." });
  }
};

/**
 * @memberof APIs.SyllabusAPI
 * @function UShowSyllabusOnCalendar API
 * @description 캘린더(멘토링 수업)에서 조회 설정 API
 * @version 2.0.0
 *
 * @param {Object} req
 *
 * @param {"PUT"} req.method
 * @param {"/syllabuses/:_id/show"} req.url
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
    const syllabus = await Syllabus(req.user.academyId).findById(
      req.params._id
    );
    if (!syllabus) {
      return res.status(404).send({ message: __NOT_FOUND("syllabus") });
    }

    const idx = _.findIndex(syllabus.teachers, (teacher) =>
      teacher._id.equals(req.user._id)
    );
    if (idx === -1) {
      return res.status(403).send({ message: PERMISSION_DENIED });
    }

    syllabus.teachers[idx].isHiddenFromCalendar = false;
    await syllabus.save();
    return res.status(200).send();
  } catch (err) {
    logger.error(err.message);
    return res.status(500).send({ message: "서버 오류가 발생했습니다." });
  }
};

/**
 * @memberof APIs.SyllabusAPI
 * @function DSyllabus API
 * @description 강의계획서 삭제 API
 * @version 2.0.0
 *
 * @param {Object} req
 *
 * @param {"DELETE"} req.method
 * @param {"/syllabuses/:_id"} req.url
 *
 * @param {Object} req.user
 *
 * @param {Object} res
 *
 * @throws {}
 * | status | message          | description                       |
 * | :----- | :--------------- | :-------------------------------- |
 * | 403    | SYLLABUS_ENROLLED_ALREADY | if syllabus has at least one enrollment |
 *
 */
export const remove = async (req, res) => {
  try {
    const user = req.user;

    const syllabus = await Syllabus(req.user.academyId).findById(
      req.params._id
    );
    if (!syllabus) {
      return res.status(404).send({ message: __NOT_FOUND("syllabus") });
    }

    /* 권한 확인 */
    const registration = await Registration(user.academyId).findOne({
      user: user._id,
      season: syllabus.season,
    });
    if (!registration) {
      return res.status(404).send({ message: __NOT_FOUND("registration") });
    }
    if (!registration?.permissionSyllabusV2) {
      return res.status(403).send({ message: PERMISSION_DENIED });
    }

    /* 1. user가 syllabus 작성자이고 멘토가 아닌 경우 */
    if (
      user._id.equals(syllabus.user) &&
      !_.find(syllabus.teachers, { _id: user._id }) && req.user.auth !== "manager"
    ) {
      // 수강생이 있는 경우 삭제할 수 없다
      if (syllabus.count > 0) {
        return res.status(403).send({
          message: SYLLABUS_ENROLLED_ALREADY,
        });
      }

      await syllabus.delete();
      return res.status(200).send({});
    }

    /* 2. user가 syllabus 멘토인 경우 */
    if (_.find(syllabus.teachers, { _id: user._id }) || isSchoolManager(req.user, syllabus.school)) {
      await Enrollment(user.academyId).deleteMany({
        syllabus: syllabus._id,
      });

      await syllabus.delete();
      return res.status(200).send({});
    }

    return res.status(403).send({
      message: PERMISSION_DENIED,
    });
  } catch (err) {
    logger.error(err.message);
    return res.status(err.status || 500).send({ message: "서버 오류가 발생했습니다." });
  }
};

/**
 * @memberof APIs.SyllabusAPI
 * @function USyllabusCoverImage API
 * @description 강의계획서 커버 이미지 업로드 API
 * @version 1.0.0
 */
export const updateCoverImage = async (req, res) => {
  courseMulter.single("img")(req, {}, async (err) => {
    try {
      if (err) {
        switch (err.code) {
          case "LIMIT_FILE_SIZE":
            return res.status(409).send({ message: LIMIT_FILE_SIZE });
          case "INVALID_FILE_TYPE":
            return res.status(409).send({ message: INVALID_FILE_TYPE });
          default:
            return res.status(500).send({ message: err.code });
        }
      }

      if (
        !(await tryCommitUpload(res, req.user.academyId, req.file))
      ) {
        return;
      }

      const syllabus = await Syllabus(req.user.academyId).findById(
        req.params._id
      );
      if (!syllabus) {
        return res.status(404).send({ message: __NOT_FOUND("syllabus") });
      }

      const isCreator = req.user._id.equals(syllabus.user);
      const isMentor = _.find(syllabus.teachers, { _id: req.user._id });
      const isManager = isSchoolManager(req.user, syllabus.school);
      if (!isCreator && !isMentor && !isManager) {
        return res.status(403).send({ message: PERMISSION_DENIED });
      }

      syllabus.coverImage = req.file.location.replace(
        "/original/",
        "/thumb/"
      );
      await syllabus.save();
      return res.status(200).send({ coverImage: syllabus.coverImage });
    } catch (err) {
      logger.error(err.message);
      return res.status(500).send({ message: "서버 오류가 발생했습니다." });
    }
  });
};

/**
 * @memberof APIs.SyllabusAPI
 * @function DSyllabusCoverImage API
 * @description 강의계획서 커버 이미지 삭제 API
 * @version 1.0.0
 */
export const deleteCoverImage = async (req, res) => {
  try {
    const syllabus = await Syllabus(req.user.academyId).findById(
      req.params._id
    );
    if (!syllabus) {
      return res.status(404).send({ message: __NOT_FOUND("syllabus") });
    }

    const isCreator = req.user._id.equals(syllabus.user);
    const isMentor = _.find(syllabus.teachers, { _id: req.user._id });
    const isManager = isSchoolManager(req.user, syllabus.school);
    if (!isCreator && !isMentor && !isManager) {
      return res.status(403).send({ message: PERMISSION_DENIED });
    }

    syllabus.coverImage = undefined;
    await syllabus.save();
    return res.status(200).send({});
  } catch (err) {
    logger.error(err.message);
    return res.status(500).send({ message: "서버 오류가 발생했습니다." });
  }
};

/**
 * @memberof APIs.SyllabusAPI
 * @function CSyllabusAltBoard API
 * @description 수업 계획서에서 Alt Board 생성 API (교사가 명시적으로 요청)
 * @version 1.0.0
 */
export const createAltBoard = async (req, res) => {
  try {
    const syllabus = await Syllabus(req.user.academyId).findById(
      req.params._id
    );
    if (!syllabus) {
      return res.status(404).send({ message: __NOT_FOUND("syllabus") });
    }

    // 교사/관리자만 생성 가능
    const isCreator = req.user._id.equals(syllabus.user);
    const isMentor = _.find(syllabus.teachers, { _id: req.user._id });
    const isManager = isSchoolManager(req.user, syllabus.school);
    if (!isCreator && !isMentor && !isManager) {
      return res.status(403).send({ message: PERMISSION_DENIED });
    }

    // 이미 생성된 경우
    if (syllabus.altBoard) {
      const existingBoard = await Board(req.user.academyId).findById(
        syllabus.altBoard
      );
      if (existingBoard && existingBoard.isActive) {
        return res.status(200).send({ board: existingBoard });
      }
    }

    // slug 생성
    const baseSlug = `alt-${syllabus.classTitle
      .toLowerCase()
      .replace(/[^a-z0-9가-힣]/g, "-")
      .replace(/-+/g, "-")
      .replace(/^-|-$/g, "") || `class-${Date.now()}`}`;

    let slug = baseSlug;
    let slugSuffix = 1;
    while (
      await Board(req.user.academyId).findOne({
        school: syllabus.school,
        slug,
      })
    ) {
      slugSuffix++;
      slug = `${baseSlug}-${slugSuffix}`;
    }

    // Alt Board 생성
    const altBoardRole = new Map();
    const memberUsers = [];
    const writerUsers = [];

    // 교사 → admin (멤버 + 작성자)
    for (const teacher of syllabus.teachers) {
      altBoardRole.set(teacher._id.toString(), "admin");
      memberUsers.push({
        user: teacher._id,
        userId: teacher.userId,
        userName: teacher.userName,
      });
      writerUsers.push({
        user: teacher._id,
        userId: teacher.userId,
        userName: teacher.userName,
      });
    }
    if (!altBoardRole.has(syllabus.user.toString())) {
      altBoardRole.set(syllabus.user.toString(), "admin");
    }

    // 수강생 → respondent (멤버)
    const enrollments = await Enrollment(req.user.academyId).find({
      syllabus: syllabus._id,
    });
    for (const enrollment of enrollments) {
      if (!altBoardRole.has(enrollment.student.toString())) {
        altBoardRole.set(enrollment.student.toString(), "respondent");
        memberUsers.push({
          user: enrollment.student,
          userId: enrollment.studentId,
          userName: enrollment.studentName,
        });
      }
    }

    const board = await Board(req.user.academyId).create({
      school: syllabus.school,
      schoolId: syllabus.schoolId,
      schoolName: syllabus.schoolName,
      name: syllabus.classTitle,
      slug,
      description: `${syllabus.classTitle} Alt Board`,
      creator: req.user._id,
      creatorId: req.user.userId,
      creatorName: req.user.userName,
      boardMode: "alt",
      boardType: "official",
      syllabus: syllabus._id,
      // 목록에서 시즌별 필터용 (scope는 school 유지 — 「시즌」칩과 구분)
      season: syllabus.season,
      seasonYear: syllabus.year,
      seasonTerm: syllabus.term,
      altBoardRole,
      members: {
        groups: { manager: false, teacher: false, student: false },
        users: memberUsers,
      },
      writers: {
        groups: { manager: false, teacher: false, student: false },
        users: writerUsers,
      },
    });

    // Syllabus에 참조 저장
    syllabus.altBoard = board._id;
    await syllabus.save();

    return res.status(200).send({ board });
  } catch (err) {
    logger.error(err.message);
    return res.status(500).send({ message: "서버 오류가 발생했습니다." });
  }
};

/**
 * @memberof APIs.SyllabusAPI
 * @function RSyllabusAltBoard API
 * @description 수업 계획서의 Alt Board 조회 API
 * @version 1.0.0
 */
export const findAltBoard = async (req, res) => {
  try {
    const syllabus = await Syllabus(req.user.academyId).findById(
      req.params._id
    );
    if (!syllabus) {
      return res.status(404).send({ message: __NOT_FOUND("syllabus") });
    }

    if (!syllabus.altBoard) {
      return res.status(200).send({ board: null });
    }

    const board = await Board(req.user.academyId).findById(syllabus.altBoard);
    if (!board || !board.isActive) {
      return res.status(200).send({ board: null });
    }

    return res.status(200).send({ board });
  } catch (err) {
    logger.error(err.message);
    return res.status(500).send({ message: "서버 오류가 발생했습니다." });
  }
};

/**
 * @memberof APIs.SyllabusAPI
 * @function USyllabusAltBoardSync API
 * @description 수업 Alt Board의 멤버를 현재 수강생과 동기화하는 API
 * @version 1.0.0
 */
export const syncAltBoard = async (req, res) => {
  try {
    const syllabus = await Syllabus(req.user.academyId).findById(
      req.params._id
    );
    if (!syllabus) {
      return res.status(404).send({ message: __NOT_FOUND("syllabus") });
    }

    if (!syllabus.altBoard) {
      return res.status(404).send({ message: __NOT_FOUND("board") });
    }

    const board = await Board(req.user.academyId).findById(syllabus.altBoard);
    if (!board || !board.isActive) {
      return res.status(404).send({ message: __NOT_FOUND("board") });
    }

    // 권한 확인: 교사/관리자만 가능
    const isCreator = req.user._id.equals(syllabus.user);
    const isMentor = _.find(syllabus.teachers, { _id: req.user._id });
    const isManager = isSchoolManager(req.user, syllabus.school);
    if (!isCreator && !isMentor && !isManager) {
      return res.status(403).send({ message: PERMISSION_DENIED });
    }

    // 현재 수강생 조회
    const enrollments = await Enrollment(req.user.academyId).find({
      syllabus: syllabus._id,
    });
    const enrolledStudentIds = new Set(
      enrollments.map((e) => e.student.toString())
    );

    // 교사 ID 집합 (동기화에서 제외)
    const teacherIds = new Set(
      syllabus.teachers.map((t) => t._id.toString())
    );
    teacherIds.add(syllabus.user.toString());

    let added = 0;
    let removed = 0;

    // 1. 누락된 수강생 추가
    for (const enrollment of enrollments) {
      const studentId = enrollment.student.toString();
      if (!board.altBoardRole?.has(studentId)) {
        board.altBoardRole = board.altBoardRole || new Map();
        board.altBoardRole.set(studentId, "respondent");

        const alreadyInMembers = board.members?.users?.some(
          (u) => u.user?.toString() === studentId
        );
        if (!alreadyInMembers) {
          board.members.users.push({
            user: enrollment.student,
            userId: enrollment.studentId,
            userName: enrollment.studentName,
          });
        }
        added++;
      }
    }

    // 2. 수강 취소된 학생 제거 (교사는 유지)
    const currentRoleEntries = board.altBoardRole
      ? [...board.altBoardRole.entries()]
      : [];
    for (const [userId, role] of currentRoleEntries) {
      if (role === "respondent" && !enrolledStudentIds.has(userId) && !teacherIds.has(userId)) {
        board.altBoardRole.delete(userId);
        board.members.users = (board.members.users || []).filter(
          (u) => u.user?.toString() !== userId
        );
        removed++;
      }
    }

    if (added > 0 || removed > 0) {
      board.markModified("altBoardRole");
      board.markModified("members");
      await board.save();
      await syncBoardChatParticipants(req.user.academyId, board);
    }

    return res.status(200).send({ board, added, removed });
  } catch (err) {
    logger.error(err.message);
    return res.status(500).send({ message: "서버 오류가 발생했습니다." });
  }
};

/**
 * @memberof APIs.SyllabusAPI
 * @function LinkSyllabusAltBoard API
 * @description 기존(미연결) 보드를 수업 Alt Board로 연결하고 멤버를 맞춘다.
 */
export const linkAltBoard = async (req, res) => {
  try {
    if (!req.body?.board) {
      return res.status(400).send({ message: FIELD_REQUIRED("board") });
    }

    const syllabus = await Syllabus(req.user.academyId).findById(
      req.params._id
    );
    if (!syllabus) {
      return res.status(404).send({ message: __NOT_FOUND("syllabus") });
    }

    const userOid = req.user._id.toString();
    const isCreator = syllabus.user?.toString?.() === userOid;
    const isMentor = (syllabus.teachers || []).some(
      (t) => t._id?.toString?.() === userOid
    );
    // 개설자·지도교사만 연결 가능 (관리자라도 담당 수업만)
    if (!isCreator && !isMentor) {
      return res.status(403).send({ message: PERMISSION_DENIED });
    }

    if (syllabus.altBoard) {
      const existing = await Board(req.user.academyId).findById(
        syllabus.altBoard
      );
      if (existing && existing.isActive) {
        return res.status(409).send({ message: CONNECTED_ALREADY("board") });
      }
    }

    const board = await Board(req.user.academyId).findById(req.body.board);
    if (!board || !board.isActive) {
      return res.status(404).send({ message: __NOT_FOUND("board") });
    }
    if (!canManageBoard(board, req.user)) {
      return res.status(403).send({ message: PERMISSION_DENIED });
    }
    const boardSchool = board.school?.toString?.() || String(board.school);
    const syllabusSchool =
      syllabus.school?.toString?.() || String(syllabus.school);
    if (boardSchool !== syllabusSchool) {
      return res.status(400).send({
        message: "보드와 수업의 학교가 일치하지 않습니다.",
      });
    }
    if (
      board.syllabus &&
      board.syllabus.toString() !== syllabus._id.toString()
    ) {
      return res.status(409).send({ message: CONNECTED_ALREADY("syllabus") });
    }

    const altBoardRole = new Map();
    const memberUsers = [];
    const writerUsers = [];

    for (const teacher of syllabus.teachers || []) {
      const tid = teacher._id?.toString?.();
      if (!tid) continue;
      altBoardRole.set(tid, "admin");
      memberUsers.push({
        user: teacher._id,
        userId: teacher.userId,
        userName: teacher.userName,
      });
      writerUsers.push({
        user: teacher._id,
        userId: teacher.userId,
        userName: teacher.userName,
      });
    }
    if (!altBoardRole.has(syllabus.user.toString())) {
      altBoardRole.set(syllabus.user.toString(), "admin");
      const ownerAlready = memberUsers.some(
        (u) => u.user?.toString() === syllabus.user.toString()
      );
      if (!ownerAlready) {
        memberUsers.push({
          user: syllabus.user,
          userId: syllabus.userId,
          userName: syllabus.userName,
        });
        writerUsers.push({
          user: syllabus.user,
          userId: syllabus.userId,
          userName: syllabus.userName,
        });
      }
    }

    // 연결 실행자도 admin으로 유지 (복제자 ≠ 수업 담당일 때)
    if (!altBoardRole.has(userOid)) {
      altBoardRole.set(userOid, "admin");
      const alreadyMember = memberUsers.some(
        (u) => u.user?.toString() === userOid
      );
      if (!alreadyMember) {
        memberUsers.push({
          user: req.user._id,
          userId: req.user.userId,
          userName: req.user.userName,
        });
        writerUsers.push({
          user: req.user._id,
          userId: req.user.userId,
          userName: req.user.userName,
        });
      }
    }

    const enrollments = await Enrollment(req.user.academyId).find({
      syllabus: syllabus._id,
    });
    for (const enrollment of enrollments) {
      const sid = enrollment.student?.toString?.();
      if (!sid || altBoardRole.has(sid)) continue;
      altBoardRole.set(sid, "respondent");
      memberUsers.push({
        user: enrollment.student,
        userId: enrollment.studentId,
        userName: enrollment.studentName,
      });
    }

    board.syllabus = syllabus._id;
    board.season = syllabus.season;
    board.seasonYear = syllabus.year;
    board.seasonTerm = syllabus.term;
    board.altBoardRole = altBoardRole;
    board.members = {
      groups: { manager: false, teacher: false, student: false },
      users: memberUsers,
    };
    board.writers = {
      groups: { manager: false, teacher: false, student: false },
      users: writerUsers,
    };
    board.markModified("altBoardRole");
    board.markModified("members");
    board.markModified("writers");
    await board.save();

    syllabus.altBoard = board._id;
    await syllabus.save();

    try {
      await syncBoardChatParticipants(req.user.academyId, board);
    } catch (syncErr) {
      logger.error(`linkAltBoard chat sync: ${syncErr.message}`);
    }

    return res.status(200).send({ board, syllabus });
  } catch (err) {
    logger.error(err.message);
    return res.status(500).send({ message: "서버 오류가 발생했습니다." });
  }
};

/**
 * @memberof APIs.SyllabusAPI
 * @function ImportEvaluationFromBoard API
 * @description 수업 보드 활동 양식 응답을 평가 빈 칸에만 반영한다.
 */
export const importEvaluationFromBoard = async (req, res) => {
  try {
    if (!req.body?.form) {
      return res.status(400).send({ message: FIELD_REQUIRED("form") });
    }
    if (!Array.isArray(req.body?.mappings) || req.body.mappings.length === 0) {
      return res.status(400).send({ message: FIELD_REQUIRED("mappings") });
    }

    const syllabus = await Syllabus(req.user.academyId).findById(
      req.params._id
    );
    if (!syllabus) {
      return res.status(404).send({ message: __NOT_FOUND("syllabus") });
    }
    if (!syllabus.altBoard) {
      return res.status(400).send({
        message: "수업에 연결된 보드가 없습니다.",
      });
    }

    const userOid = req.user._id.toString();
    const isCreator = syllabus.user?.toString?.() === userOid;
    const isMentor = (syllabus.teachers || []).some(
      (t) => t._id?.toString?.() === userOid
    );
    const isManager = isSchoolManager(req.user, syllabus.school);
    if (!isCreator && !isMentor && !isManager) {
      return res.status(403).send({ message: PERMISSION_DENIED });
    }

    const registration = await Registration(req.user.academyId).findOne({
      season: syllabus.season,
      user: req.user._id,
    });
    if (!registration) {
      return res.status(404).send({ message: __NOT_FOUND("registration") });
    }
    if (!canWriteEvaluation(registration, req.user, syllabus.school)) {
      return res.status(403).send({ message: PERMISSION_DENIED });
    }

    const result = await importEvaluationFromBoardForm(req.user.academyId, {
      syllabus,
      formId: req.body.form,
      mappings: req.body.mappings,
      formEvaluation: await formEvaluationForRegistration(
        req.user.academyId,
        registration
      ),
    });

    return res.status(200).send(result);
  } catch (err) {
    if (err.status === 404) {
      return res.status(404).send({ message: __NOT_FOUND("form") });
    }
    if (err.status === 400) {
      return res.status(400).send({
        message:
          err.message === "FORM_BOARD_MISMATCH"
            ? "선택한 양식이 이 수업 보드에 속하지 않습니다."
            : err.message === "BOARD_REQUIRED"
              ? "수업에 연결된 보드가 없습니다."
              : err.message,
      });
    }
    logger.error(err.message);
    return res.status(500).send({ message: "서버 오류가 발생했습니다." });
  }
};

/**
 * @memberof APIs.SyllabusAPI
 * @function ImportEvaluationFromCsv API
 * @description CSV 행의 평가값을 빈 칸에만 반영한다.
 */
export const importEvaluationFromCsvHandler = async (req, res) => {
  try {
    if (!Array.isArray(req.body?.rows) || req.body.rows.length === 0) {
      return res.status(400).send({ message: FIELD_REQUIRED("rows") });
    }

    const syllabus = await Syllabus(req.user.academyId).findById(
      req.params._id
    );
    if (!syllabus) {
      return res.status(404).send({ message: __NOT_FOUND("syllabus") });
    }

    const userOid = req.user._id.toString();
    const isCreator = syllabus.user?.toString?.() === userOid;
    const isMentor = (syllabus.teachers || []).some(
      (t) => t._id?.toString?.() === userOid
    );
    const isManager = isSchoolManager(req.user, syllabus.school);
    if (!isCreator && !isMentor && !isManager) {
      return res.status(403).send({ message: PERMISSION_DENIED });
    }

    const registration = await Registration(req.user.academyId).findOne({
      season: syllabus.season,
      user: req.user._id,
    });
    if (!registration) {
      return res.status(404).send({ message: __NOT_FOUND("registration") });
    }
    if (!canWriteEvaluation(registration, req.user, syllabus.school)) {
      return res.status(403).send({ message: PERMISSION_DENIED });
    }

    const result = await importEvaluationFromCsv(req.user.academyId, {
      syllabus,
      rows: req.body.rows,
      formEvaluation: await formEvaluationForRegistration(
        req.user.academyId,
        registration
      ),
    });

    return res.status(200).send(result);
  } catch (err) {
    logger.error(err.message);
    return res.status(500).send({ message: "서버 오류가 발생했습니다." });
  }
};
