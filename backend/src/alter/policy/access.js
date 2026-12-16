/**
 * Single Alter access check. Chat and agent keep the previous
 * assertSeasonAiAccess rules. Schedule create/update adds academy AI off → 403.
 */

import { Academy } from "../../models/Academy.js";
import { loadAcademyForAi } from "../../services/aiCredentials.js";
import { Registration, School, Season } from "../../models/index.js";
import { assertCtrlEnabled } from "../../services/entitlement.js";
import { assertAiUserQuota } from "../../services/aiUsageQuota.js";
import { AI_ERRORS } from "../../services/aiPromptPolicy.js";
import { isSchoolManager } from "../../utils/schoolManager.js";
import { FIELD_REQUIRED, __NOT_FOUND } from "../../messages/index.js";
import { AlterError } from "../core/errors.js";

const OBJECT_ID_RE = /^[a-f0-9]{24}$/i;

const invalidSeason = () =>
  new AlterError("INVALID_INPUT", 400, "학기 값이 올바르지 않습니다.");

/**
 * DB에서 읽은 ObjectId 인스턴스인지 본다. 드라이버 판에 따라 `_bsontype`이
 * "ObjectID"(bson 4)이기도 "ObjectId"(bson 5 이후)이기도 하다. 요청 본문(JSON)은
 * 함수를 실을 수 없으므로 toHexString까지 보면 모양만 흉내 낸 객체는 걸러진다.
 */
const isObjectIdInstance = (value) =>
  !!value &&
  typeof value === "object" &&
  String(value._bsontype || "").toLowerCase() === "objectid" &&
  typeof value.toHexString === "function";

/**
 * 학기 id는 문자열이나 ObjectId만 받는다. 객체·배열 같은 다른 모양은 조회에 넣지 않는다.
 * ObjectId(저장된 예약의 season 등)는 16진 문자열로 바꿔 돌려준다.
 */
export const normalizeSeasonId = (seasonId) => {
  if (seasonId == null || seasonId === "") return seasonId;
  if (typeof seasonId === "string") return seasonId;
  if (isObjectIdInstance(seasonId)) return seasonId.toHexString();
  throw invalidSeason();
};

/**
 * 실제 DB 조회 직전에 id 모양을 본다. 모양이 틀린 문자열이 조회에 들어가면
 * 캐스팅 오류가 서버 오류로 번진다. 조회 함수를 넣어 준 호출(테스트)은 임의의 id를 쓴다.
 */
const assertSeasonIdShape = (seasonId, deps = {}) => {
  if (deps.findSeason) return;
  if (!OBJECT_ID_RE.test(String(seasonId))) throw invalidSeason();
};

const hasSchoolSkillConfig = (school) =>
  !!(
    school?.aiConfig?.skills &&
    typeof school.aiConfig.skills === "object" &&
    Object.keys(school.aiConfig.skills).length > 0
  );

export const findAiPermissionException = (exceptions, user) => {
  const id = String(user?._id || "").trim();
  const login = String(user?.userId || "").trim();
  return (exceptions || []).find(
    (item) =>
      (id && String(item.user) === id) ||
      (login && String(item.userId) === login)
  );
};

/** 학교 AI 탭 설정이 학기 AI 권한보다 앞서는지(스킬 연결·역할 허용·예외 중 하나라도 있으면). manage_school_ai도 같이 쓴다. */
export const hasSchoolAiPermissionAuthority = (school) => {
  const perm = school?.aiConfig?.permission;
  return (
    hasSchoolSkillConfig(school) ||
    perm?.teacher === true ||
    perm?.student === true ||
    (perm?.exceptions || []).length > 0
  );
};

export const isScheduleTeacher = (_user, registration) =>
  registration?.role === "teacher";

const DM_OPT_IN_MESSAGE =
  "1:1 메시지 내용은 AI 제공자에게 전달됩니다. 예약마다 동의가 필요합니다.";

