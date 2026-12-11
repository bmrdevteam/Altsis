/**
 * AcademyAPI namespace
 * @namespace APIs.AcademyAPI
 * @see TAcademy in {@link Models.Academy}
 */
/**
 * @typedef {import('../models/Academy.js').TAcademy} TAcademy
 */

import { logger } from "../log/logger.js";
import { addConnection, deleteConnection } from "../_database/mongodb/index.js";
import {
  User,
  Academy,
  School,
  Season,
  Form,
  Registration,
  Notification,
  Enrollment,
  Syllabus,
  Archive,
  ChatRoom,
  ChatMessage,
} from "../models/index.js";

import _ from "lodash";
import { validate } from "../utils/validate.js";
import {
  FIELD_INVALID,
  FIELD_IN_USE,
  FIELD_REQUIRED,
  PERMISSION_DENIED,
  __NOT_FOUND,
} from "../messages/index.js";
import { generatePassword } from "../utils/password.js";
import { fileS3, fileBucket } from "../_s3/fileBucket.js";
import { format } from "date-fns";
import {
  isSmtpConfigured,
  isValidEmailSmtpSource,
  normalizeEmailNotifyTypes,
  parseSmtpInput,
  resolveEmailSmtpSource,
  resolveRecipientEmail,
  sendTestEmailToAddress,
  DEFAULT_EMAIL_NOTIFY_TYPES,
} from "../services/notificationEmail.js";
import {
  getPlatformSettings,
  platformAvailabilityView,
} from "../services/platformSettings.js";
import {
  isValidAiKeySource,
  resolveAiKeySource,
} from "../services/aiCredentials.js";
import {
  isValidProvider,
  resolveProvider,
  resolveModel,
  listProviderModels,
  pickPreferredModel,
} from "../services/aiProvider.js";
import { applyAcademyAiFlags } from "../services/academyAiFlags.js";
import { TOKENS_PER_ALT } from "../services/aiUsageQuota.js";
import {
  countActiveSeats,
  normalizePlans,
  parsePlanPatch,
  persistCtrlUsageMonth,
  priceOf,
  suggestedLimits,
  writePlansToAcademy,
} from "../services/entitlement.js";
import { refreshAcademyStorageUsage } from "../services/academyStorage.js";

const canManageAcademySettings = (req, academyId) => {
  if (req.user?.auth === "owner") return true;
  return req.user?.auth === "admin" && req.user.academyId === academyId;
};

/**
 * @memberof APIs.AcademyAPI
 * @function *common
 *
 * @param {Object} req
 * @param {Object} res
 *
 * @throws {}
 * | status | message          | description                       |
 * | :----- | :--------------- | :-------------------------------- |
 * | 404    | ACADEMY_NOT_FOUND | if academy is not found  |
 */

/**
 * @memberof APIs.AcademyAPI
 * @function CAcademy API
 * @description 아카데미 생성 API; academy document와 academy DB를 생성한다
 * @version 2.0.0
 *
 * @param {Object} req
 *
 * @param {"POST"} req.method
 * @param {"/academies"} req.url
 *
 * @param {Object} req.user - "admin"
 *
 * @param {Object} req.body
 * @param {string} req.body.academyId
 * @param {string} req.body.academyName
 * @param {string} req.body.adminId
 * @param {string} req.body.adminName
 * @param {string?} req.body.email
 * @param {string?} req.body.tel
 *
 * @param {Object} res
 * @param {TAcademy} res.academy - created academy
 * @param {Object} res.admin - created admin
 * @param {string} res.admin.userId
 * @param {string} res.admin.userName
 * @param {string} res.admin.password
 *
 * @throws {}
 * | status | message          | description                       |
 * | :----- | :--------------- | :-------------------------------- |
 * | 409    | ACADEMYID_IN_USE | if parameter academyID is in use  |
 *
 * @see {@link Models.Academy} for validation
 */
export const create = async (req, res) => {
  try {
    /* validate */
    for (let field of ["academyId", "academyName", "adminId", "adminName"]) {
      if (!(field in req.body)) {
        return res.status(400).send({ message: FIELD_REQUIRED(field) });
      }
      if (!validate(field, req.body[field])) {
        return res.status(400).send({ message: FIELD_INVALID(field) });
      }
    }
    for (let field of ["email", "tel"]) {
      if (field in req.body && !validate(field, req.body[field])) {
        return res.status(400).send({ message: FIELD_INVALID(field) });
      }
    }

    /* check duplication */
    const exAcademy = await Academy.findOne({ academyId: req.body.academyId });
    if (exAcademy) {
      return res.status(409).send({
        message: FIELD_IN_USE("academyId"),
      });
    }

    /* create & save academy document & check validation */
    const academy = await Academy.create(req.body);

    /* create db */
    addConnection(academy);

    /* create & save admin document  */
    const password = generatePassword();
    const admin = await User(academy.academyId).create({
      userId: academy.adminId,
      userName: academy.adminName,
      academyId: academy.academyId,
      academyName: academy.academyName,
      password,
      auth: "admin",
    });

    return res.status(200).send({
      academy,
      admin: { ...admin, password },
    });
  } catch (err) {
    logger.error(err.message);
    return res.status(500).send({ message: "서버 오류가 발생했습니다." });
  }
};

/**
 * @memberof APIs.AcademyAPI
 * @function RAcademies API
 * @description 아카데미 목록 조회 API
 * @version 2.0.0
 *
 * @param {Object} req
 *
 * @param {"GET"} req.method
 * @param {"/academies"} req.url
 *
 * @param {Object} req.user -"owner"|"guest"|"admin"
 *
 * @param {Object} res
 * @param {TAcademy[]} res.academies - academy list
 */
/**
 * @memberof APIs.AcademyAPI
 * @function RAcademy API
 * @description 아카데미 조회 API
 * @version 2.0.0
 *
 * @param {Object} req
 *
 * @param {"GET"} req.method
 * @param {"/academies"} req.url
 *
 * @param {Object} req.query
 * @param {string} req.query.academyId
 *
 * @param {Object} req.user - "owner"|"guest"|"admin"
 *
 * @param {Object} res
 * @param {TAcademy} res.academy
 *
 */
export const find = async (req, res) => {
  try {
    /* if guest requested */
    if (!req.isAuthenticated()) {
      if (!("academyId" in req.query)) {
        return res.status(400).send({ message: FIELD_REQUIRED("academyID") });
      }
      const academy = await Academy.findOne({ academyId: req.query.academyId });
      if (!academy) {
        return res.status(404).send({ message: __NOT_FOUND("academy") });
      }
      return res.status(200).send({ academy });
    }

    /* if owner || admin requested */
    if (req.user.auth === "owner" || req.user.auth === "admin") {
      if ("academyId" in req.query) {
        const academy = await Academy.findOne({
          academyId: req.query.academyId,
        });
        if (!academy) {
          return res.status(404).send({ message: __NOT_FOUND("academy") });
        }
        return res.status(200).send({ academy });
      }

      const academies = await Academy.find({ academyId: { $ne: "root" } });
      return res.status(200).send({ academies });
    }

    /* manager: 본인 아카데미만 조회 (AI 한도 등) */
    if (req.user.auth === "manager" && req.query.academyId) {
      if (req.query.academyId !== req.user.academyId) {
        return res.status(403).send({ message: PERMISSION_DENIED });
      }
      const academy = await Academy.findOne({
        academyId: req.query.academyId,
      });
      if (!academy) {
        return res.status(404).send({ message: __NOT_FOUND("academy") });
      }
      return res.status(200).send({ academy });
    }

    return res.status(403).send({ message: PERMISSION_DENIED });
  } catch (err) {
    logger.error(err.message);
    return res.status(500).send({ message: "서버 오류가 발생했습니다." });
  }
};

