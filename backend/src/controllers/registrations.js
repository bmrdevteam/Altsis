/**
 * RegistrationAPI namespace
 * @namespace APIs.RegistrationAPI
 * @see TRegistration in {@link Models.Registration}
 */
import { logger } from "../log/logger.js";
import _ from "lodash";
import { User, Registration, Season } from "../models/index.js";
import {
  FIELD_INVALID,
  FIELD_REQUIRED,
  REGISTRATION_IN_USE,
  USER_INACTIVATED,
  __NOT_FOUND,
} from "../messages/index.js";
import { Types } from "mongoose";

import {
  RegistrationService,
  resolveParentEntries,
  syncParentAccountFlag,
} from "../services/registrations.js";
import {
  REGISTRATION_ROLES,
  isParentAccount,
  normalizeParentIds,
  parentRegistrationScope,
  registrationsVisibleToParent,
  withoutParentLinks,
} from "../services/parentAccess.js";
import { hasAnySchoolManagerRole } from "../utils/schoolManager.js";
import { SeasonService } from "../services/seasons.js";
import { UserService } from "../services/users.js";
import {
  annotateRegistrationsUserActive,
  listInactiveUserIds,
} from "../services/userActivation.js";

/**
 * @memberof APIs.RegistrationAPI
 * @function *common
 *
 * @param {Object} req
 * @param {Object} res
 *
 * @throws {}
 * | status | message          | description                       |
 * | :----- | :--------------- | :-------------------------------- |
 * | 404    | REGISTRATION_NOT_FOUND | if registration is not found  |
 */

/**
 * @memberof APIs.RegistrationAPI
 * @function CRegistration API
 * @description 학기 등록 정보 생성 API
 * @version 2.1.0 - set permission
 *
 * @param {Object} req
 *
 * @param {"POST"} req.method
 * @param {"/registrations"} req.url
 *
 * @param {Object} req.user - "admin"|"manager"
 *
 * @param {Object} req.body
 * @param {string} req.body.season - ObjectId of season
 * @param {string} req.body.user - ObjectId of user
 * @param {"teacher"|"student"} req.body.role
 * @param {string?} req.body.grade
 * @param {string?} req.body.group
 * @param {string?} req.body.teacher - ObjectId of teacher
 * @param {string?} req.body.subTeacher - ObjectId of subTeacher
 *
 * @param {Object} res
 * @param {Object} res.season - created season
 *
 * @throws {}
 * | status | message          | description                       |
 * | :----- | :--------------- | :-------------------------------- |
 * | 409    | REGISTRATION_IN_USE | if registration is already made  |
 *
 *
 */