export const assertDmOptIn = (types, dmOptIn) => {
  const list = Array.isArray(types) ? types : [];
  if (list.includes("dm_received") && dmOptIn !== true) {
    throw new AlterError("DM_OPT_IN_REQUIRED", 400, DM_OPT_IN_MESSAGE);
  }
};

export const assertScheduleOwnership = (user, doc) => {
  if (!doc || String(doc.user) !== String(user?._id)) {
    throw new AlterError("NOT_FOUND", 404, "예약을 찾을 수 없습니다.");
  }
};

const loadAcademy = async (academyId, deps, fields) => {
  if (deps.findAcademy) return deps.findAcademy(academyId);
  const select = fields || "aiEnabled alterSchedulesEnabled alterEventTriggersEnabled";
  return Academy.findOne({ academyId }).select(select).lean();
};

export const assertEventTriggersEnabled = async (academyId, deps = {}) => {
  const academy = await loadAcademy(academyId, deps, "alterEventTriggersEnabled aiEnabled");
  if (!academy?.alterEventTriggersEnabled) {
    throw new AlterError(
      "EVENT_TRIGGERS_DISABLED",
      403,
      "이벤트 예약은 아카데미 설정에서 켜야 합니다."
    );
  }
  return academy;
};

/** 예약 실행(시간·이벤트)은 학원별 스위치가 켜져 있어야 한다. 기본은 꺼짐. */
export const assertSchedulesEnabled = async (academyId, deps = {}) => {
  const academy = await loadAcademy(academyId, deps, "alterSchedulesEnabled aiEnabled");
  if (academy?.alterSchedulesEnabled !== true) {
    throw new AlterError(
      "SCHEDULES_DISABLED",
      403,
      "예약 실행은 아카데미 설정에서 켜야 합니다."
    );
  }
  return academy;
};

const assertAcademyAiOn = async (academyId, deps = {}) => {
  const academy = await loadAcademy(academyId, deps, "aiEnabled alterEventTriggersEnabled");
  if (!academy?.aiEnabled) {
    throw new AlterError("AI_NOT_ENABLED", 403, "AI 기능이 활성화되지 않았습니다.");
  }
  return academy;
};

const chatRole = (user, school, registration) =>
  isSchoolManager(user, school?._id) ||
  user?.auth === "owner" ||
  registration?.role === "teacher"
    ? "teacher"
    : "student";