/**
 * @memberof APIs.AcademyAPI
 * @function UActivateAcademy API
 * @description 아카데미 활성화  API
 * @version 2.0.0
 *
 * @param {Object} req
 *
 * @param {"PUT"} req.method
 * @param {"/academies/:academyId/activate"} req.url
 *
 * @param {Object} req.params
 * @param {string} req.params.academyId
 *
 * @param {Object} req.user - "owner"
 *
 * @param {Object} req.body
 *
 * @param {Object} res
 * @param {TAcademy} res.academy - activated academy
 *
 */
export const activate = async (req, res) => {
  try {
    /* find academy */
    const academy = await Academy.findOne({ academyId: req.params.academyId });
    if (!academy)
      return res.status(404).send({ message: __NOT_FOUND("academy") });

    /* activate academy */
    academy.isActivated = true;
    await academy.save({ validateModifiedOnly: true });
    return res.status(200).send({ academy });
  } catch (err) {
    logger.error(err.message);
    return res.status(500).send({ message: "서버 오류가 발생했습니다." });
  }
};

/**
 * @memberof APIs.AcademyAPI
 * @function UInactivateAcademy API
 * @description 아카데미 비활성화  API
 * @version 2.0.0
 *
 * @param {Object} req
 *
 * @param {"PUT"} req.method
 * @param {"/academies/:academyId/inactivate"} req.url
 *
 * @param {Object} req.params
 * @param {string} req.params.academyId
 *
 * @param {Object} req.user - "owner"
 *
 * @param {Object} req.body
 *
 * @param {Object} res
 * @param {TAcademy} res.academy - inactivated academy
 *
 */
export const inactivate = async (req, res) => {
  try {
    /* find academy */
    const academy = await Academy.findOne({ academyId: req.params.academyId });
    if (!academy)
      return res.status(404).send({ message: __NOT_FOUND("academy") });

    /* inactivate academy */
    academy.isActivated = false;
    await academy.save({ validateModifiedOnly: true });
    return res.status(200).send({ academy });
  } catch (err) {
    logger.error(err.message);
    return res.status(500).send({ message: "서버 오류가 발생했습니다." });
  }
};

/**
 * @memberof APIs.AcademyAPI
 * @function UAcademyEmail API
 * @description 아카데미 이메일 변경 API
 * @version 2.0.0
 *
 * @param {Object} req
 *
 * @param {"PUT"} req.method
 * @param {"/academies/:academyId/email"} req.url
 *
 * @param {Object} req.params
 * @param {string} req.params.academyId
 *
 * @param {Object} req.user - "owner"
 *
 * @param {Object} req.body
 * @param {string?} req.body.email
 *
 * @param {Object} res
 * @param {TAcademy} res.academy - updated academy
 *
 */
export const updateEmail = async (req, res) => {
  try {
    /* validate */
    if (req.body.email && !validate("email", req.body.email))
      return res.status(400).send({ message: FIELD_INVALID(email) });

    /* find document */
    const academy = await Academy.findOne({
      academyId: req.params.academyId,
    });
    if (!academy)
      return res.status(404).send({ message: __NOT_FOUND("academy") });

    academy["email"] = req.body.email;
    await academy.save();

    return res.status(200).send({ academy });
  } catch (err) {
    logger.error(err.message);
    return res.status(500).send({ message: "서버 오류가 발생했습니다." });
  }
};

/**
 * @memberof APIs.AcademyAPI
 * @function UAcademyTel API
 * @description 아카데미 전화번호 변경 API
 * @version 2.0.0
 *
 * @param {Object} req
 *
 * @param {"PUT"} req.method
 * @param {"/academies/:academyId/tel"} req.url
 *
 * @param {Object} req.params
 * @param {string} req.params.academyId
 *
 * @param {Object} req.user - "owner"
 *
 * @param {Object} req.body
 * @param {string?} req.body.tel
 *
 * @param {Object} res
 * @param {TAcademy} res.academy - updated academy
 */
export const updateTel = async (req, res) => {
  try {
    /* validate */
    if (req.body.tel && !validate("tel", req.body.tel))
      return res.status(400).send({ message: FIELD_INVALID(tel) });

    /* find document */
    const academy = await Academy.findOne({
      academyId: req.params.academyId,
    });
    if (!academy)
      return res.status(404).send({ message: __NOT_FOUND("academy") });

    academy["tel"] = req.body.tel;
    await academy.save();

    return res.status(200).send({ academy });
  } catch (err) {
    logger.error(err.message);
    return res.status(500).send({ message: "서버 오류가 발생했습니다." });
  }
};

/**
 * @memberof APIs.AcademyAPI
 * @function UAcademyChatEnabled API
 * @description 아카데미 채팅 기능 활성화/비활성화 API
 * @version 1.0.0
 *
 * @param {Object} req
 *
 * @param {"PUT"} req.method
 * @param {"/academies/:academyId/chat"} req.url
 *
 * @param {Object} req.params
 * @param {string} req.params.academyId
 *
 * @param {Object} req.user - "owner"
 *
 * @param {Object} req.body
 * @param {boolean} req.body.chatEnabled
 *
 * @param {Object} res
 * @param {TAcademy} res.academy - updated academy
 */
export const updateChatEnabled = async (req, res) => {
  try {
    /* find document */
    const academy = await Academy.findOne({
      academyId: req.params.academyId,
    });
    if (!academy)
      return res.status(404).send({ message: __NOT_FOUND("academy") });

    /* toggle or set chatEnabled */
    if (typeof req.body.chatEnabled === "boolean") {
      academy.chatEnabled = req.body.chatEnabled;
    } else {
      academy.chatEnabled = !academy.chatEnabled;
    }
    await academy.save();

    return res.status(200).send({ academy });
  } catch (err) {
    logger.error(err.message);
    return res.status(500).send({ message: "서버 오류가 발생했습니다." });
  }
};

/**
 * @memberof APIs.AcademyAPI
 * @function UAcademyBoardEnabled API
 * @description 아카데미 보드 기능 활성화/비활성화 API
 * @version 1.0.0
 *
 * @param {Object} req
 *
 * @param {"PUT"} req.method
 * @param {"/academies/:academyId/board"} req.url
 *
 * @param {Object} req.params
 * @param {string} req.params.academyId
 *
 * @param {Object} req.user - "owner"
 *
 * @param {Object} req.body
 * @param {boolean} req.body.boardEnabled
 *
 * @param {Object} res
 * @param {TAcademy} res.academy - updated academy
 */
