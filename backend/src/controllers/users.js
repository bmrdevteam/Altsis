/**
 * UserAPI namespace
 * @namespace APIs.UserAPI
 * @see TUser in {@link Models.User}
 */
/**
 * @typedef {import('../models/User.js').TUser} TUser
 * @typedef {import('../models/User.js').TUserSchool} TUserSchool
 */
import { parentAccountOnCreate } from "../services/parentAccess.js";
import { logger } from "../log/logger.js";
import passport from "passport";
import _ from "lodash";
import { Academy, AlterAccessToken, AlterConnection, AlterCustomSkill, AlterMemory, User, Registration, School } from "../models/index.js";
import { validate } from "../utils/validate.js";
import { isCredentialString } from "../utils/password.js";
import { changePassword } from "../services/passwordChange.js";
import {
  RESET_LINK_INVALID,
  confirmPasswordReset as confirmReset,
  requestPasswordReset as requestReset,
} from "../services/passwordReset.js";
import { passwordResetStore } from "../services/passwordResetStore.js";
import { resolveAcademySmtp, sendAccountEmail } from "../services/notificationEmail.js";
import { getPlatformSettings } from "../services/platformSettings.js";
import { keepSessionCurrent } from "../utils/authVersion.js";
import { hasAcademyConnection } from "../_database/mongodb/index.js";
import { resolveTargetAcademy } from "../utils/academyScope.js";
import { userForViewer, userListScope, usersForViewer } from "../utils/userVisibility.js";
import { closeSessionSockets } from "../utils/sessionSockets.js";
import {
  CONNECTED_ALREADY,
  DISCONNECTED_ALREADY,
  FIELD_INVALID,
  FIELD_IN_USE,
  FIELD_REQUIRED,
  INVALID_FILE_TYPE,
  LIMIT_FILE_SIZE,
  PERMISSION_DENIED,
  __NOT_FOUND,
} from "../messages/index.js";
import { profileMulter } from "../_s3/profileMulter.js";
import { tryCommitUpload } from "../services/academyStorage.js";
import { resolveSchoolAuth } from "../utils/schoolManager.js";
import { assertAltSeats, sendPlanError } from "../services/entitlement.js";
import {
  normalizeUserIds,
  setUsersActive,
} from "../services/userActivation.js";

/**
 * @memberof APIs.UserAPI
 * @function *common
 *
 * @param {Object} req
 * @param {Object} res
 *
 * @throws {}
 * | status | message          | description                       |
 * | :----- | :--------------- | :-------------------------------- |
 * | 404    | USER_NOT_FOUND | if user is not found  |
 */

/**
 * @memberof APIs.UserAPI
 * @function LocalLogin API
 * @description 로컬 로그인 API
 * @version 2.0.0
 *
 * @param {Object} req
 *
 * @param {"POST"} req.method
 * @param {"/users/login/local"} req.url
 *
 * @param {Object} req.body
 * @param {string} req.body.academyId
 * @param {string} req.body.userId
 * @param {string} req.body.password
 *
 * @param {Object} res
 *
 * @throws {}
 * | status | message          | description                       |
 * | :----- | :--------------- | :-------------------------------- |
 * | 401    | ACADEMY_NOT_FOUND | if academy is not found  |
 * | 401    | ACADEMY_INACTIVATED | if academy is inactivated  |
 * | 401    | USER_NOT_FOUND | if user is not found  |
 * | 401    | PASSWORD_INCORRECT | if password is incorrect  |
 *
 */
export const loginLocal = async (req, res) => {
  const body = req.body || {};
  for (let field of ["academyId", "userId", "password"]) {
    if (!(field in body)) {
      return res.status(400).send({ message: FIELD_REQUIRED(field) });
    }
    // null·숫자·객체는 쿼리 연산자나 bcrypt 오류로 이어지므로 문자열만 받는다.
    if (!isCredentialString(body[field])) {
      return res.status(400).send({ message: FIELD_INVALID(field) });
    }
  }
  passport.authenticate("local2", (authError, user, academyId) => {
    try {
      if (authError) {
        return res.status(401).send({ message: authError.message });
      }
      return req.login({ user, academyId }, (loginError) => {
        if (loginError) throw loginError;
        return res.status(200).send();
      });
    } catch (err) {
      return res.status(500).send({ message: "서버 오류가 발생했습니다." });
    }
  })(req, res);
};

/**
 * @memberof APIs.UserAPI
 * @function LocalGoogle API
 * @description 구글 로그인 API
 * @version 2.0.0
 *
 * @param {Object} req
 *
 * @param {"POST"} req.method
 * @param {"/users/login/google"} req.url
 *
 * @param {Object} req.body
 * @param {string} req.body.academyId
 * @param {string} req.body.credential
 *
 * @param {Object} res
 *
 * @throws {}
 * | status | message          | description                       |
 * | :----- | :--------------- | :-------------------------------- |
 * | 401    | ACADEMY_NOT_FOUND | if academy is not found  |
 * | 401    | ACADEMY_INACTIVATED | if academy is inactivated  |
 * | 401    | USER_NOT_FOUND | if user is not found  |
 * | 401    | PASSWORD_INCORRECT | if password is incorrect  |
 *
 */