const resolveChatContext = async (academyId, user, seasonId, deps = {}) => {
  if (!seasonId) {
    throw new AlterError("INVALID_INPUT", 400, "학기가 필요합니다.");
  }
  assertSeasonIdShape(seasonId, deps);

  const academy = deps.findAcademy
    ? await deps.findAcademy(academyId)
    : await loadAcademyForAi(academyId);
  if (!academy) {
    throw new AlterError("NOT_FOUND", 404, "아카데미를 찾을 수 없습니다.");
  }
  if (!academy.aiEnabled) {
    throw new AlterError("AI_NOT_ENABLED", 403, "AI 기능이 활성화되지 않았습니다.");
  }
  assertCtrlEnabled(academy);
  if (deps.requireMcp && (academy.alterMcpEnabled !== true || academy.isActivated === false)) {
    throw new AlterError("AI_NOT_ENABLED", 403, "이 학원은 외부 AI 연결(MCP)을 켜지 않았습니다.");
  }
  if (!deps.skipApiKey && !academy.aiApiKey) {
    throw new AlterError("AI_API_KEY_NOT_SET", 400, "AI API 키가 설정되지 않았습니다.");
  }

  const season = deps.findSeason
    ? await deps.findSeason(seasonId)
    : await Season(academyId).findById(seasonId);
  if (!season) {
    throw new AlterError("SEASON_NOT_FOUND", 404, "학기를 찾을 수 없습니다.");
  }
  if (!season.aiSettings?.enabled) {
    throw new AlterError(
      "AI_NOT_ENABLED_FOR_SEASON",
      403,
      "이 학기에서 AI 기능이 활성화되지 않았습니다."
    );
  }

  let school = null;
  if (season.school) {
    school = deps.findSchool
      ? await deps.findSchool(season.school)
      : await School(academyId).findById(season.school);
    if (school && school.aiEnabled === false) {
      throw new AlterError("AI_NOT_ENABLED", 403, "AI 기능이 활성화되지 않았습니다.");
    }
  }

  const registration = deps.findRegistration
    ? await deps.findRegistration(seasonId, user._id)
    : await Registration(academyId).findOne({
        season: seasonId,
        user: user._id,
      });
  if (!registration) {
    throw new AlterError("NOT_FOUND", 404, "학기 등록을 찾을 수 없습니다.");
  }

  const useSchoolPerm = hasSchoolAiPermissionAuthority(school);
  const schoolPerm = school?.aiConfig?.permission;
  const seasonPerm = season.aiSettings?.permission;
  const role = chatRole(user, school, registration);
  // 학생은 Alter 대화 입구만, 학원 소유자가 학생 모드를 켜고 학교·학기 AI 권한에서 학생을 허용할 때 쓴다.
  // 다른 AI 기능(라이브러리, 양식 AI, MCP 등)은 allowStudent를 넘기지 않으므로 학생을 계속 막는다.
  if (role === "student" && !(deps.allowStudent === true && academy.alterStudentModeEnabled === true)) {
    throw new AlterError("PERMISSION_DENIED", 403, "권한이 없습니다.");
  }
  const exception = findAiPermissionException(schoolPerm?.exceptions, user);
  const hasPermission = exception
    ? !!exception.isAllowed
    : useSchoolPerm
      ? !!schoolPerm?.[role]
      : !!seasonPerm?.[role];

  if (!hasPermission) {
    throw new AlterError("PERMISSION_DENIED", 403, "권한이 없습니다.");
  }

  if (!deps.skipQuota) {
    await assertAiUserQuota(academyId, user, academy);
  }

  return {
    academy,
    season,
    school,
    registration,
    role,
    flags: {
      aiEnabled: true,
      seasonAi: true,
      schoolAi: !school || school.aiEnabled !== false,
      eventTriggers: !!academy.alterEventTriggersEnabled,
      studentMode: academy.alterStudentModeEnabled === true,
    },
    config: {
      permission: useSchoolPerm ? schoolPerm || {} : seasonPerm || {},
    },
  };
};

const resolveScheduleContext = async (academyId, user, seasonId, options) => {
  const deps = options.deps || {};
  let season = null;
  let registration = null;
  if (options.requireRole !== false) {
    if (!seasonId) {
      throw new AlterError("INVALID_INPUT", 400, "학기가 필요합니다.");
    }
    assertSeasonIdShape(seasonId, deps);
    season = deps.findSeason
      ? await deps.findSeason(seasonId)
      : await Season(academyId).findById(seasonId).select("school");
    if (!season) {
      throw new AlterError("SEASON_NOT_FOUND", 404, "학기를 찾을 수 없습니다.");
    }
    registration = deps.findRegistration
      ? await deps.findRegistration(seasonId, user._id)
      : await Registration(academyId).findOne({
          season: seasonId,
          user: user._id,
        });
    if (!isScheduleTeacher(user, registration)) {
      throw new AlterError(
        "PERMISSION_DENIED",
        403,
        "예약 실행은 선생님만 사용할 수 있습니다."
      );
    }
  }
  if (options.owned) assertScheduleOwnership(user, options.owned);
  if (options.requireSchedules) {
    await assertSchedulesEnabled(academyId, deps);
  }
  if (options.requireEventTriggers) {
    await assertEventTriggersEnabled(academyId, deps);
  }
  let academy = null;
  if (options.requireAi) {
    academy = await assertAcademyAiOn(academyId, deps);
  }
  if (options.dm) assertDmOptIn(options.dm.types, options.dm.dmOptIn);
  const role = registration
    ? isScheduleTeacher(user, registration)
      ? "teacher"
      : "student"
    : "";
  return {
    academy,
    season,
    school: season?.school ? { _id: season.school } : null,
    registration,
    role,
    flags: {
      aiEnabled: academy ? !!academy.aiEnabled : undefined,
      eventTriggers: academy ? !!academy.alterEventTriggersEnabled : undefined,
    },
    config: {},
  };
};