export const updateBoardEnabled = async (req, res) => {
  try {
    /* find document */
    const academy = await Academy.findOne({
      academyId: req.params.academyId,
    });
    if (!academy)
      return res.status(404).send({ message: __NOT_FOUND("academy") });

    /* toggle or set boardEnabled */
    if (typeof req.body.boardEnabled === "boolean") {
      academy.boardEnabled = req.body.boardEnabled;
    } else {
      academy.boardEnabled = !academy.boardEnabled;
    }
    await academy.save();

    return res.status(200).send({ academy });
  } catch (err) {
    logger.error(err.message);
    return res.status(500).send({ message: "서버 오류가 발생했습니다." });
  }
};

/**
 * @memberof APIs.AcademyAPI
 * @function UAcademySitePublishEnabled API
 * @description 아카데미 공개 웹사이트 기능 허용/비허용 API
 * @version 1.0.0
 *
 * @param {Object} req
 * @param {"PUT"} req.method
 * @param {"/academies/:academyId/site-publish-enabled"} req.url
 * @param {Object} req.user - "owner"
 * @param {boolean} req.body.sitePublishEnabled
 * @param {Object} res
 * @param {TAcademy} res.academy
 */
export const updateSitePublishEnabled = async (req, res) => {
  try {
    const academy = await Academy.findOne({
      academyId: req.params.academyId,
    });
    if (!academy)
      return res.status(404).send({ message: __NOT_FOUND("academy") });

    if (typeof req.body.sitePublishEnabled === "boolean") {
      academy.sitePublishEnabled = req.body.sitePublishEnabled;
    } else {
      academy.sitePublishEnabled = !academy.sitePublishEnabled;
    }
    if (!academy.sitePublishEnabled) {
      academy.sitePublished = false;
    }
    await academy.save();

    return res.status(200).send({ academy });
  } catch (err) {
    logger.error(err.message);
    return res.status(500).send({ message: "서버 오류가 발생했습니다." });
  }
};

/**
 * @memberof APIs.AcademyAPI
 * @function UAcademyEmailNotifyEnabled API
 * @description 아카데미 이메일 알림 허용/비허용 (owner). SMTP는 유지된다.
 */
export const updateEmailNotifyEnabled = async (req, res) => {
  try {
    const academy = await Academy.findOne({
      academyId: req.params.academyId,
    });
    if (!academy)
      return res.status(404).send({ message: __NOT_FOUND("academy") });

    if (typeof req.body.emailNotifyEnabled !== "boolean") {
      return res.status(400).send({ message: FIELD_REQUIRED("emailNotifyEnabled") });
    }
    academy.emailNotifyEnabled = req.body.emailNotifyEnabled;
    await academy.save();

    return res.status(200).send({ academy });
  } catch (err) {
    logger.error(err.message);
    return res.status(500).send({ message: "서버 오류가 발생했습니다." });
  }
};

const maskSmtpValue = (value) => {
  if (!value || typeof value !== "string") return null;
  const key = value.trim();
  if (!key) return null;
  if (key.length < 8) return "••••••••";
  const head = key.slice(0, 4);
  const tail = key.slice(-4);
  return `${head}${"•".repeat(Math.min(12, key.length - 8))}${tail}`;
};

const smtpPublicView = (smtp) => {
  if (!smtp) {
    return {
      configured: false,
      host: null,
      port: 587,
      secure: false,
      user: null,
      from: null,
    };
  }
  return {
    configured: isSmtpConfigured(smtp),
    host: maskSmtpValue(smtp.host),
    port: Number(smtp.port) || 587,
    secure: smtp.secure === true,
    user: maskSmtpValue(smtp.user),
    from: maskSmtpValue(smtp.from),
  };
};

/**
 * SMTP 화면 응답. configured는 아카데미 자체 SMTP 기준이고,
 * source·platformAvailable로 실제 발송 서버를 알려준다.
 * @param {object} academy - +emailSmtp로 읽은 문서
 */
const emailSmtpResponse = async (academy) => {
  const platform = platformAvailabilityView(await getPlatformSettings());
  const source = resolveEmailSmtpSource(academy);
  const configured = isSmtpConfigured(academy.emailSmtp);
  return {
    emailNotifyEnabled: academy.emailNotifyEnabled === true,
    source,
    platformAvailable: platform.email.available,
    ready: source === "academy" ? configured : platform.email.available,
    configured,
    smtp: smtpPublicView(academy.emailSmtp),
    emailNotifyTypes: normalizeEmailNotifyTypes(academy.emailNotifyTypes),
  };
};

/**
 * @memberof APIs.AcademyAPI
 * @function RAcademyEmailSmtp API
 * @description SMTP 설정 조회 (비밀번호 없음, user/from/host 마스킹)
 */
export const getEmailSmtp = async (req, res) => {
  try {
    if (!canManageAcademySettings(req, req.params.academyId)) {
      return res.status(403).send({ message: PERMISSION_DENIED });
    }

    const academy = await Academy.findOne({
      academyId: req.params.academyId,
    }).select("+emailSmtp");
    if (!academy)
      return res.status(404).send({ message: __NOT_FOUND("academy") });

    return res.status(200).send(await emailSmtpResponse(academy));
  } catch (err) {
    logger.error(err.message);
    return res.status(500).send({ message: "서버 오류가 발생했습니다." });
  }
};

/**
 * @memberof APIs.AcademyAPI
 * @function UAcademyEmailSmtp API
 * @description SMTP 저장/삭제. 처음 저장 시 허용 유형은 기본 ON.
 */
export const updateEmailSmtp = async (req, res) => {
  try {
    if (!canManageAcademySettings(req, req.params.academyId)) {
      return res.status(403).send({ message: PERMISSION_DENIED });
    }

    const academy = await Academy.findOne({
      academyId: req.params.academyId,
    }).select("+emailSmtp");
    if (!academy)
      return res.status(404).send({ message: __NOT_FOUND("academy") });

    if (req.body.clear === true) {
      academy.emailSmtp = undefined;
      academy.markModified("emailSmtp");
      // 자체 SMTP를 지우면 소유자 기본 메일로 돌아간다.
      academy.emailSmtpSource = "platform";
      await academy.save();
      return res.status(200).send(await emailSmtpResponse(academy));
    }

    const parsed = parseSmtpInput(req.body, academy.emailSmtp || {});
    if (parsed.error) {
      return res.status(400).send({ message: parsed.error });
    }

    const wasConfigured = isSmtpConfigured(academy.emailSmtp);
    academy.emailSmtp = parsed.smtp;
    if (!wasConfigured) {
      academy.emailNotifyTypes = { ...DEFAULT_EMAIL_NOTIFY_TYPES };
    }
    // 자체 SMTP를 저장하면 그 서버로 보낸다.
    academy.emailSmtpSource = "academy";
    await academy.save();

    return res.status(200).send(await emailSmtpResponse(academy));
  } catch (err) {
    logger.error(err.message);
    return res.status(500).send({ message: "서버 오류가 발생했습니다." });
  }
};