export const create = async (req, res) => {
  try {
    for (let field of ["season", "user", "role"]) {
      if (!(field in req.body)) {
        return res.status(400).send({ message: FIELD_REQUIRED(field) });
      }
    }
    for (let field of ["season", "user", "teacher", "subTeacher"]) {
      if (field in req.body && !Types.ObjectId.isValid(req.body[field])) {
        return res.status(400).send({ message: FIELD_INVALID(field) });
      }
    }
    if (!REGISTRATION_ROLES.includes(req.body.role)) {
      return res.status(400).send({ message: FIELD_REQUIRED("role") });
    }
    const parentIds = "parents" in req.body ? normalizeParentIds(req.body.parents) : [];
    if (!parentIds) {
      return res.status(400).send({ message: FIELD_INVALID("parents") });
    }

    const {
      season: seasonId,
      user: uid,
      role,
      grade,
      group,
      teacher: teacherUID,
      subTeacher: subTeacherUID,
    } = req.body;

    const academyId = req.user.academyId;
    const registrationService = new RegistrationService(academyId);
    const seasonService = new SeasonService(academyId);
    const userService = new UserService(academyId);

    // 기존 등록 정보가 있는지 확인
    const { registration: exRegistration } =
      await registrationService.findBySeasonIdAndUID(seasonId, uid);
    if (exRegistration) {
      return res.status(409).send({
        message: REGISTRATION_IN_USE,
      });
    }

    const { season } = await seasonService.findById(seasonId);
    if (!season) {
      return res.status(404).send({ message: __NOT_FOUND("season") });
    }

    const { user } = await userService.findByUID(uid);
    if (!user) {
      return res.status(404).send({ message: __NOT_FOUND("user") });
    }

    // 비활성 계정(졸업·퇴직)은 새 학기에 등록하지 않는다. ALT 한도는 계정 수로 따지므로 여기서 보지 않는다.
    if (user.isActive === false) {
      return res.status(409).send({ message: USER_INACTIVATED });
    }

    const teacher = {};
    if (teacherUID) {
      const { registration: teacherReg } =
        await registrationService.findBySeasonIdAndUID(seasonId, teacherUID);
      if (!teacherReg) {
        return res.status(404).send({ message: __NOT_FOUND("teacher") });
      }
      teacher._id = teacherReg.user;
      teacher.userId = teacherReg.userId;
      teacher.userName = teacherReg.userName;
    }

    const subTeacher = {};
    if (subTeacherUID) {
      const { registration: teacherReg } =
        await registrationService.findBySeasonIdAndUID(seasonId, subTeacherUID);
      if (!teacherReg) {
        return res.status(404).send({ message: __NOT_FOUND("subTeacher") });
      }
      subTeacher._id = teacherReg.user;
      subTeacher.userId = teacherReg.userId;
      subTeacher.userName = teacherReg.userName;
    }

    const parents = await resolveParentEntries(academyId, parentIds);
    if (!parents) {
      return res.status(404).send({ message: __NOT_FOUND("parents") });
    }

    const { registration } = await registrationService.create({
      season,
      user,
      teacher,
      subTeacher,
      role,
      grade,
      group,
      parents,
    });
    await syncParentAccountFlag(academyId, user._id);

    return res.status(200).send({ registration });
  } catch (err) {
    logger.error(err.message);
    return res.status(500).send({ message: "서버 오류가 발생했습니다." });
  }
};

/**
 * 등록을 이 사람에게 보일 만큼만 남긴다.
 * 학부모 전용 계정: 자기 등록과 자녀의 등록만. 학교 관리자: 그대로. 그 밖: 학부모 연결을 뺀다.
 */
const shapeRegistrationsFor = (user, registrations) => {
  if (isParentAccount(user)) return registrationsVisibleToParent(registrations, user._id);
  if (hasAnySchoolManagerRole(user)) return registrations;
  return withoutParentLinks(registrations);
};

/**
 * @memberof APIs.RegistrationAPI
 * @function CCopyRegistrations API
 * @description 학기 등록 정보 복제 API
 * @version 2.0.0
 *
 * @param {Object} req
 *
 * @param {"POST"} req.method
 * @param {"/registrations/copy"} req.url
 *
 * @param {Object} req.user - "admin"|"manager"
 *
 * @param {Object} req.body
 * @param {string} req.body.fromSeason - ObjectId of season to cpoy registrations
 * @param {string} req.body.toSeason - ObjectId of season to paste registrations
 *
 * @param {Object} res
 * @param {Object} res.registrations - pasted registrations
 *
 */