const resolveLoadedEventContext = (user, seasonId, options) => {
  const loaded = options.loaded || {};
  const actor = user || loaded.user;
  const registration = loaded.registration;
  const academy = loaded.academy;
  if (registration?.role && registration.role !== "teacher") {
    const elevated =
      actor?.auth === "owner" ||
      isSchoolManager(actor, loaded.school?._id || loaded.school);
    if (!elevated) {
      throw new AlterError("PERMISSION_DENIED", 403, "권한이 없습니다.");
    }
  }
  if (academy && academy.aiEnabled === false) {
    throw new AlterError("AI_NOT_ENABLED", 403, "AI 기능이 활성화되지 않았습니다.");
  }
  if (options.dm) assertDmOptIn(options.dm.types, options.dm.dmOptIn);
  return {
    academy: academy || null,
    school: loaded.school || null,
    season: loaded.season || (seasonId ? { _id: seasonId } : null),
    registration: registration || null,
    role:
      registration?.role === "teacher" || actor?.auth === "owner" ? "teacher" : registration?.role || "",
    flags: {
      aiEnabled: academy ? academy.aiEnabled !== false : true,
      eventTriggers: academy ? !!academy.alterEventTriggersEnabled : undefined,
      dmOptIn: loaded.dmOptIn === true,
    },
    config: {},
  };
};

/**
 * Real eval reads the academy provider settings here so the eval runner
 * does not import models. The key stays out of logs in the caller.
 */
export const loadAcademyProviderSettings = async (academyId) => {
  // 소유자 기본 모델/자체 키 중 실제로 쓰는 값을 돌려준다.
  const row = await loadAcademyForAi(academyId);
  if (!row) return null;
  return {
    aiApiKey: String(row.aiApiKey || ""),
    aiProvider: row.aiProvider || "",
    aiModel: row.aiModel || "",
  };
};

/**
 * @param {string} academyId
 * @param {object} user
 * @param {string} [seasonId]
 * @param {{ runner?: "chat"|"agent"|"schedule"|"event", deps?: object, loaded?: object, requireRole?: boolean, requireAi?: boolean, requireSchedules?: boolean, requireEventTriggers?: boolean, owned?: object, dm?: { types?: string[], dmOptIn?: boolean }, skipQuota?: boolean }} [options]
 */
export const resolveAlterContext = async (academyId, user, rawSeasonId, options = {}) => {
  const seasonId = normalizeSeasonId(rawSeasonId);
  const runner = options.runner || "chat";
  if (runner === "event" && options.loaded) {
    return resolveLoadedEventContext(user, seasonId, options);
  }
  if (runner === "schedule") {
    return resolveScheduleContext(academyId, user, seasonId, options);
  }
  return resolveChatContext(academyId, user, seasonId, {
    ...(options.deps || {}),
    skipQuota: options.skipQuota,
    allowStudent: options.allowStudent === true,
  });
};

/**
 * 외부 AI 클라이언트(MCP)와 개인 접근 토큰 관리. 채팅과 같은 학기·학교·역할·권한 검사를 하고,
 * 학원 MCP 스위치를 더 본다. 모델을 부르지 않으므로 AI 키와 할당량은 보지 않는다.
 */