export const loginGoogle = async (req, res) => {
  for (let field of ["academyId", "credential"]) {
    if (!(field in req.body)) {
      return res.status(400).send({ message: FIELD_REQUIRED(field) });
    }
  }
  passport.authenticate("google2", (authError, user, academyId) => {
    try {
      if (authError) {
        return res.status(401).send({ message: authError.message });
      }
      return req.login({ user, academyId }, (loginError) => {
        if (loginError) throw loginError;
        return res.status(200).send();
      });
    } catch (err) {
      return res.status(500).send({ message: "서버 오류가 발생했습니다." });
    }
  })(req, res);
};

/**
 * @memberof APIs.UserAPI
 * @function Logout API
 * @description 로그아웃 API
 * @version 2.0.0
 *
 * @param {Object} req
 *
 * @param {Object} req.user
 *
 * @param {"GET"} req.method
 * @param {"/users/logout"} req.url
 *
 * @param {Object} res
 *
 */
export const logout = async (req, res) => {
  // 세션이 끝나면 그 세션으로 연 채팅·알림 소켓도 끊는다.
  const sessionId = req.sessionID;
  req.logout((err) => {
    if (err) return res.status(500).send({ message: "서버 오류가 발생했습니다." });

    req.session.destroy();
    try {
      closeSessionSockets(sessionId);
    } catch (socketErr) {
      logger.warn(`logout socket close: ${socketErr.message}`);
    }
    res.clearCookie("connect.sid");
    return res.status(200).send();
  });
};

/**
 * @memberof APIs.UserAPI
 * @function CUser API
 * @description 사용자 생성 API
 * @version 2.0.0
 *
 * @param {Object} req
 *
 * @param {"POST"} req.method
 * @param {"/users"} req.url
 *
 * @param {Object} req.user - "admin"
 *
 * @param {Object} req.body
 * @param {Object[]} req.body.schools - ex) [{school:"1234sdf"}]
 * @param {"member"|"manager"} req.body.auth
 * @param {string} req.body.userId
 * @param {string} req.body.userName
 * @param {string} req.body.password
 * @param {string?} req.body.tel
 * @param {string?} req.body.email
 * @param {Object?} req.body.snsId
 * @param {string?} req.body.snsId.google
 *
 * @param {Object} res
 * @param {TUser} res.user - created user
 *
 * @throws {}
 * | status | message          | description                       |
 * | :----- | :--------------- | :-------------------------------- |
 * | 409    | USERID_IN_USE | if userId is in use  |
 * | 409    | SNSID.GOOGLE_IN_USE | if snsId.google is in use  |
 *
 * @see {@link Models.User} for validation
 */