/**
 * @memberof APIs.AcademyAPI
 * @function UAcademyEmailSmtpSource API
 * @description 메일 발송 서버 선택: platform(소유자 기본) | academy(자체 SMTP)
 * @auth owner | admin (admin은 본인 아카데미만)
 *
 * @param {Object} req.body
 * @param {"platform"|"academy"} req.body.source
 *
 * @throws {}
 * | status | message          | description                       |
 * | :----- | :--------------- | :-------------------------------- |
 * | 400    | SOURCE_INVALID | if source is not platform/academy  |
 * | 400    | EMAIL_SMTP_NOT_CONFIGURED | academy인데 자체 SMTP가 없음  |
 */
export const updateEmailSmtpSource = async (req, res) => {
  try {
    if (!canManageAcademySettings(req, req.params.academyId)) {
      return res.status(403).send({ message: PERMISSION_DENIED });
    }
    if (!isValidEmailSmtpSource(req.body.source)) {
      return res.status(400).send({ message: FIELD_INVALID("source") });
    }

    const academy = await Academy.findOne({
      academyId: req.params.academyId,
    }).select("+emailSmtp");
    if (!academy)
      return res.status(404).send({ message: __NOT_FOUND("academy") });

    if (
      req.body.source === "academy" &&
      !isSmtpConfigured(academy.emailSmtp)
    ) {
      return res.status(400).send({ message: "EMAIL_SMTP_NOT_CONFIGURED" });
    }

    academy.emailSmtpSource = req.body.source;
    await academy.save();
    return res.status(200).send(await emailSmtpResponse(academy));
  } catch (err) {
    logger.error(err.message);
    return res.status(500).send({ message: "서버 오류가 발생했습니다." });
  }
};

/**
 * @memberof APIs.AcademyAPI
 * @function UAcademyEmailNotifyTypes API
 * @description 메일로 보낼 알림 유형 화이트리스트
 */
export const updateEmailNotifyTypes = async (req, res) => {
  try {
    if (!canManageAcademySettings(req, req.params.academyId)) {
      return res.status(403).send({ message: PERMISSION_DENIED });
    }

    const academy = await Academy.findOne({
      academyId: req.params.academyId,
    });
    if (!academy)
      return res.status(404).send({ message: __NOT_FOUND("academy") });

    const next = normalizeEmailNotifyTypes(academy.emailNotifyTypes);
    const incoming = req.body.emailNotifyTypes || req.body;
    if (!incoming || typeof incoming !== "object") {
      return res.status(400).send({ message: FIELD_REQUIRED("emailNotifyTypes") });
    }
    for (const key of Object.keys(DEFAULT_EMAIL_NOTIFY_TYPES)) {
      if (typeof incoming[key] === "boolean") {
        next[key] = incoming[key];
      }
    }
    academy.emailNotifyTypes = next;
    await academy.save();

    return res.status(200).send({
      emailNotifyTypes: normalizeEmailNotifyTypes(academy.emailNotifyTypes),
    });
  } catch (err) {
    logger.error(err.message);
    return res.status(500).send({ message: "서버 오류가 발생했습니다." });
  }
};

/**
 * @memberof APIs.AcademyAPI
 * @function CAcademyEmailSmtpTest API
 * @description 호출자 주소로 SMTP 테스트 1통
 */
export const testEmailSmtp = async (req, res) => {
  try {
    if (!canManageAcademySettings(req, req.params.academyId)) {
      return res.status(403).send({ message: PERMISSION_DENIED });
    }

    let to = resolveRecipientEmail(req.user);
    if (!to && req.user?._id) {
      const academyUser = await User(req.params.academyId)
        .findById(req.user._id)
        .select("email snsId")
        .lean();
      to = resolveRecipientEmail(academyUser);
    }
    if (!to) {
      return res.status(400).send({ message: "EMAIL_ADDRESS_MISSING" });
    }
    await sendTestEmailToAddress(req.params.academyId, to);
    return res.status(200).send({ sent: true });
  } catch (err) {
    const code = err.message;
    if (
      [
        "EMAIL_NOTIFY_DISABLED",
        "EMAIL_SMTP_NOT_CONFIGURED",
        "EMAIL_ADDRESS_MISSING",
        "ACADEMY_NOT_FOUND",
      ].includes(code)
    ) {
      const status = code === "ACADEMY_NOT_FOUND" ? 404 : 400;
      return res.status(status).send({ message: code });
    }
    logger.error(err.message);
    return res.status(500).send({ message: "EMAIL_SEND_FAILED" });
  }
};

/**
 * @memberof APIs.AcademyAPI
 * @function UAcademyAiEnabled API
 * @description 아카데미 AI 기능 활성화/비활성화 API
 * @version 1.0.0
 *
 * @param {Object} req
 *
 * @param {"PUT"} req.method
 * @param {"/academies/:academyId/ai"} req.url
 *
 * @param {Object} req.params
 * @param {string} req.params.academyId
 *
 * @param {Object} req.user - "owner"
 *
 * @param {Object} req.body
 * @param {boolean} req.body.aiEnabled
 *
 * @param {Object} res
 * @param {TAcademy} res.academy - updated academy
 */
export const updateAiEnabled = async (req, res) => {
  try {
    /* find document */
    const academy = await Academy.findOne({
      academyId: req.params.academyId,
    });
    if (!academy)
      return res.status(404).send({ message: __NOT_FOUND("academy") });

    const owner = req.user?.auth === "owner";
    const applied = applyAcademyAiFlags(academy, req.body, { owner });
    if (applied.status) {
      return res.status(applied.status).send({ message: applied.message });
    }
    if (applied.eventOnly) {
      await academy.save();
      return res.status(200).send({ academy });
    }
    const plans = normalizePlans(academy);
    plans.ctrl.enabled = !!academy.aiEnabled;
    writePlansToAcademy(academy, plans);
    academy.aiEnabled = plans.ctrl.enabled;
    await academy.save();

    return res.status(200).send({ academy });
  } catch (err) {
    logger.error(err.message);
    return res.status(500).send({ message: "서버 오류가 발생했습니다." });
  }
};

/**
 * @memberof APIs.AcademyAPI
 * @function UAcademyAiApiKey API
 * @description 아카데미 AI API 키 설정 API
 * @version 1.0.0
 *
 * @param {Object} req
 *
 * @param {"PUT"} req.method
 * @param {"/academies/:academyId/ai/apikey"} req.url
 *
 * @param {Object} req.params
 * @param {string} req.params.academyId
 *
 * @param {Object} req.user - "owner"
 *
 * @param {Object} req.body
 * @param {string} [req.body.apiKey] - 새 키. 빈 문자열이면 삭제
 * @param {boolean} [req.body.clear] - true면 저장된 키를 $unset
 * @param {string} [req.body.aiModel]
 * @param {string} [req.body.aiProvider] - openai | anthropic | gemini(테스트용)
 *
 * @param {Object} res
 * @param {boolean} res.success
 */