export const copyFromSeason = async (req, res) => {
  try {
    for (let field of ["fromSeason", "toSeason"]) {
      if (!(field in req.body)) {
        return res.status(400).send({ message: FIELD_REQUIRED(field) });
      }
    }

    if (
      await Registration(req.user.academyId).findOne({
        season: req.body.toSeason,
      })
    ) {
      return res.status(409).send({ message: REGISTRATION_IN_USE });
    }

    const season = await Season(req.user.academyId).findById(req.body.toSeason);
    if (!season) {
      return res.status(404).send({ message: __NOT_FOUND("toSeason") });
    }

    const sourceRegistrations = await Registration(req.user.academyId).find({
      season: req.body.fromSeason,
    });
    // 비활성 계정(졸업·퇴직)은 다음 학기로 복사하지 않는다.
    const inactiveUserIds = await listInactiveUserIds(
      req.user.academyId,
      sourceRegistrations.map((reg) => reg.user)
    );
    const registrationsCopied = sourceRegistrations.filter(
      (reg) => !inactiveUserIds.has(String(reg.user))
    );

    const registerationPasted = await Registration(
      req.user.academyId
    ).insertMany(
      registrationsCopied.map((reg) => {
        return {
          school: reg.school,
          schoolId: reg.schoolId,
          schoolName: reg.schoolName,
          user: reg.user,
          userId: reg.userId,
          userName: reg.userName,
          role: reg.role,
          grade: reg.grade,
          group: reg.group,
          teacher: reg.teacher,
          teacherId: reg.teacherId,
          teacherName: reg.teacherName,
          subTeacher: reg.subTeacher,
          subTeacherId: reg.subTeacherId,
          subTeacherName: reg.subTeacherName,
          parents: reg.parents,
          ...season.getSubdocument(),
        };
      })
    );
    return res.status(200).send({ registerations: registerationPasted });
  } catch (err) {
    logger.error(err.message);
    return res.status(500).send({ message: "서버 오류가 발생했습니다." });
  }
};

/**
 * @memberof APIs.RegistrationAPI
 * @function RRegistrations API
 * @description 학기 등록 정보 목록 조회 API
 * @version 2.0.0
 *
 * @param {Object} req
 *
 * @param {"GET"} req.method
 * @param {"/registrations"} req.url
 *
 * @param {Object} req.query
 * @param {string?} req.query.user
 * @param {string?} req.query.school
 * @param {string?} req.query.season
 * @param {string?} req.query.role
 *
 * @param {Object} req.user
 *
 * @param {Object} res
 * @param {Object[]} res.registrations
 *
 */

/**
 * @memberof APIs.RegistrationAPI
 * @function RRegistration API
 * @description 학기 등록 정보 조회 API;
 * @version 2.0.0
 *
 * @param {Object} req
 *
 * @param {"GET"} req.method
 * @param {"/registrations/:_id"} req.url
 *
 * @param {Object} req.user
 *
 * @param {Object} res
 * @param {Object} res.registration
 *
 */
export const find = async (req, res) => {
  try {
    if (req.params._id) {
      const registration = await Registration(req.user.academyId).findById(
        req.params._id
      );
      if (!registration) {
        return res.status(404).send({ message: __NOT_FOUND("registration") });
      }
      /* 학부모는 자기 등록과 자녀의 등록만 읽는다. 없는 것과 같은 응답으로 남의 등록이 있는지 드러내지 않는다 */
      if (
        isParentAccount(req.user) &&
        registrationsVisibleToParent([registration], req.user._id).length === 0
      ) {
        return res.status(404).send({ message: __NOT_FOUND("registration") });
      }
      const [visible] = shapeRegistrationsFor(req.user, [registration]);
      return res.status(200).send({ registration: visible });
    }

    /* 학부모는 DB에서부터 자기 등록과 자녀 등록으로 좁힌다(명단 전체를 읽지 않는다) */
    const found = await Registration(req.user.academyId).find(
      isParentAccount(req.user)
        ? { $and: [req.query, parentRegistrationScope(req.user._id)] }
        : req.query
    );
    const registrations = await annotateRegistrationsUserActive(
      req.user.academyId,
      shapeRegistrationsFor(req.user, found)
    );
    return res.status(200).send({ registrations });
  } catch (err) {
    logger.error(err.message);
    return res.status(500).send({ message: "서버 오류가 발생했습니다." });
  }
};