export const create = async (req, res) => {
  try {
    /* validate */
    if (!("schools" in req.body)) {
      return res.status(400).send({ message: FIELD_REQUIRED("schools") });
    }
    if (_.find(req.body.schools, (_school) => !("school" in _school))) {
      return res.status(400).send({ message: FIELD_INVALID("schools") });
    }
    if (!("auth" in req.body)) {
      return res.status(400).send({ message: FIELD_REQUIRED("auth") });
    }
    if (req.body.auth !== "member" && req.body.auth !== "manager" && req.body.auth !== "admin") {
      return res.status(400).send({ message: FIELD_INVALID("auth") });
    }
    /* 학부모 전용 계정은 만들 때부터 표시한다(services/parentAccess.js) */
    const parentAccount = parentAccountOnCreate({
      isParent: req.body.isParent,
      auth: req.body.auth,
    });
    if (!parentAccount.ok) {
      return res.status(400).send({ message: FIELD_INVALID("isParent") });
    }
    for (let field of ["userId", "userName", "password"]) {
      if (!(field in req.body)) {
        return res.status(400).send({ message: FIELD_REQUIRED(field) });
      }
      if (!validate(field, req.body[field])) {
        return res.status(400).send({ message: FIELD_INVALID(field) });
      }
    }
    for (let field of ["tel", "email"]) {
      if (field in req.body && !validate(field, req.body[field])) {
        return res.status(400).send({ message: FIELD_INVALID(field) });
      }
    }
    if (
      "snsId" in req.body &&
      "google" in req.body.snsId &&
      !validate("email", req.body.snsId.google)
    ) {
      return res.status(400).send({ message: FIELD_INVALID("snsId") });
    }

    /* 다른 아카데미에 만들기는 소유자만 (utils/academyScope.js) */
    const target = resolveTargetAcademy(req.user, req.body.academyId, {
      hasAcademyDb: hasAcademyConnection,
    });
    if (target.status) {
      return res.status(target.status).send({ message: target.message });
    }
    const academyId = target.academyId;
    // Owner doesn't have academyName, use academyId
    const academyName =
      academyId === req.user.academyId ? req.user.academyName : academyId;

    /* check duplication */
    if (
      await User(academyId).findOne({
        userId: req.body.userId,
      })
    ) {
      return res.status(409).send({
        message: FIELD_IN_USE("userId"),
      });
    }

    if (
      "snsId" in req.body &&
      "google" in req.body.snsId &&
      (await User(academyId).findOne({
        "snsId.google": req.body.snsId.google,
      }))
    ) {
      return res.status(409).send({ message: FIELD_IN_USE("snsId.google") });
    }

    /* ALT: 새 계정은 활성 사용자 1명을 늘린다 */
    const academy = await Academy.findOne({ academyId });
    await assertAltSeats(academyId, academy, { addCount: 1 });

    /* find schools */
    const schools = [];
    for (let _school of req.body.schools) {
      const schoolData = await School(academyId).findById(_school.school);
      if (!schoolData) {
        return res.status(404).send({ message: __NOT_FOUND("school") });
      }
      schools.push({
        school: schoolData._id,
        schoolId: schoolData.schoolId,
        schoolName: schoolData.schoolName,
        schoolAuth: resolveSchoolAuth(_school.schoolAuth, req.body.auth),
      });
    }

    /* create user */
    const user = await User(academyId).create({
      schools,
      auth: req.body.auth,
      userId: req.body.userId,
      userName: req.body.userName,
      password: req.body.password,
      tel: req.body.tel,
      email: req.body.email,
      snsId: req.body.snsId ?? {},
      academyId: academyId,
      academyName: academyName,
      isParent: parentAccount.isParent,
    });

    return res.status(200).send({ user });
  } catch (err) {
    if (sendPlanError(res, err)) return;
    logger.error(err.message);
    return res.status(500).send({ message: "서버 오류가 발생했습니다." });
  }
};

/**
 * @memberof APIs.UserAPI
 * @function UUsersActive API
 * @description 사용자 계정 활성화·비활성화 (한 명 또는 여러 명).
 * 비활성 계정은 로그인할 수 없고, 새 학기에 등록되지 않으며, ALT 활성 사용자 수에서 빠진다.
 * 소유자 계정과 본인 계정은 바꾸지 않고 skipped로 돌려준다.
 * @version 1.0.0
 *
 * @param {"PUT"} req.method
 * @param {"/users/active"} req.url
 * @param {Object} req.user - "owner"|"admin"
 *
 * @param {Object} req.body
 * @param {string[]} req.body.userIds - User ObjectId 목록 (최대 1000)
 * @param {boolean} req.body.isActive
 * @param {string?} req.body.academyId - owner만
 *
 * @param {Object} res
 * @param {string[]} res.updated - 상태가 바뀐 사용자
 * @param {Array<{_id: string, reason: "OWNER"|"SELF"|"NOT_FOUND"}>} res.skipped
 *
 * @throws {}
 * | status | message          | description                       |
 * | :----- | :--------------- | :-------------------------------- |
 * | 400    | USERIDS_INVALID | userIds가 비었거나 형식이 틀림  |
 * | 400    | ISACTIVE_REQUIRED | isActive가 boolean이 아님  |
 * | 403    | ACTIVE_USER_LIMIT | 재활성화하면 ALT 활성 사용자 한도를 넘음  |
 */
export const updateActive = async (req, res) => {
  try {
    if (typeof req.body.isActive !== "boolean") {
      return res.status(400).send({ message: FIELD_REQUIRED("isActive") });
    }
    const userIds = normalizeUserIds(req.body.userIds);
    if (!userIds) {
      return res.status(400).send({ message: FIELD_INVALID("userIds") });
    }

    const target = resolveTargetAcademy(req.user, req.body.academyId, {
      hasAcademyDb: hasAcademyConnection,
    });
    if (target.status) {
      return res.status(target.status).send({ message: target.message });
    }
    const academyId = target.academyId;

    const result = await setUsersActive(academyId, userIds, req.body.isActive, {
      actorId: req.user._id,
    });
    return res.status(200).send(result);
  } catch (err) {
    if (sendPlanError(res, err)) return;
    logger.error(err.message);
    return res.status(500).send({ message: "서버 오류가 발생했습니다." });
  }
};

/**
 * @memberof APIs.UserAPI
 * @function RUsersAPI API
 * @description 사용자 목록 조회 API
 * @version 2.0.0
 *
 * @param {Object} req
 *
 * @param {"GET"} req.method
 * @param {"/users"} req.url
 *
 * @param {Object} req.query
 * @param {string?} req.query.sid - school ObjectId
 * @param {string?} req.query.academyId - if user is owner
 *
 * @param {Object} req.user - 전체 목록은 owner|admin, 학교 목록(sid)은 그 학교 소속. 받는 항목은 utils/userVisibility.js
 *
 * @param {Object} res
 * @param {TUser[]} res.users
 *
 * @throws {}
 */