/**
 * API 키를 앞·뒤 일부만 남기고 마스킹 (전체 키는 반환하지 않음)
 * @param {string} apiKey
 * @returns {string|null}
 */
const maskApiKey = (apiKey) => {
  if (!apiKey || typeof apiKey !== "string") return null;
  const key = apiKey.trim();
  if (key.length < 8) return "••••••••";
  const head = key.slice(0, 4);
  const tail = key.slice(-4);
  return `${head}${"•".repeat(Math.min(12, key.length - 8))}${tail}`;
};

/**
 * API 키로 모델 목록을 조회하고, 저장된 모델이 없으면/불가하면 사용 가능 모델로 맞춘다.
 * @returns {{ models: Array, aiModel: string, modelAdjusted: boolean }}
 */
const syncModelsForAcademy = async (academy, apiKey) => {
  const provider = resolveProvider(academy.aiProvider);
  let models = [];
  let aiModel = academy.aiModel || resolveModel(provider);
  let modelAdjusted = false;

  try {
    models = await listProviderModels({ provider, apiKey });
    const preferred = pickPreferredModel(models, aiModel);
    if (preferred && preferred !== academy.aiModel) {
      academy.aiModel = preferred;
      await academy.save();
      aiModel = preferred;
      modelAdjusted = true;
    } else if (!academy.aiModel && preferred) {
      academy.aiModel = preferred;
      await academy.save();
      aiModel = preferred;
      modelAdjusted = true;
    } else {
      aiModel = academy.aiModel || preferred || resolveModel(provider);
    }
  } catch (err) {
    logger.error(err.message);
  }

  return { models, aiModel, modelAdjusted };
};

export const updateAiApiKey = async (req, res) => {
  try {
    if (!canManageAcademySettings(req, req.params.academyId)) {
      return res.status(403).send({ message: PERMISSION_DENIED });
    }

    /* find document */
    const academy = await Academy.findOne({
      academyId: req.params.academyId,
    });
    if (!academy)
      return res.status(404).send({ message: __NOT_FOUND("academy") });

    /* set apiKey, model and provider */
    const clearKey = req.body.clear === true || req.body.apiKey === "";
    if (clearKey) {
      // 자체 키를 지우면 소유자 기본 모델로 돌아간다.
      await Academy.updateOne(
        { academyId: req.params.academyId },
        { $unset: { aiApiKey: 1 }, $set: { aiKeySource: "platform" } }
      );
      return res.status(200).send({
        success: true,
        hasApiKey: false,
        aiKeySource: "platform",
        apiKeyHint: null,
        aiProvider: resolveProvider(academy.aiProvider),
        aiModel:
          academy.aiModel ||
          resolveModel(resolveProvider(academy.aiProvider)),
        models: [],
        modelAdjusted: false,
      });
    }

    if (typeof req.body.apiKey !== "string" || !req.body.apiKey.trim()) {
      return res.status(400).send({ message: FIELD_REQUIRED("apiKey") });
    }

    academy.aiApiKey = req.body.apiKey.trim();
    // 자체 키를 저장하면 그 키로 호출한다.
    academy.aiKeySource = "academy";
    if (req.body.aiModel) {
      academy.aiModel = req.body.aiModel;
    }
    if (isValidProvider(req.body.aiProvider)) {
      academy.aiProvider = req.body.aiProvider;
    }
    await academy.save();

    const { models, aiModel, modelAdjusted } = await syncModelsForAcademy(
      academy,
      academy.aiApiKey
    );

    return res.status(200).send({
      success: true,
      aiKeySource: "academy",
      apiKeyHint: maskApiKey(req.body.apiKey),
      aiProvider: resolveProvider(academy.aiProvider),
      aiModel,
      models,
      modelAdjusted,
    });
  } catch (err) {
    logger.error(err.message);
    return res.status(500).send({ message: "서버 오류가 발생했습니다." });
  }
};

/**
 * @memberof APIs.AcademyAPI
 * @function RAcademyAiApiKey API
 * @description 아카데미 AI API 키 존재 여부 확인 API
 * @version 1.0.0
 *
 * @param {Object} req
 *
 * @param {"GET"} req.method
 * @param {"/academies/:academyId/ai/apikey"} req.url
 *
 * @param {Object} req.params
 * @param {string} req.params.academyId
 *
 * @param {Object} req.user - "owner"
 *
 * @param {Object} res
 * @param {boolean} res.hasApiKey - API 키 존재 여부
 * @param {string|null} res.apiKeyHint - 마스킹된 API 키 (예: AIza••••Kzuw)
 */
/**
 * @memberof APIs.AcademyAPI
 * @function UAcademyAiKeySource API
 * @description AI 키 선택: platform(소유자 기본 모델) | academy(자체 키)
 * @auth owner | admin (admin은 본인 아카데미만)
 *
 * @param {Object} req.body
 * @param {"platform"|"academy"} req.body.source
 *
 * @throws {}
 * | status | message          | description                       |
 * | :----- | :--------------- | :-------------------------------- |
 * | 400    | SOURCE_INVALID | if source is not platform/academy  |
 * | 400    | AI_API_KEY_NOT_SET | academy인데 자체 키가 없음  |
 */
export const updateAiKeySource = async (req, res) => {
  try {
    if (!canManageAcademySettings(req, req.params.academyId)) {
      return res.status(403).send({ message: PERMISSION_DENIED });
    }
    const { source } = req.body;
    if (!isValidAiKeySource(source)) {
      return res.status(400).send({ message: FIELD_INVALID("source") });
    }

    const academy = await Academy.findOne(
      { academyId: req.params.academyId },
      "+aiApiKey"
    );
    if (!academy)
      return res.status(404).send({ message: __NOT_FOUND("academy") });

    if (source === "academy" && !academy.aiApiKey) {
      return res.status(400).send({ message: "AI_API_KEY_NOT_SET" });
    }

    // 키는 건드리지 않고 선택만 바꾼다 (aiApiKey를 다시 저장하지 않도록 updateOne).
    await Academy.updateOne(
      { academyId: req.params.academyId },
      { $set: { aiKeySource: source } }
    );
    const platformAi = platformAvailabilityView(await getPlatformSettings()).ai;
    return res.status(200).send({ aiKeySource: source, platformAi });
  } catch (err) {
    logger.error(err.message);
    return res.status(500).send({ message: "서버 오류가 발생했습니다." });
  }
};

/**
 * @memberof APIs.AcademyAPI
 * @function UAcademyAiModel API
 * @description 아카데미 AI 모델 설정 API
 * @version 1.0.0
 */
export const updateAiModel = async (req, res) => {
  try {
    if (!canManageAcademySettings(req, req.params.academyId)) {
      return res.status(403).send({ message: PERMISSION_DENIED });
    }

    const academy = await Academy.findOne({
      academyId: req.params.academyId,
    });
    if (!academy)
      return res.status(404).send({ message: __NOT_FOUND("academy") });

    if (!req.body.aiModel) {
      return res.status(400).send({ message: FIELD_REQUIRED("aiModel") });
    }

    academy.aiModel = req.body.aiModel;
    await academy.save();

    return res.status(200).send({ success: true });
  } catch (err) {
    logger.error(err.message);
    return res.status(500).send({ message: "서버 오류가 발생했습니다." });
  }
};