/**
 * @memberof APIs.RegistrationAPI
 * @function URegistration API
 * @description 학기 등록 정보 수정 API;
 * @version 2.0.0
 *
 * @param {Object} req
 *
 * @param {"PUT"} req.method
 * @param {"/registrations/:_id"} req.url
 *
 * @param {Object} req.user - "admin"|"manager"
 *
 * @param {Object} req.body
 * @param {string} req.body.role
 * @param {string?} req.body.grade
 * @param {string?} req.body.group
 * @param {string?} req.body.teacher - ObjectId of teacher
 * @param {string?} req.body.subTeacher - ObjectId of subTeacher
 *
 * @param {Object} res
 * @param {Object} res.registration - updated registration
 *
 */
export const update = async (req, res) => {
  try {
    if (!("role" in req.body)) {
      return res.status(400).send({ message: FIELD_REQUIRED("role") });
    }
    if (!REGISTRATION_ROLES.includes(req.body.role)) {
      return res.status(400).send({ message: FIELD_INVALID("role") });
    }

    const admin = req.user;

    /* parents는 본문에 있을 때만 바꾼다(이 칸을 모르는 예전 화면이 연결을 지우지 않게) */
    let parents = undefined;
    if ("parents" in req.body) {
      const parentIds = normalizeParentIds(req.body.parents);
      if (!parentIds) {
        return res.status(400).send({ message: FIELD_INVALID("parents") });
      }
      parents = await resolveParentEntries(admin.academyId, parentIds);
      if (!parents) {
        return res.status(404).send({ message: __NOT_FOUND("parents") });
      }
    }

    let teacher = undefined;
    if ("teacher" in req.body) {
      teacher = await User(admin.academyId).findById(req.body.teacher);
      if (!teacher) {
        return res.status(404).send({ message: __NOT_FOUND("teacher") });
      }
    }

    let subTeacher = undefined;
    if ("subTeacher" in req.body) {
      subTeacher = await User(admin.academyId).findById(req.body.subTeacher);
      if (!subTeacher) {
        return res.status(404).send({ message: __NOT_FOUND("subTeacher") });
      }
    }

    const registration = await Registration(admin.academyId).findById(
      req.params._id
    );
    if (!registration) {
      return res.status(404).send({ message: __NOT_FOUND("registration") });
    }
    registration.role = req.body.role;
    registration.grade = req.body.grade;
    registration.group = req.body.group;
    registration.teacher = teacher?._id;
    registration.teacherId = teacher?.userId;
    registration.teacherName = teacher?.userName;
    registration.subTeacher = subTeacher?._id;
    registration.subTeacherId = subTeacher?.userId;
    registration.subTeacherName = subTeacher?.userName;
    if (registration.role !== "student") {
      registration.parents = [];
    } else if (parents) {
      registration.parents = parents;
    }

    await registration.save();
    await syncParentAccountFlag(admin.academyId, registration.user);

    return res.status(200).send({ registration });
  } catch (err) {
    logger.error(err.message);
    return res.status(500).send({ message: "서버 오류가 발생했습니다." });
  }
};

/**
 * @memberof APIs.RegistrationAPI
 * @function DRegistration API
 * @description 학기 등록 정보 삭제 API;
 * @version 2.1.0 - remove permission exception
 *
 * @param {Object} req
 *
 * @param {"DELETE"} req.method
 * @param {"/registrations/:_id"} req.url
 *
 * @param {Object} req.user - "admin"|"manager"
 *
 * @param {Object} res
 *
 */
export const remove = async (req, res) => {
  try {
    const registrationService = new RegistrationService(req.user.academyId);

    const { registration } = await registrationService.findById(req.params._id);
    if (!registration) {
      return res.status(404).send({ message: __NOT_FOUND("registration") });
    }
    await registrationService.remove(registration);
    await syncParentAccountFlag(req.user.academyId, registration.user);

    return res.status(200).send();
  } catch (err) {
    logger.error(err.message);
    return res.status(500).send({ message: "서버 오류가 발생했습니다." });
  }
};