export const findUsers = async (req, res) => {
  try {
    /* 다른 아카데미 사용자 목록은 소유자만 (utils/academyScope.js) */
    const target = resolveTargetAcademy(req.user, req.query.academyId, {
      hasAcademyDb: hasAcademyConnection,
    });
    if (target.status) {
      return res.status(target.status).send({ message: target.message });
    }
    const academyId = target.academyId;

    /* 누구의 목록을 열 수 있는지, 사람마다 어떤 항목을 보내는지는 utils/userVisibility.js 한 곳에서 정한다. */
    const scope = userListScope(req.user, req.query.sid);
    if (scope.status) {
      return res.status(scope.status).send({ message: PERMISSION_DENIED });
    }
    const users = await User(academyId).find(scope.query).lean();
    return res.status(200).send({ users: usersForViewer(req.user, users, { schoolRef: req.query.sid }) });
  } catch (err) {
    logger.error(err.message);
    return res.status(500).send({ message: "서버 오류가 발생했습니다." });
  }
};

/**
 * @memberof APIs.UserAPI
 * @function RMySelf API
 * @description 본인 조회 API; registrations와 함께 반환함
 * @version 2.0.0
 *
 * @param {Object} req
 *
 * @param {"GET"} req.method
 * @param {"/users/current"} req.url
 *
 * @param {Object} req.user
 *
 * @param {Object} res
 * @param {TUser} res.user
 * @param {Object[]} res.registrations
 *
 */
export const current = async (req, res) => {
  try {
    const user = req.user;

    // registrations
    const registrations = await Registration(user.academyId)
      .find({ user: user._id, isActivated: true })
      .lean();

    return res.status(200).send({
      user: userForViewer(user, user),
      registrations,
    });
  } catch (err) {
    logger.error(err.message);
    return res.status(500).send({ message: "서버 오류가 발생했습니다." });
  }
};

/**
 * @memberof APIs.UserAPI
 * @function RUserAPI API
 * @description 사용자 조회 API
 * @version 2.0.0
 *
 * @param {Object} req
 *
 * @param {"GET"} req.method
 * @param {"/users/:_id"} req.url
 *
 * @param {Object} req.query
 * @param {string?} req.query.academyId - if user is owner
 *
 * @param {Object} req.user - 범위와 받는 항목은 utils/userVisibility.js(볼 수 없으면 404)
 *
 * @param {Object} res
 * @param {TUser} res.user
 *
 */
export const findUser = async (req, res) => {
  try {
    /* 다른 아카데미 사용자 조회는 소유자만 (utils/academyScope.js) */
    const target = resolveTargetAcademy(req.user, req.query.academyId, {
      hasAcademyDb: hasAcademyConnection,
    });
    if (target.status) {
      return res.status(target.status).send({ message: target.message });
    }
    const academyId = target.academyId;

    /* 볼 수 없는 사람은 없는 것과 같이 답한다(있는지도 알리지 않는다). */
    const visible = userForViewer(req.user, await User(academyId).findById(req.params._id).lean());
    if (!visible) {
      return res.status(404).send({ message: __NOT_FOUND("user") });
    }
    return res.status(200).send({ user: visible });
  } catch (err) {
    logger.error(err.message);
    return res.status(500).send({ message: "서버 오류가 발생했습니다." });
  }
};

/**
 * @memberof APIs.UserAPI
 * @function RUserProfile API
 * @description 사용자 프로필사진 조회 API
 * @version 2.0.0
 *
 * @param {Object} req
 *
 * @param {"GET"} req.method
 * @param {"/users/:_id"} req.url
 *
 * @param {Object} req.user
 *
 * @param {Object} res
 * @param {string} res.profile
 *
 */
export const findProfile = async (req, res) => {
  try {
    const user = await User(req.user.academyId)
      .findById(req.params._id)
      .select("profile");

    if (!user) {
      return res.status(404).send({ message: __NOT_FOUND("user") });
    }
    return res.status(200).send({ profile: user.profile });
  } catch (err) {
    logger.error(err.message);
    return res.status(500).send({ message: "서버 오류가 발생했습니다." });
  }
};

/**
 * @memberof APIs.UserAPI
 * @function UUserProfile API
 * @description 프로필 사진 변경 API
 * @version 2.0.0
 *
 * @param {Object} req
 *
 * @param {"PUT"} req.method
 * @param {"/users/profile"} req.url
 *
 * @param {Object} req.user
 *
 * @param {formData} req.body
 *
 * @param {Object} res
 * @param {string} res.profile
 *
 */