export const resolveMcpAccess = async (academyId, user, rawSeasonId, deps = {}) => {
  const seasonId = normalizeSeasonId(rawSeasonId);
  if (!seasonId || !OBJECT_ID_RE.test(String(seasonId))) throw invalidSeason();
  return resolveChatContext(academyId, user, seasonId, {
    ...deps,
    requireMcp: true,
    skipApiKey: true,
    skipQuota: true,
  });
};

/**
 * 사용자 정의 스킬 관리 권한. 학교는 학기로 정한다.
 * 그 학교 관리자이거나 이 학기 교사 등록이 있어야 한다. 모델을 부르지 않으므로
 * AI 키·학기 AI 설정·할당량은 보지 않는다(학원 Alter 꺼짐은 라우터가 막는다).
 */
export const resolveCustomSkillAccess = async (academyId, user, rawSeasonId, deps = {}) => {
  const seasonId = normalizeSeasonId(rawSeasonId);
  if (!seasonId) throw new AlterError("INVALID_INPUT", 400, "학기가 필요합니다.");
  if (!OBJECT_ID_RE.test(String(seasonId))) throw invalidSeason();
  const season = deps.findSeason
    ? await deps.findSeason(seasonId)
    : await Season(academyId).findById(seasonId).select("school").lean();
  if (!season) throw new AlterError("SEASON_NOT_FOUND", 404, "학기를 찾을 수 없습니다.");
  const schoolId = season.school;
  const denied = new AlterError("PERMISSION_DENIED", 403, "이 스킬을 다룰 권한이 없습니다.");
  if (!schoolId) throw denied;
  if (isSchoolManager(user, schoolId)) return { schoolId, isStaff: true };
  const registration = deps.findRegistration
    ? await deps.findRegistration(season._id, user?._id)
    : await Registration(academyId)
        .findOne({ season: season._id, user: user?._id, role: "teacher" })
        .select("role season")
        .lean();
  if (registration?.role !== "teacher" || String(registration.season) !== String(season._id)) {
    throw denied;
  }
  return { schoolId, isStaff: false };
};

/**
 * Admin guidelines template. Same gates as the previous controller block.
 * Returns an error object so the controller can respond before the fallback catch.
 */
export const loadGuidelinesTemplateContext = async (academyId, user, rawSeasonId) => {
  let seasonId;
  try {
    seasonId = normalizeSeasonId(rawSeasonId);
  } catch (err) {
    return { error: { status: 400, message: err.message } };
  }
  if (!seasonId) {
    return { error: { status: 400, message: FIELD_REQUIRED("season") } };
  }
  const academy = await loadAcademyForAi(academyId);
  if (!academy) {
    return { error: { status: 404, message: __NOT_FOUND("academy") } };
  }
  if (!academy.aiEnabled) {
    return { error: { status: 403, message: AI_ERRORS.NOT_ENABLED } };
  }
  try {
    assertCtrlEnabled(academy);
  } catch (planErr) {
    return {
      error: { status: planErr.status || 403, message: planErr.code || planErr.message },
    };
  }
  if (!academy.aiApiKey) {
    return { error: { status: 400, message: AI_ERRORS.API_KEY_NOT_SET } };
  }
  const season = OBJECT_ID_RE.test(String(seasonId))
    ? await Season(academyId).findById(seasonId)
    : null;
  if (!season) {
    return { error: { status: 404, message: __NOT_FOUND("season") } };
  }
  let school = null;
  let schoolName = "";
  if (season.school) {
    school = await School(academyId).findById(season.school);
    if (school && school.aiEnabled === false) {
      return { error: { status: 403, message: AI_ERRORS.NOT_ENABLED } };
    }
    schoolName = school?.schoolName || "";
  }
  try {
    await assertAiUserQuota(academyId, user, academy);
  } catch (quotaErr) {
    return {
      error: { status: quotaErr.status || 403, message: quotaErr.code || quotaErr.message },
    };
  }
  return { academy, season, school, schoolName };
};