/**
 * @memberof APIs.AcademyAPI
 * @function UAcademyAiUsageLimits API
 * @description 아카데미 사용자별 월 AI 토큰 한도 설정
 * @version 1.0.0
 * @auth owner | admin | manager (admin/manager는 본인 아카데미만)
 *
 * @param {Object} req.body
 * @param {boolean} req.body.enabled
 * @param {number} req.body.dailyUserAlts - 1인당 일일 Alt 한도 (1 Alt = 10,000 토큰)
 */
export const updateAiUsageLimits = async (req, res) => {
  try {
    if (
      (req.user.auth === "admin" || req.user.auth === "manager") &&
      req.user.academyId !== req.params.academyId
    ) {
      return res.status(403).send({ message: PERMISSION_DENIED });
    }

    const academy = await Academy.findOne({
      academyId: req.params.academyId,
    });
    if (!academy)
      return res.status(404).send({ message: __NOT_FOUND("academy") });

    const enabled = !!req.body.enabled;
    const rawAlts =
      req.body.dailyUserAlts ??
      (req.body.monthlyUserTokens != null
        ? Number(req.body.monthlyUserTokens) / TOKENS_PER_ALT
        : 0);
    const dailyUserAlts = Math.round(Math.max(0, Number(rawAlts) || 0) * 10000) / 10000;

    if (enabled && dailyUserAlts <= 0) {
      return res.status(400).send({
        message: FIELD_REQUIRED("dailyUserAlts"),
      });
    }

    academy.aiUsageLimits = {
      enabled,
      dailyUserAlts: enabled ? dailyUserAlts : dailyUserAlts || 0,
      monthlyUserTokens: 0,
    };
    await academy.save();

    return res.status(200).send({
      academy: {
        ...academy.toObject(),
        aiUsageLimits: academy.aiUsageLimits,
      },
    });
  } catch (err) {
    logger.error(err.message);
    return res.status(500).send({ message: "서버 오류가 발생했습니다." });
  }
};

/**
 * @memberof APIs.AcademyAPI
 * @function RAcademyPlans API
 * @auth owner | admin (admin는 본인 아카데미만)
 */
export const getPlans = async (req, res) => {
  try {
    if (
      req.user.auth === "admin" &&
      req.user.academyId !== req.params.academyId
    ) {
      return res.status(403).send({ message: PERMISSION_DENIED });
    }

    const academy = await Academy.findOne({
      academyId: req.params.academyId,
    });
    if (!academy)
      return res.status(404).send({ message: __NOT_FOUND("academy") });

    await persistCtrlUsageMonth(academy);

    let storageCategories = [];
    try {
      const refreshed = await refreshAcademyStorageUsage(academy);
      storageCategories = refreshed.categories;
    } catch (err) {
      logger.warn(`plans storage refresh failed: ${err.message}`);
    }

    const plans = normalizePlans(academy);
    const seats = await countActiveSeats(academy.academyId);
    const keyed = await Academy.findOne({ academyId: academy.academyId })
      .select("aiKeySource +aiApiKey")
      .lean();

    return res.status(200).send({
      plans,
      usage: {
        seats,
        storageBytes: plans.shift.usedBytes,
        storageCategories,
        tokens: plans.ctrl.usedTokens,
      },
      price: priceOf(plans),
      suggested: suggestedLimits({
        seats,
        bytes: plans.shift.usedBytes,
        tokens: plans.ctrl.usedTokens,
      }),
      academy: {
        aiKeySource: resolveAiKeySource(keyed),
        academyId: academy.academyId,
        academyName: academy.academyName,
        chatEnabled: academy.chatEnabled,
        boardEnabled: academy.boardEnabled,
        aiEnabled: academy.aiEnabled,
        sitePublishEnabled: academy.sitePublishEnabled,
        plans,
      },
    });
  } catch (err) {
    logger.error(err.message);
    return res.status(500).send({ message: "서버 오류가 발생했습니다." });
  }
};

/**
 * @memberof APIs.AcademyAPI
 * @function UAcademyPlans API
 * @auth owner
 */
export const updatePlans = async (req, res) => {
  try {
    const academy = await Academy.findOne({
      academyId: req.params.academyId,
    });
    if (!academy)
      return res.status(404).send({ message: __NOT_FOUND("academy") });

    const current = normalizePlans(academy);
    const patch = parsePlanPatch(req.body);
    const next = {
      alt: { ...current.alt, ...(patch.alt || {}) },
      shift: { ...current.shift, ...(patch.shift || {}) },
      ctrl: { ...current.ctrl, ...(patch.ctrl || {}) },
    };
    if (patch.ctrl?.resetUsage) {
      next.ctrl.usedTokens = 0;
    }
    delete next.ctrl.resetUsage;

    if (
      patch.shift &&
      ("storageLimitBytes" in patch.shift || "enabled" in patch.shift)
    ) {
      try {
        const { totalBytes } = await refreshAcademyStorageUsage(academy);
        next.shift.usedBytes = totalBytes;
        next.shift.usageSyncedAt =
          academy.plans?.shift?.usageSyncedAt || new Date();
      } catch (err) {
        logger.warn(`plans storage refresh on update failed: ${err.message}`);
      }
    }

    writePlansToAcademy(academy, next);
    await academy.save();

    const plans = normalizePlans(academy);
    return res.status(200).send({
      academy,
      plans,
      price: priceOf(plans),
    });
  } catch (err) {
    logger.error(err.message);
    return res.status(500).send({ message: "서버 오류가 발생했습니다." });
  }
};

export const checkAiApiKey = async (req, res) => {
  try {
    if (!canManageAcademySettings(req, req.params.academyId)) {
      return res.status(403).send({ message: PERMISSION_DENIED });
    }

    /* find document with apiKey */
    const academy = await Academy.findOne(
      { academyId: req.params.academyId },
      "+aiApiKey"
    );
    if (!academy)
      return res.status(404).send({ message: __NOT_FOUND("academy") });

    const aiProvider = resolveProvider(academy.aiProvider);
    const hasApiKey = !!academy.aiApiKey;
    const aiKeySource = resolveAiKeySource(academy);
    const platformAi = platformAvailabilityView(await getPlatformSettings()).ai;

    if (!hasApiKey) {
      return res.status(200).send({
        aiKeySource,
        platformAi,
        hasApiKey: false,
        apiKeyHint: null,
        aiProvider,
        aiModel: academy.aiModel || resolveModel(aiProvider),
        models: [],
        modelAdjusted: false,
      });
    }

    const { models, aiModel, modelAdjusted } = await syncModelsForAcademy(
      academy,
      academy.aiApiKey
    );

    return res.status(200).send({
      aiKeySource,
      platformAi,
      hasApiKey: true,
      apiKeyHint: maskApiKey(academy.aiApiKey),
      aiProvider,
      aiModel,
      models,
      modelAdjusted,
    });
  } catch (err) {
    logger.error(err.message);
    return res.status(500).send({ message: "서버 오류가 발생했습니다." });
  }
};