export const updateProfile = async (req, res) => {
  profileMulter.single("img")(req, {}, async (err) => {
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
      const user = req.user;

      if (
        !(await tryCommitUpload(res, req.user.academyId, req.file))
      ) {
        return;
      }

      // 프로필은 AWS Lambda로 자동으로 사이즈가 축소되어 /thumb/ 폴더에 저장된다
      user.profile = req.file.location.replace("/original/", "/thumb/");
      await user.save();

      return res.status(200).send({ profile: user.profile });
    } catch (err) {
      return res.status(500).send({ message: "서버 오류가 발생했습니다." });
    }
  });
};


/**
 * @memberof APIs.UserAPI
 * @function UUserPassword API
 * @description 비밀번호 변경 API
 * @version 2.0.0
 *
 * @param {Object} req
 *
 * @param {"PUT"} req.method
 * @param {"/users/:_id/password"} req.url
 *
 * @param {Object} req.user - "admin"|"user"
 *
 * @param {Object} req.body
 * @param {string} req.body.password
 * @param {string} [req.body.currentPassword] - 본인 계정이면 필요(services/passwordChange.js)
 *
 * @param {Object} res
 *
 */
export const updatePassword = async (req, res) => {
  try {
    const result = await changePassword({
      actor: req.user,
      targetId: req.params._id,
      body: req.body,
      findUserWithPassword: (id) =>
        User(req.user.academyId).findById(id).select("+password"),
    });
    if (!result.ok) {
      return res.status(result.status).send({ message: result.message });
    }
    // 다른 기기의 로그인은 끝나고, 바꾼 이 세션만 이어진다.
    if (result.isSelf) keepSessionCurrent(req, result.user);
    return res.status(200).send();
  } catch (err) {
    logger.error(err.message);
    return res.status(500).send({ message: "서버 오류가 발생했습니다." });
  }
};

/** 그 아카데미가 쓸 메일 서버. 없으면 null */
const findResetMailer = async (academyId) => {
  const academy = await Academy.findOne({ academyId });
  if (!academy) return null;
  const { smtp } = resolveAcademySmtp(academy, await getPlatformSettings());
  if (!smtp) return null;
  // academy는 받는 사람의 언어를 정하는 데 쓴다(스위치 i18nEnabled·기본 언어).
  const send = (mail) => sendAccountEmail(smtp, mail);
  return { academyName: academy.academyName, academy, send };
};

/**
 * @memberof APIs.UserAPI
 * @function CPasswordResetRequest API
 * @description 비밀번호 재설정 메일 요청 API. 계정이 있든 없든 같은 응답을 보낸다.
 *
 * @param {"POST"} req.method
 * @param {"/users/password-reset"} req.url
 * @param {string} req.body.academyId
 * @param {string} req.body.userId
 */
export const requestPasswordReset = async (req, res) => {
  const { academyId, userId } = req.body || {};
  // 응답을 먼저 보낸다. 메일을 보내는 동안의 지연이나 실패로 아이디가 있는지 드러나지 않게 한다.
  res.status(200).send();
  try {
    if (!isCredentialString(academyId) || !hasAcademyConnection(academyId)) return;
    await requestReset({
      academyId,
      userId,
      origin: process.env["URL"]?.trim() || null,
      findUser: (id) =>
        User(academyId).findOne({ userId: id }).select("_id userName email isActive locale").lean(),
      findMailer: () => findResetMailer(academyId),
      store: passwordResetStore,
    });
  } catch (err) {
    logger.error(err.message);
  }
};

/**
 * @memberof APIs.UserAPI
 * @function UPasswordResetConfirm API
 * @description 재설정 링크의 토큰으로 새 비밀번호를 정하는 API
 *
 * @param {"PUT"} req.method
 * @param {"/users/password-reset"} req.url
 * @param {string} req.body.academyId
 * @param {string} req.body.token
 * @param {string} req.body.password
 */
export const confirmPasswordReset = async (req, res) => {
  try {
    const { academyId, token, password } = req.body || {};
    if (!isCredentialString(academyId) || !hasAcademyConnection(academyId)) {
      return res.status(400).send({ message: RESET_LINK_INVALID });
    }
    const result = await confirmReset({
      academyId,
      token,
      password,
      store: passwordResetStore,
      findUserWithPassword: (id) => User(academyId).findById(id).select("+password"),
    });
    if (!result.ok) {
      return res.status(result.status).send({ message: result.message });
    }
    return res.status(200).send();
  } catch (err) {
    logger.error(err.message);
    return res.status(500).send({ message: "서버 오류가 발생했습니다." });
  }
};

/**
 * @memberof APIs.UserAPI
 * @function UUserEmail API
 * @description 이메일 변경 API
 * @version 2.0.0
 *
 * @param {Object} req
 *
 * @param {"PUT"} req.method
 * @param {"/users/:_id/email"} req.url
 *
 * @param {Object} req.user - "admin"|"user"
 *
 * @param {Object} req.body
 * @param {string?} req.body.email
 *
 * @param {Object} res
 * @param {string} res.email - updated email
 *
 */
export const updateEmail = async (req, res) => {
  if ("email" in req.body && !validate("email", req.body.email)) {
    return res.status(400).send({ message: FIELD_INVALID("email") });
  }

  if (req.user._id.toString() !== req.params._id) {
    if (req.user.auth !== "admin") {
      return res.status(403).send({ message: PERMISSION_DENIED });
    }
  }

  const user = await User(req.user.academyId).findById(req.params._id);
  if (!user) {
    return res.status(404).send({ message: __NOT_FOUND("user") });
  }

  user.email = req.body.email;
  await user.save();

  return res.status(200).send({ email: user.email });
};

/**
 * @memberof APIs.UserAPI
 * @function UUserTel API
 * @description 전화번호 변경 API
 * @version 2.0.0
 *
 * @param {Object} req
 *
 * @param {"PUT"} req.method
 * @param {"/users/:_id/tel"} req.url
 *
 * @param {Object} req.user - "admin"|"user"
 *
 * @param {Object} req.body
 * @param {string?} req.body.tel
 *
 * @param {Object} res
 * @param {string} res.tel - updated tel
 *
 */
export const updateTel = async (req, res) => {
  if ("tel" in req.body && !validate("tel", req.body.tel)) {
    return res.status(400).send({ message: FIELD_INVALID("tel") });
  }

  if (req.user._id.toString() !== req.params._id) {
    if (req.user.auth !== "admin") {
      return res.status(403).send({ message: PERMISSION_DENIED });
    }
  }

  const user = await User(req.user.academyId).findById(req.params._id);
  if (!user) {
    return res.status(404).send({ message: __NOT_FOUND("user") });
  }

  user.tel = req.body.tel;
  await user.save();

  return res.status(200).send({ tel: user.tel });
};

/**
 * @memberof APIs.UserAPI
 * @function UUserName API
 * @description 이름 변경 API
 * @version 2.0.0
 *
 * @param {Object} req
 *
 * @param {"PUT"} req.method
 * @param {"/users/:_id/userName"} req.url
 *
 * @param {Object} req.user - "admin"|"user"
 *
 * @param {Object} req.body
 * @param {string} req.body.userName
 *
 * @param {Object} res
 * @param {string} res.userName - updated userName
 *
 */
export const updateUserName = async (req, res) => {
  if (!("userName" in req.body)) {
    return res.status(400).send({ message: FIELD_REQUIRED("userName") });
  }
  if (!validate("userName", req.body.userName)) {
    return res.status(400).send({ message: FIELD_INVALID("userName") });
  }

  if (req.user._id.toString() !== req.params._id) {
    if (req.user.auth !== "admin") {
      return res.status(403).send({ message: PERMISSION_DENIED });
    }
  }

  const user = await User(req.user.academyId).findById(req.params._id);
  if (!user) {
    return res.status(404).send({ message: __NOT_FOUND("user") });
  }

  user.userName = req.body.userName;
  await user.save();

  return res.status(200).send({ userName: user.userName });
};

/**
 * @memberof APIs.UserAPI
 * @function UUserAuth API
 * @description 등급 변경 API; admin/owner가 사용자 등급을 admin, manager 또는 member로 수정할 수 있다.
 * @version 2.0.0
 *
 * @param {Object} req
 *
 * @param {"PUT"} req.method
 * @param {"/users/:_id/auth"} req.url
 *
 * @param {Object} req.user - "admin"|"owner"
 *
 * @param {Object} req.body
 * @param {"admin"|"manager"|"member"} req.body.auth
 *
 * @param {Object} res
 * @param {"admin"|"manager"|"member"} res.auth - updated auth
 *
 */
export const updateAuth = async (req, res) => {
  if (!("auth" in req.body)) {
    return res.status(400).send({ message: FIELD_REQUIRED("auth") });
  }
  if (req.body.auth !== "admin" && req.body.auth !== "manager" && req.body.auth !== "member") {
    return res.status(400).send({ message: FIELD_INVALID("auth") });
  }

  const admin = req.user;
  if (admin._id.equals(req.params._id)) {
    return res.status(403).send({ message: PERMISSION_DENIED });
  }

  const user = await User(admin.academyId).findById(req.params._id);
  if (!user) {
    return res.status(404).send({ message: __NOT_FOUND("user") });
  }

  user.auth = req.body.auth;
  await user.save();

  return res.status(200).send({ auth: user.auth });
};