const Model = (title, academyId) => {
  switch (title) {
    case "schools":
      return School(academyId);
    case "users":
      return User(academyId);
    case "archives":
      return Archive(academyId);
    case "seasons":
      return Season(academyId);
    case "registrations":
      return Registration(academyId);
    case "syllabuses":
      return Syllabus(academyId);
    case "enrollments":
      return Enrollment(academyId);
    case "forms":
      return Form(academyId);
    case "notifications":
      return Notification(academyId);
    case "chatRooms":
      return ChatRoom(academyId);
    case "chatMessages":
      return ChatMessage(academyId);
    default:
      return undefined;
  }
};

/**
 * @memberof APIs.AcademyAPI
 * @typedef TModel
 * @prop {string} title - ex) "users", "schools", etc.
 */

/**
 * @memberof APIs.AcademyAPI
 * @function CAcademyBackup API
 * @description 아카데미 백업 생성 API; 특정 모델의 아카데미 도큐먼트를 전체 조회하여 s3에 업로드한다
 * @version 2.0.0
 *
 * @param {Object} req
 *
 * @param {"POST"} req.method
 * @param {"/academies/:academyId/backup"} req.url
 *
 * @param {Object} req.params
 * @param {string} req.params.academyId
 *
 * @param {Object} req.user - "owner" || "admin"
 *
 * @param {Object} req.body
 * @param {TModel[]} req.body.models
 *
 * @param {Object} res
 * @param {string[]} res.logs
 *
 */
export const createBackup = async (req, res) => {
  try {
    if (!canManageAcademySettings(req, req.params.academyId)) {
      return res.status(403).send({ message: PERMISSION_DENIED });
    }

    if (!("models" in req.body)) {
      return res.status(400).send({ message: FIELD_REQUIRED("models") });
    }
    for (let model of req.body.models) {
      if (!("title" in model)) {
        return res.status(400).send({ message: FIELD_REQUIRED("title") });
      }
    }

    const logs = [];
    const title = format(Date.now(), "yyyy-MM-dd_HH:mm:ss.SSS");
    logs.push(`┌ [Backup] ${req.params.academyId}/backup/${title}`);
    logs.push(`├ requested by ${req.user.userId}(${req.params.academyId})`);

    const startTime = new Date().getTime();
    for (let model of req.body.models) {
      try {
        logs.push(`│┌ backup ${model.title}...`);
        const subStartTime = new Date().getTime();

        const cursor = Model(model.title, req.params.academyId)
          ?.find()
          .batchSize(1000)
          .cursor();
        if (!cursor) continue;

        const docs = [];
        let idx = 1;
        let subIdx = 1;
        for await (const doc of cursor) {
          docs.push(JSON.stringify(doc, null, "\t"));
          if (subIdx === 1000) {
            logs.push(`│├ reading ${model.title}... ${idx}`);
            subIdx = 0;
          }
          idx += 1;
          subIdx += 1;
        }
        if (subIdx > 0) {
          logs.push(`│├ reading ${model.title}... ${idx - 1}`);
        }

        logs.push(`│├ writing ${model.title}...`);
        const data = "[" + _.join(docs, ",\n") + "]";
        await fileS3
          .upload({
            Bucket: fileBucket,
            Key: `${req.params.academyId}/backup/${title}/${model.title}.json`,
            Body: data,
            ContentType: "application/json",
          })
          .promise();

        const subEndTime = new Date().getTime();
        logs.push(
          `│└ backup ${model.title} is done(${subEndTime - subStartTime}ms)`
        );
      } catch (err) {
        logs.push(`│└ backup ${model.title} is failed: ${err.message}`);
      }
    }
    const endTime = new Date().getTime();
    logs.push(
      `└ [Backup] ${req.params.academyId}/backup/${title} is done(${
        endTime - startTime
      }ms)`
    );

    await fileS3
      .upload({
        Bucket: fileBucket,
        Key: `${req.params.academyId}/backup/${title}/log.txt`,
        Body: _.join(logs, `\n`),
        ContentType: "application/json",
      })
      .promise();

    return res.status(200).send({ logs });
  } catch (err) {
    logger.error(err.message);
    return res.status(500).send({ message: "서버 오류가 발생했습니다." });
  }
};

/**
 * @memberof APIs.AcademyAPI
 * @function URestoreAcademy API
 * @description 아카데미 복구 API; 특정 모델의 아카데미 도큐먼트를 모두 교체한다
 * @version 2.0.0
 *
 * @param {Object} req
 *
 * @param {"PUT"} req.method
 * @param {"/academies/:academyId/restore"} req.url
 *
 * @param {Object} req.params
 * @param {string} req.params.academyId
 *
 * @param {Object} req.user - "owner" || "admin"
 *
 * @param {Object} req.body
 * @param {string} req.body.model - ex) "users", "schools", ...
 * @param {Object[]} req.body.documents
 *
 * @param {Object} res
 *
 */
export const restoreBackup = async (req, res) => {
  try {
    if (!canManageAcademySettings(req, req.params.academyId)) {
      return res.status(403).send({ message: PERMISSION_DENIED });
    }

    for (let field of ["model", "documents"]) {
      if (!(field in req.body)) {
        return res.status(400).send({ message: FIELD_REQUIRED(field) });
      }
    }
    if (!Array.isArray(req.body.documents)) {
      return res.status(400).send({ message: FIELD_INVALID("documents") });
    }

    const RestoreModel = Model(req.body.model, req.params.academyId);
    if (!RestoreModel) {
      return res.status(400).send({ message: FIELD_INVALID("model") });
    }

    await RestoreModel.deleteMany({});
    if (req.body.model === "archives" || req.body.model === "enrollments") {
      await Promise.all(
        req.body.documents.map((_doc) => {
          const doc = new RestoreModel(_doc);
          return doc.save();
        })
      );
    } else {
      await RestoreModel.insertMany(req.body.documents);
    }

    return res.status(200).send({});
  } catch (err) {
    logger.error(err.message);
    return res.status(500).send({ message: "서버 오류가 발생했습니다." });
  }
};

/**
 * @memberof APIs.AcademyAPI
 * @typedef TBackup
 * @prop {string} backupTitle - ex) 20231232-12303
 * @prop {string} key - ex) "{{bucket}}/{{academyId}}/backup/{{backupTitle}}"
 *
 */

/**
 * @memberof APIs.AcademyAPI
 * @typedef TBackupData
 * @prop {string} title - ex) users.json
 * @prop {string} key - ex) "{{bucket}}/{{academyId}}/backup/{{backupTitle}}/{{title}}"
 * @prop {number} size
 * @prop {Date} lastModified
 */