/**
 * @memberof APIs.UserAPI
 * @function CGoogleAuth API
 * @description 구글 로그인 활성화 API
 * @version 2.0.0
 *
 * @param {Object} req
 *
 * @param {"PUT"} req.method
 * @param {"/users/:_id/google"} req.url
 *
 * @param {Object} req.user - "admin"
 *
 * @param {Object} req.body
 * @param {string} req.body.email
 *
 * @param {Object} res
 * @param {Object} res.snsId
 * @param {string} res.snsId.google - updated snsId.google
 *
 * @throws {}
 * | status | message          | description                       |
 * | :----- | :--------------- | :-------------------------------- |
 * | 400    | EMAIL_INVALID | if email is invalid  |
 * | 409    | EMAIL_CONNECTED_ALREADY | if email is already connected  |
 * | 409    | EMAIL_IN_USE | if email is in use  |
 *
 */
export const connectGoogleAuth = async (req, res) => {
  try {
    /* validate */
    if (!("email" in req.body)) {
      return res.status(400).send({ message: FIELD_REQUIRED("email") });
    }
    if (!validate("email", req.body.email)) {
      return res.status(400).send({ message: FIELD_INVALID("email") });
    }

    const admin = req.user;

    /* find user */
    const user = await User(admin.academyId).findById(req.params._id);
    if (!user) {
      return res.status(404).send({ message: __NOT_FOUND("user") });
    }
    if (user.snsId && "google" in user.snsId) {
      return res.status(409).send({ message: CONNECTED_ALREADY("email") });
    }

    /* check if snsId.google is duplicated */
    const exUser = await User(admin.academyId).findOne({
      "snsId.google": req.body.email,
    });
    if (exUser) {
      return res.status(409).send({
        message: FIELD_IN_USE("email"),
      });
    }

    /* update user.snsId.google */
    user.snsId = {
      ...(user.snsId ?? {}),
      google: req.body.email,
    };
    await user.save();

    return res.status(200).send({ snsId: user.snsId });
  } catch (err) {
    logger.error(err.message);
    return res.status(500).send({ message: "서버 오류가 발생했습니다." });
  }
};

/**
 * @memberof APIs.UserAPI
 * @function DGoogleAuth API
 * @description 구글 로그인 비활성화 API
 * @version 2.0.0
 *
 * @param {Object} req
 *
 * @param {"DELETE"} req.method
 * @param {"/users/:_id/google"} req.url
 *
 * @param {Object} req.user - "admin"
 *
 * @param {Object} res
 * @param {Object} res.snsId
 * @param {undefined} res.snsId.google - updated snsId.google
 *
 * @throws {}
 * | status | message          | description                       |
 * | :----- | :--------------- | :-------------------------------- |
 * | 409    | EMAIL_DISCONNECTED_ALREADY | if email is already connected  |
 *
 */
export const disconnectGoogleAuth = async (req, res) => {
  const admin = req.user;

  /* find user */
  const user = await User(admin.academyId).findById(req.params._id);
  if (!user) {
    return res.status(404).send({ message: __NOT_FOUND("user") });
  }
  if (!user.snsId || !("google" in user.snsId)) {
    return res.status(409).send({ message: DISCONNECTED_ALREADY("email") });
  }

  user.snsId = {
    ...(user.snsId ?? {}),
    google: undefined,
  };
  await user.save();

  return res.status(200).send({ snsId: user.snsId });
};

/**
 * @memberof APIs.UserAPI
 * @function CUserSchool API
 * @description 소속 학교 추가 API
 * @version 2.0.0
 *
 * @param {Object} req
 *
 * @param {"POST"} req.method
 * @param {"/users/:_id/schools"} req.url
 *
 * @param {Object} req.user - "admin"
 *
 * @param {Object} req.body
 * @param {string} req.body.sid - ObjectId of school
 *
 * @param {Object} res
 * @param {Object} res.body
 * @param {TUserSchool[]} res.body.schools
 *
 * @throws {}
 * | status | message          | description                       |
 * | :----- | :--------------- | :-------------------------------- |
 * | 409    | SCHOOL_CONNECTED_ALREADY | if user already registered to school  |
 *
 */
export const registerSchool = async (req, res) => {
  try {
    if (!("sid" in req.body)) {
      return res.status(400).send({ message: FIELD_REQUIRED("sid") });
    }

    const admin = req.user;

    const newSchool = await School(admin.academyId).findById(req.body.sid);
    if (!newSchool) {
      return res.status(404).send({ message: __NOT_FOUND("school") });
    }

    const user = await User(admin.academyId).findById(req.params._id);
    if (!user) {
      return res.status(404).send({ message: __NOT_FOUND("user") });
    }
    if (
      _.find(user.schools, (_school) => _school.school.equals(newSchool._id))
    ) {
      return res.status(409).send({ message: CONNECTED_ALREADY("school") });
    }

    user.schools = [
      ...user.schools,
      {
        school: newSchool._id,
        schoolId: newSchool.schoolId,
        schoolName: newSchool.schoolName,
        schoolAuth: resolveSchoolAuth(req.body.schoolAuth, user.auth),
      },
    ];
    user.markModified("schools");

    await user.save();

    return res.status(200).send({ schools: user.schools });
  } catch (err) {
    logger.error(err.message);
    return res.status(500).send({ message: "서버 오류가 발생했습니다." });
  }
};

/**
 * @memberof APIs.UserAPI
 * @function UUserSchool API
 * @description 소속 학교 관리 여부(schoolAuth) 수정
 */
export const updateSchool = async (req, res) => {
  try {
    if (!("sid" in req.body)) {
      return res.status(400).send({ message: FIELD_REQUIRED("sid") });
    }
    if (req.body.schoolAuth !== "manager" && req.body.schoolAuth !== "member") {
      return res.status(400).send({ message: FIELD_INVALID("schoolAuth") });
    }

    const UserModel = User(req.user.academyId);
    const user = await UserModel.findOneAndUpdate(
      { _id: req.params._id, "schools.school": req.body.sid },
      { $set: { "schools.$.schoolAuth": req.body.schoolAuth } },
      { new: true }
    );
    if (!user) {
      const exists = await UserModel.exists({ _id: req.params._id });
      return res
        .status(404)
        .send({ message: __NOT_FOUND(exists ? "school" : "user") });
    }

    return res.status(200).send({ schools: user.schools });
  } catch (err) {
    logger.error(err.message);
    return res.status(500).send({ message: "서버 오류가 발생했습니다." });
  }
};

/**
 * @memberof APIs.UserAPI
 * @function DUserSchool API
 * @description 소속 학교 삭제 API
 * @version 2.0.0
 *
 * @param {Object} req
 *
 * @param {"DELETE"} req.method
 * @param {"/users/:_id/schools"} req.url
 *
 * @param {Object} req.query
 * @param {string} req.query.sid - ObjectId of school
 *
 * @param {Object} req.user - "admin"
 *
 * @param {Object} res
 * @param {Object} res.body
 * @param {TUserSchool[]} res.body.schools
 *
 * @throws {}
 * | status | message          | description                       |
 * | :----- | :--------------- | :-------------------------------- |
 * | 409    | SCHOOL_DISCONNECTED_ALREADY | if user already deregistered to school  |
 *
 */
export const deregisterSchool = async (req, res) => {
  try {
    if (!("sid" in req.query)) {
      return res.status(400).send({ message: FIELD_REQUIRED("sid") });
    }

    const admin = req.user;

    const user = await User(admin.academyId).findById(req.params._id);
    if (!user) {
      return res.status(404).send({ message: __NOT_FOUND("user") });
    }

    const idx = _.findIndex(
      user.schools,
      (_school) => _school.school.toString() === req.query.sid
    );

    if (idx === -1) {
      return res.status(409).send({ message: DISCONNECTED_ALREADY("school") });
    }

    user.schools.splice(idx, 1);
    user.markModified("schools");

    await user.save();

    return res.status(200).send({ schools: user.schools });
  } catch (err) {
    logger.error(err.message);
    return res.status(500).send({ message: "서버 오류가 발생했습니다." });
  }
};

/**
 * @memberof APIs.UserAPI
 * @function DUser API
 * @description 사용자 삭제 API
 * @version 2.0.0
 *
 * @param {Object} req
 *
 * @param {"DELETE"} req.method
 * @param {"/users/:_id"} req.url
 *
 * @param {Object} req.user
 * @param {"admin"} req.user.auth
 *
 * @param {Object} res - returns nothing
 *
 * @throws {}
 * | status | message          | description                       |
 * | :----- | :--------------- | :-------------------------------- |
 * | 409    | SCHOOL_DISCONNECTED_ALREADY | if user already deregistered to school  |
 *
 */
export const remove = async (req, res) => {
  try {
    const user = await User(req.user.academyId).findById(req.params._id);
    if (!user) {
      return res.status(404).send({ message: __NOT_FOUND("user") });
    }
    // Alter 기억은 본인만 쓰는 개인 데이터라 계정과 함께 지운다. 실패하면 계정도 남겨 다시 시도할 수 있게 한다.
    await AlterMemory(req.user.academyId).deleteMany({ user: user._id });
    // 개인 스킬도 본인만 쓰므로 함께 지운다. 공유·학교 스킬은 다른 교사가 쓰므로 남긴다.
    await AlterCustomSkill(req.user.academyId).deleteMany({ owner: user._id, visibility: "personal" });
    // 외부 AI 연결 토큰도 함께 지운다(지운 계정의 토큰은 이미 쓸 수 없지만 남기지 않는다).
    await AlterAccessToken(req.user.academyId).deleteMany({ user: user._id });
    // 구글 캘린더 연결 토큰도 지운다(구글 쪽 권한은 사용자가 구글 계정 설정에서 거둘 수 있다).
    await AlterConnection(req.user.academyId).deleteMany({ user: user._id });
    await user.remove();
    return res.status(200).send({});
  } catch (err) {
    logger.error(err.message);
    return res.status(500).send({ message: "서버 오류가 발생했습니다." });
  }
};