/**
 * @memberof APIs.AcademyAPI
 * @function RAcademyBackupList API
 * @description 아카데미 백업 목록 조회 API; s3에 업로드된 백업 목록을 조회한다
 * @version 2.0.0
 *
 * @param {Object} req
 *
 * @param {"GET"} req.method
 * @param {"/academies/:academyId/backup"} req.url
 *
 * @param {Object} req.params
 * @param {string} req.params.academyId
 *
 * @param {Object} req.user - "owner" || "admin"
 *
 * @param {Object} res
 * @param {TBackup[]} res.backupList
 */

/**
 * @memberof APIs.AcademyAPI
 * @function RAcademyBackup API
 * @description 아카데미 백업 조회 API
 * @version 2.0.0
 *
 * @param {Object} req
 *
 * @param {"GET"} req.method
 * @param {"/academies/:academyId/backup"} req.url
 *
 * @param {Object} req.params
 * @param {string} req.params.academyId
 *
 * @param {Object} req.query
 * @param {string} req.query.title - backup title ex) "202312-232"
 *
 * @param {Object} req.user - "owner" || "admin"
 *
 * @param {Object} res
 * @param {TBackupData[]} res.backup
 *
 */
export const findBackup = async (req, res) => {
  try {
    if (!canManageAcademySettings(req, req.params.academyId)) {
      return res.status(403).send({ message: PERMISSION_DENIED });
    }

    /* RAcademyBackupList */
    if (!("title" in req.query)) {
      const backupList = [];

      const data = [];
      let token = undefined;
      do {
        const _data = await fileS3
          .listObjectsV2({
            Bucket: fileBucket,
            Prefix: `${req.params.academyId}/backup/`,
            ContinuationToken: token,
            Delimiter: "/",
          })
          .promise();
        data.push(..._data.CommonPrefixes);
        token = _data.NextContinuationToken;
      } while (token);

      for (let content of data) {
        backupList.push({
          title: content.Prefix.split("/")[2],
          key: content.Prefix,
        });
      }
      return res.status(200).send({ backupList });
    }

    /* RAcademyBackup */
    const backup = [];

    const data = await fileS3
      .listObjectsV2({
        Bucket: fileBucket,
        Prefix: `${req.params.academyId}/backup/${req.query.title}/`,
      })
      .promise();

    for (let content of data?.Contents) {
      const keys = content.Key.split("/");
      if (keys.length === 4 && keys[3] !== "") {
        backup.push({
          title: keys[3],
          size: content.Size,
          key: content.Key,
          lastModified: content.LastModified,
        });
      }
    }
    return res.status(200).send({ backup });
  } catch (err) {
    logger.error(err.message);
    return res.status(500).send({ message: "서버 오류가 발생했습니다." });
  }
};

/**
 * @memberof APIs.AcademyAPI
 * @function DAcademyBackup API
 * @description 아카데미 백업 삭제 API
 * @version 2.0.0
 *
 * @param {Object} req
 *
 * @param {"DELETE"} req.method
 * @param {"/academies/:academyId/backup"} req.url
 *
 * @param {Object} req.params
 * @param {string} req.params.academyId
 *
 * @param {Object} req.query
 * @param {string} req.query.title - backup title ex) "202312-232"
 *
 * @param {Object} req.user - "owner" || "admin"
 *
 * @param {Object} res
 *
 */
export const removeBackup = async (req, res) => {
  try {
    if (!canManageAcademySettings(req, req.params.academyId)) {
      return res.status(403).send({ message: PERMISSION_DENIED });
    }

    if (!("title" in req.query)) {
      return res.status(400).send({ message: FIELD_REQUIRED("title") });
    }

    const data = await fileS3
      .listObjectsV2({
        Bucket: fileBucket,
        Prefix: `${req.params.academyId}/backup/${req.query.title}/`,
      })
      .promise();

    const keys = data.Contents.map((content) => {
      return { Key: content.Key };
    });
    await fileS3
      .deleteObjects({
        Bucket: fileBucket,
        Delete: { Objects: keys },
      })
      .promise();

    return res.status(200).send({});
  } catch (err) {
    logger.error(err.message);
    return res.status(500).send({ message: "서버 오류가 발생했습니다." });
  }
};

/**
 * @memberof APIs.AcademyAPI
 * @function RAcademyDocuments API
 * @description 아카데미 데이터 목록 조회 API
 * @version 2.0.0
 *
 * @param {Object} req
 *
 * @param {"GET"} req.method
 * @param {"/academies/:academyId/:docType"} req.url
 *
 * @param {Object} req.params
 * @param {string} req.params.academyId
 * @param {string} req.params.docType - ex) "schools", "seasons", etc.
 *
 * @param {Object} req.query - 자유롭게 요청 가능
 *
 * @param {Object} req.user - "owner" || "admin"
 *
 * @param {Object[]} res.documents
 *
 *
 */

/**
 * @memberof APIs.AcademyAPI
 * @function RAcademyDocument API
 * @description 아카데미 데이터 조회 API
 * @version 2.0.0
 *
 * @param {Object} req
 *
 * @param {"GET"} req.method
 * @param {"/academies/:academyId/:docType/:docId"} req.url
 *
 * @param {Object} req.params
 * @param {string} req.params.academyId
 * @param {string} req.params.docType - ex) "schools", "seasons", etc.
 * @param {string} req.params.docId - objectId of document
 *
 * @param {Object} req.user - "owner" || "admin"
 *
 * @param {Object} res.document
 *
 *
 */
export const findDocuments = async (req, res) => {
  try {
    if (!canManageAcademySettings(req, req.params.academyId)) {
      return res.status(403).send({ message: PERMISSION_DENIED });
    }

    const _Model = Model(req.params.docType, req.params.academyId);
    if (!_Model) {
      return res.status(400).send({ message: FIELD_INVALID("docType") });
    }

    /* RAcademyDocument */
    if (req.params.docId) {
      const document = await _Model.findById(req.params.docId);
      if (!document) {
        return res.status(404).send({
          message: __NOT_FOUND("document"),
        });
      }
      return res.status(200).send({ document });
    }

    /* RAcademyDocuments */
    const documents = await _Model.find(req.query);
    return res.status(200).send({ documents });
  } catch (err) {
    logger.error(err.message);
    return res.status(500).send({ message: "서버 오류가 발생했습니다." });
  }
};

/**
 * @memberof APIs.AcademyAPI
 * @function DAcademy API
 * @description 아카데미 삭제 API; 아카데미 DB의 모든 데이터를 삭제한다
 * @version 2.0.0
 *
 * @param {Object} req
 *
 * @param {"DELETE"} req.method
 * @param {"/academies/:academyId"} req.url
 *
 * @param {Object} req.params
 * @param {string} req.params.academyId
 *
 * @param {Object} req.user - "owner"
 *
 * @param {Object} res
 *
 */
export const remove = async (req, res) => {
  try {
    /* find academy */
    const academy = await Academy.findOne({ academyId: req.params.academyId });
    if (!academy)
      return res.status(404).send({ message: __NOT_FOUND("academy") });

    /* remove */
    await academy.remove();

    /* delete db */
    await deleteConnection(req.params.academyId);
    return res.status(200).send({});
  } catch (err) {
    logger.error(err.message);
    return res.status(500).send({ message: "서버 오류가 발생했습니다." });
  }
};
