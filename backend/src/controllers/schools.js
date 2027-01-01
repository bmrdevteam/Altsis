/**
 * SchoolAPI namespace
 * @namespace APIs.SchoolAPI
 * @see TSchool in {@link Models.School}
 */

/**
 * @typedef {import('../models/School.js').TSchool} TSchool
 * @typedef {import('../models/School.js').TFormArchiveItem} TFormArchiveItem
 * @typedef {import('../models/School.js').TLink} TLink
 */

import { removeKeptEvaluations } from "../services/keptEvaluation.js";
import { checkStarter, runStarter } from "../services/academyStarter.js";
import { isMaxBytes } from "../services/archiveFieldLimit.js";
import { removeArchiveHistory } from "../services/archiveHistory.js";
import { findStarterPackFor } from "../services/templates.js";
import { isStudentAiClosed } from "../services/aiCredentials.js";
import { getPlatformSettings } from "../services/platformSettings.js";
import { isSchoolAiOn, newSchoolAi, schoolAiSwitch, schoolsAiOn, withSchoolAi } from "../services/schoolAi.js";
import { aiRoleWithoutSeason } from "../services/schoolRole.js";
import { schoolForViewer } from "../services/schoolView.js";
import { normalizeSchoolLinks } from "../services/schoolLinks.js";
import { parentCoursesOpen } from "../services/parentAccess.js";
import { syncParentAccountFlags } from "../services/parentAccounts.js";
import { logger } from "../log/logger.js";
import _ from "lodash";
import {
  Academy,
  Archive,
  Enrollment,
  Registration,
  School,
  Season,
  Syllabus,
  User,
} from "../models/index.js";
import { normalizePlans } from "../services/entitlement.js";
import { withKeptFlags } from "../utils/archiveKeptFromAi.js";
import { nextRetention } from "../utils/aiChatRetention.js";
import { retentionInfo } from "../services/aiChatRetention.js";
import { timeZoneField } from "../utils/schoolTime.js";
import { normalizeGuidelines } from "../services/aiPromptPolicy.js";
import {
  assertSchoolOfficialLibraryIds,
  createLibraryItemDoc,
  deleteLibraryItemDoc,
  listLibraryItems,
  updateLibraryItemDoc,
} from "../services/aiLibrary.js";
import { libraryFileUrl, receiveLibraryUpload } from "../services/aiLibraryFiles.js";
import { parseDashboardQuery } from "../services/schoolDashboard.js";
import { buildSchoolDashboard } from "../services/schoolDashboardStats.js";
import {
  FIELD_INVALID,
  FIELD_IN_USE,
  FIELD_REQUIRED,
  FORM_LABEL_DUPLICATED,
  FORM_LABEL_IN_TRASH,
  __NOT_FOUND,
} from "../messages/index.js";
import { validate } from "../utils/validate.js";
import { FORM_ARCHIVE_PURGING, purgeArchiveForm } from "../services/archiveFormPurge.js";
import { sanitizeGoalDisplay } from "../constants/defaultGoalDisplay.js";
import { bodyOf, fail, sentence } from "../messages/sentences.js";

const VALID_SKILL_IDS = [
  "chat",
  "syllabus-draft",
  "evaluation-draft",
  "archive-draft",
  "document-draft",
  "document-review",
  "form-response-draft",
  "activity-draft",
  "form-draft",
  "deck-draft",
  "sheet-draft",
  "site-draft",
  "assessment-grade",
  "search",
  "agent",
];
const LEGACY_SKILL_IDS = { "syllabus-review": "syllabus-draft" };
const MAX_LIBRARY_ITEMS_PER_SKILL = 20;

const defaultAiConfig = () => ({
  permission: { teacher: false, student: false, exceptions: [] },
  skills: {},
});

const sanitizeAiPermissionExceptions = (raw) => {
  if (!Array.isArray(raw)) return null;
  const seen = new Set();
  const out = [];
  for (const item of raw) {
    const user = String(item?.user || "").trim();
    const userId = String(item?.userId || "").trim();
    const userName = String(item?.userName || "").trim();
    if (!user && !userId) continue;
    const key = user || userId;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ user, userId, userName, isAllowed: !!item?.isAllowed });
  }
  return out;
};

const migrateLegacySkillIds = (aiConfig) => {
  if (!aiConfig?.skills || typeof aiConfig.skills !== "object") return false;
  let changed = false;
  for (const [legacy, next] of Object.entries(LEGACY_SKILL_IDS)) {
    if (!aiConfig.skills[legacy]) continue;
    if (!aiConfig.skills[next]) {
      aiConfig.skills[next] = aiConfig.skills[legacy];
    } else {
      const legacyIds = Array.isArray(aiConfig.skills[legacy].libraryItemIds)
        ? aiConfig.skills[legacy].libraryItemIds.map(String)
        : [];
      const nextIds = Array.isArray(aiConfig.skills[next].libraryItemIds)
        ? aiConfig.skills[next].libraryItemIds.map(String)
        : [];
      aiConfig.skills[next].libraryItemIds = [
        ...new Set([...nextIds, ...legacyIds]),
      ].slice(0, MAX_LIBRARY_ITEMS_PER_SKILL);
    }
    delete aiConfig.skills[legacy];
    changed = true;
  }
  return changed;
};

const ensureAiConfig = (school) => {
  if (!school.aiConfig) {
    school.aiConfig = defaultAiConfig();
  }
  if (!school.aiConfig.permission) {
    school.aiConfig.permission = { teacher: false, student: false, exceptions: [] };
  }
  if (!Array.isArray(school.aiConfig.permission.exceptions)) {
    school.aiConfig.permission.exceptions = [];
  }
  if (!school.aiConfig.skills || typeof school.aiConfig.skills !== "object") {
    school.aiConfig.skills = {};
  }
  if (migrateLegacySkillIds(school.aiConfig)) {
    school.markModified("aiConfig");
  }
  return school.aiConfig;
};

const ensureSkillSlot = (aiConfig, skillId) => {
  if (!aiConfig.skills[skillId]) {
    aiConfig.skills[skillId] = {
      instructions: "",
      libraryItemIds: [],
    };
  }
  if (!Array.isArray(aiConfig.skills[skillId].libraryItemIds)) {
    aiConfig.skills[skillId].libraryItemIds = [];
  }
  return aiConfig.skills[skillId];
};

const normalizeSkillConfig = async (academyId, schoolId, skillId, raw = {}) => {
  const instructions = normalizeGuidelines(raw.instructions || "");
  const libraryItemIds = Array.isArray(raw.libraryItemIds)
    ? [
        ...new Set(
          raw.libraryItemIds
            .map((id) => String(id || "").trim())
            .filter(Boolean)
        ),
      ].slice(0, MAX_LIBRARY_ITEMS_PER_SKILL)
    : [];

  if (libraryItemIds.length > 0) {
    await assertSchoolOfficialLibraryIds(academyId, schoolId, libraryItemIds);
  }

  return { instructions, libraryItemIds };
};

/**
 * @memberof APIs.SchoolAPI
 * @function *common
 *
 * @param {Object} req
 * @param {Object} res
 *
 * @throws {}
 * | status | message          | description                       |
 * | :----- | :--------------- | :-------------------------------- |
 * | 404    | SCHOOL_NOT_FOUND | if school is not found  |
 */

/**
 * @memberof APIs.SchoolAPI
 * @function CSchool API
 * @description 학교 생성 API
 * @version 2.0.0
 *
 * @param {Object} req
 *
 * @param {"POST"} req.method
 * @param {"/schools"} req.url
 *
 * @param {Object} req.user - "admin"
 *
 * @param {Object} req.body
 * @param {string} req.body.schoolId
 * @param {string} req.body.schoolName
 * @param {Object} [req.body.starter] - 시작 양식(#2808): { template, parts?, season: { year, term } }. 내 학원의 「아카데미」 꾸러미나 「전체」 꾸러미. services/academyStarter.js
 *
 * @param {Object} res
 * @param {TSchool} res.school - created school
 * @param {Object} [res.starter] - 첫 학기와 꾸러미 적용 결과. 적용이 실패해도 200이고 result·stoppedAt이 알린다
 *
 * @throws {}
 * | status | message          | description                       |
 * | :----- | :--------------- | :-------------------------------- |
 * | 409    | SCHOOLID_IN_USE | if parameter schoolId is in use  |
 *
 * @see {@link Models.School} for validation
 */
export const create = async (req, res) => {
  try {
    /* validate */
    for (let field of ["schoolId", "schoolName"]) {
      if (!(field in req.body)) {
        return res.status(400).send({ message: FIELD_REQUIRED(field) });
      }
      if (!validate(field, req.body[field])) {
        return res.status(400).send({ message: FIELD_INVALID(field) });
      }
    }

    const admin = req.user;

    /* check duplication */
    if (
      await School(admin.academyId).findOne({ schoolId: req.body.schoolId })
    ) {
      return res.status(409).send({ message: FIELD_IN_USE("schoolId") });
    }

    /* 시작 양식(#2808): 틀린 입력·볼 수 없는 꾸러미는 학교를 만들기 전에 거절한다 */
    const { starter, error: starterError } = await checkStarter(
      req.body.starter,
      {
        findPack: (templateId) => findStarterPackFor(admin, templateId),
        school: {
          schoolId: req.body.schoolId,
          schoolName: req.body.schoolName,
        },
      }
    );
    if (starterError) {
      return res.status(starterError.status).send(starterError.body);
    }

    /* create and save document */
    const school = await School(admin.academyId).create({
      schoolId: req.body.schoolId,
      schoolName: req.body.schoolName,
      ...newSchoolAi(),
    });

    /* 첫 학기를 만들고 꾸러미를 적용한다. 여기서 실패해도 학교는 그대로 두고 어디서 멈췄는지 알린다 */
    const started = starter
      ? await runStarter({
          academyId: admin.academyId,
          admin,
          starter,
          school,
        })
      : undefined;

    return res
      .status(200)
      .send({ school, ...(started ? { starter: started } : {}) });
  } catch (err) {
    logger.error(err.message);
    return fail(res, 500, "serverError");
  }
};

/**
 * @memberof APIs.SchoolAPI
 * @function RSchools API
 * @description 학교 목록 조회 API
 * @version 2.0.0
 *
 * @param {Object} req
 *
 * @param {"GET"} req.method
 * @param {"/schools"} req.url
 *
 * @param {Object} req.user
 *
 * @param {Object} res
 * @param {TSchool[]} res.schools
 *
 */

/**
 * @memberof APIs.SchoolAPI
 * @function RSchool API
 * @description 학교 조회 API
 * @version 2.0.0
 *
 * @param {Object} req
 *
 * @param {"GET"} req.method
 * @param {"/schools/:_id"} req.url
 *
 * @param {Object} req.user
 *
 * @param {Object} res
 * @param {TSchool} res.school
 *
 */
export const find = async (req, res) => {
  try {
    /* if owner requested, use academyId from query */
    let academyId = req.user.academyId;
    if (req.user.auth === "owner" && req.query.academyId) {
      academyId = req.query.academyId;
    }

    if (req.params._id) {
      const school = await School(academyId).findById(req.params._id);
      if (!school) {
        return res.status(404).send({ message: __NOT_FOUND("school") });
      }

      // Include academy-level feature flags for frontend visibility
      let academyFeatures;
      try {
        const academy = await Academy.findOne({ academyId }, "+aiApiKey");
        if (academy) {
          const plans = normalizePlans(academy);
          academyFeatures = {
            chatEnabled: (academy.chatEnabled ?? false) && plans.shift.enabled,
            boardEnabled: (academy.boardEnabled ?? true) && plans.shift.enabled,
            aiEnabled: (academy.aiEnabled ?? false) && plans.ctrl.enabled,
            legacyDocumentViewer: academy.legacyDocumentViewer === true,
            imageGenEnabled: academy.imageGenEnabled === true && plans.ctrl.enabled,
            driveEnabled: academy.driveEnabled === true && plans.shift.enabled,
            i18nEnabled: academy.i18nEnabled === true,
            defaultLocale: academy.defaultLocale ?? "ko",
            // 시간대를 저장한 학원만 싣는다. 없으면 화면은 지금처럼 브라우저 시각이다.
            ...timeZoneField(academy),
            emailNotifyEnabled: academy.emailNotifyEnabled === true,
            alterAgentEnabled: academy.alterAgentEnabled !== false,
            alterSchedulesEnabled: academy.alterSchedulesEnabled === true,
            alterEventTriggersEnabled: academy.alterEventTriggersEnabled === true,
            alterMcpEnabled: academy.alterMcpEnabled === true,
            alterStudentModeEnabled: academy.alterStudentModeEnabled === true,
            studentAiClosed: isStudentAiClosed(academy, await getPlatformSettings()),
            alterDmEnabled: academy.alterDmEnabled === true,
            alterDmReadEnabled: academy.alterDmReadEnabled === true,
            alterGoogleCalendarEnabled: academy.alterGoogleCalendarEnabled === true,
            alterExternalMcpEnabled: academy.alterExternalMcpEnabled === true,
            alterGoogleDriveEnabled: academy.alterGoogleDriveEnabled === true,
          };
        }
      } catch (err) {
        logger.warn(`academyFeatures lookup failed: ${err.message}`);
      }

      return res.status(200).send({
        school: {
          ...schoolForViewer(req.user, await withSchoolAi(academyId, school)),
          aiRoleWithoutSeason: await aiRoleWithoutSeason(academyId, req.user, school),
        },
        academyFeatures,
      });
    }

    const schools = await School(academyId).find({}).lean();
    const aiOn = await schoolsAiOn(academyId, schools);
    const shown = schools.map((school) => schoolForViewer(req.user, { ...school, aiEnabled: aiOn.get(String(school._id)) }));
    return res.status(200).send({ schools: shown });
  } catch (err) {
    logger.error(err.message);
    return fail(res, 500, "serverError");
  }
};

/**
 * @memberof APIs.SchoolAPI
 * @function USchoolFormArchive API
 * @description 학교 기록 양식 수정 API
 * @version 2.0.0
 *
 * @param {Object} req
 *
 * @param {"PUT"} req.method
 * @param {"/schools/:_id/formArchive"} req.url
 *
 * @param {Object} req.user - "admin|"manager"
 *
 * @param {Object} req.body
 * @param {TFormArchiveItem[]} req.body.formArchive
 *
 * @param {Object} res
 * @param {TFormArchiveItem[]} res.formArchive - updated formArchive
 *
 * @see models>School for validation
 */
export const updateFormArchive = async (req, res) => {
  try {
    /* validation */
    if (!("formArchive" in req.body)) {
      return res.status(400).send({ message: FIELD_REQUIRED("formArchive") });
    }

    if (!_.flatMap(req.body.formArchive, "fields").every((field) => isMaxBytes(field?.maxBytes))) {
      return res.status(400).send({ message: FIELD_INVALID("maxBytes") });
    }

    // 라벨 중복 검사
    for (let i = 0; i < req.body.formArchive.length; i++) {
      // 필드 중복 검사
      for (let ii = 0; ii < req.body.formArchive[i].fields?.length; ii++) {
        for (
          let jj = ii + 1;
          jj < req.body.formArchive[i].fields?.length;
          jj++
        ) {
          if (
            req.body.formArchive[i].fields[ii].label ===
            req.body.formArchive[i].fields[jj].label
          ) {
            return res.status(400).send({ message: FORM_LABEL_DUPLICATED });
          }
        }
      }
      for (let j = i + 1; j < req.body.formArchive.length; j++) {
        if (req.body.formArchive[i].label === req.body.formArchive[j].label) {
          return res.status(400).send({ message: FORM_LABEL_DUPLICATED });
        }
      }
    }

    // 기존 학교 정보 조회
    const existingSchool = await School(req.user.academyId).findById(
      req.params._id
    );
    if (!existingSchool) {
      return res.status(404).send({ message: __NOT_FOUND("school") });
    }

    const oldLabels = existingSchool.formArchive.map((item) => item.label);
    const newLabels = req.body.formArchive.map((item) => item.label);
    const deletedFormArchive = existingSchool.deletedFormArchive || [];

    // 휴지통에 있는 라벨로 생성하려는지 확인
    const trashedLabels = deletedFormArchive.map((item) => item.label);
    for (const newLabel of newLabels) {
      if (trashedLabels.includes(newLabel) && !oldLabels.includes(newLabel)) {
        return res.status(400).send({ message: FORM_LABEL_IN_TRASH });
      }
    }

    // 삭제되는 라벨 찾기 (기존에 있었지만 새로운 목록에 없는 것)
    const deletedLabels = oldLabels.filter(
      (label) => !newLabels.includes(label)
    );

    // 삭제되는 항목들을 휴지통으로 이동
    const itemsToTrash = existingSchool.formArchive
      .filter((item) => deletedLabels.includes(item.label))
      .map((item) => ({
        ...item.toObject(),
        deletedAt: new Date(),
      }));

    const school = await School(req.user.academyId).findByIdAndUpdate(
      req.params._id,
      {
        formArchive: withKeptFlags(req.body.formArchive, existingSchool.formArchive),
        $push: { deletedFormArchive: { $each: itemsToTrash } },
      },
      { new: true }
    );

    return res.status(200).send({ formArchive: school.formArchive, deletedFormArchive: school.deletedFormArchive || [] }) // 휴지통도 바로 보이게(#2567);
  } catch (err) {
    logger.error(err.message);
    return fail(res, err.status || 500, "serverError");
  }
};

/**
 * @memberof APIs.SchoolAPI
 * @function USchoolLinks API
 * @description 학교 링크 수정 API
 * @version 2.0.0
 *
 * @param {Object} req
 *
 * @param {"PUT"} req.method
 * @param {"/schools/:_id/links"} req.url
 *
 * @param {Object} req.user - "admin"|"manager"
 *
 * @param {Object} req.body
 * @param {TLink[]} req.body.links
 *
 * @param {Object} res
 * @param {TLink[]} res.links - updated links
 *
 */
/**
 * @memberof APIs.SchoolAPI
 * @function USchoolFeatureFlags API
 * @description 학교 기능 활성화 설정 API
 * @version 1.0.0
 */
export const updateFeatureFlags = async (req, res) => {
  try {
    const updateData = {};
    if (typeof req.body.chatEnabled === "boolean") {
      updateData.chatEnabled = req.body.chatEnabled;
    }
    if (typeof req.body.boardEnabled === "boolean") {
      updateData.boardEnabled = req.body.boardEnabled;
    }
    if (typeof req.body.aiEnabled === "boolean") {
      Object.assign(updateData, schoolAiSwitch(req.body.aiEnabled));
    }
    if (typeof req.body.goalsEnabled === "boolean") {
      updateData.goalsEnabled = req.body.goalsEnabled;
    }
    if (typeof req.body.shareEnabled === "boolean") {
      updateData.shareEnabled = req.body.shareEnabled;
    }
    if (typeof req.body.guestSubmitEnabled === "boolean") {
      updateData.guestSubmitEnabled = req.body.guestSubmitEnabled;
    }
    /* 학부모에게 수업 목록을 열지 */
    if (typeof req.body.parentCoursesEnabled === "boolean") {
      updateData["parentAccess.courses"] = req.body.parentCoursesEnabled;
    }

    if (Object.keys(updateData).length === 0) {
      return res.status(400).send({
        message: FIELD_REQUIRED(
          "chatEnabled|boardEnabled|aiEnabled|goalsEnabled|shareEnabled|guestSubmitEnabled|parentCoursesEnabled"
        ),
      });
    }

    const school = await School(req.user.academyId).findByIdAndUpdate(
      req.params._id,
      updateData,
      { new: true }
    );
    if (!school) {
      return res.status(404).send({ message: __NOT_FOUND("school") });
    }

    return res.status(200).send({
      features: {
        chatEnabled: school.chatEnabled,
        boardEnabled: school.boardEnabled,
        aiEnabled: await isSchoolAiOn(req.user.academyId, school),
        goalsEnabled: school.goalsEnabled !== false,
        shareEnabled: school.shareEnabled === true,
        guestSubmitEnabled: school.guestSubmitEnabled === true,
        parentCoursesEnabled: parentCoursesOpen(school),
      },
    });
  } catch (err) {
    logger.error(err.message);
    return fail(res, 500, "serverError");
  }
};

export const updateBoardCreationPermission = async (req, res) => {
  try {
    if (!("boardCreationPermission" in req.body)) {
      return res
        .status(400)
        .send({ message: FIELD_REQUIRED("boardCreationPermission") });
    }

    const school = await School(req.user.academyId).findByIdAndUpdate(
      req.params._id,
      { boardCreationPermission: req.body.boardCreationPermission },
      { new: true }
    );
    if (!school) {
      return res.status(404).send({ message: __NOT_FOUND("school") });
    }

    return res
      .status(200)
      .send({ boardCreationPermission: school.boardCreationPermission });
  } catch (err) {
    logger.error(err.message);
    return fail(res, 500, "serverError");
  }
};

export const updateLinks = async (req, res) => {
  try {
    if (!("links" in req.body)) return res.status(400).send({ message: FIELD_REQUIRED("links") });
    for (let link of req.body.links) {
      for (let field of ["url", "title"]) {
        if (!(field in link)) {
          return res.status(400).send({ message: FIELD_REQUIRED(field) });
        }
      }
    }

    const school = await School(req.user.academyId).findByIdAndUpdate(
      req.params._id,
      { links: normalizeSchoolLinks(req.body.links) }, // 주소 앞머리 붙이기(#2564)
      { new: true }
    );
    if (!school) {
      return res.status(404).send({ message: __NOT_FOUND("school") });
    }

    return res.status(200).send({ links: school.links });
  } catch (err) {
    logger.error(err.message);
    return fail(res, err.status || 500, "serverError");
  }
};

/**
 * PUT /schools/:_id/goalDisplay
 * body: { goalDisplay: { student: {...}, teacher: {...} } }
 */
export const updateGoalDisplay = async (req, res) => {
  try {
    if (!("goalDisplay" in req.body)) {
      return res.status(400).send({ message: FIELD_REQUIRED("goalDisplay") });
    }
    const goalDisplay = sanitizeGoalDisplay(req.body.goalDisplay);
    if (!goalDisplay) {
      return res.status(400).send({ message: FIELD_INVALID("goalDisplay") });
    }

    const school = await School(req.user.academyId).findByIdAndUpdate(
      req.params._id,
      { goalDisplay },
      { new: true }
    );
    if (!school) {
      return res.status(404).send({ message: __NOT_FOUND("school") });
    }

    return res.status(200).send({ goalDisplay: school.goalDisplay });
  } catch (err) {
    logger.error(err.message);
    return fail(res, err.status || 500, "serverError");
  }
};

/**
 * @memberof APIs.SchoolAPI
 * @function RestoreFormArchive API
 * @description 삭제된 기록 양식 복원 API
 * @version 2.0.0
 *
 * @param {Object} req
 *
 * @param {"PUT"} req.method
 * @param {"/schools/:_id/deletedFormArchive/:label/restore"} req.url
 *
 * @param {Object} req.user - "admin"|"manager"
 *
 * @param {Object} res
 * @param {TFormArchiveItem[]} res.formArchive - updated formArchive
 * @param {TDeletedFormArchiveItem[]} res.deletedFormArchive - updated deletedFormArchive
 *
 */
export const restoreFormArchive = async (req, res) => {
  try {
    const label = decodeURIComponent(req.params.label);

    const school = await School(req.user.academyId).findById(req.params._id);
    if (!school) {
      return res.status(404).send({ message: __NOT_FOUND("school") });
    }

    // 휴지통에서 해당 라벨 찾기
    const deletedIdx = school.deletedFormArchive.findIndex(
      (item) => item.label === label
    );
    if (deletedIdx === -1) {
      return res.status(404).send({ message: __NOT_FOUND("deletedFormArchive") });
    }

    // 학생 값을 이미 지우기 시작한 양식은 되돌리지 않는다(services/archiveFormPurge.js)
    if (school.deletedFormArchive[deletedIdx].purgingAt) {
      return res.status(409).send({ message: FORM_ARCHIVE_PURGING });
    }

    // 현재 formArchive에 같은 라벨이 있는지 확인
    const existingIdx = school.formArchive.findIndex(
      (item) => item.label === label
    );
    if (existingIdx !== -1) {
      return res.status(400).send({ message: FORM_LABEL_DUPLICATED });
    }

    // 휴지통에서 꺼내서 formArchive로 이동
    const itemToRestore = school.deletedFormArchive[deletedIdx].toObject();
    delete itemToRestore.deletedAt;

    school.formArchive.push(itemToRestore);
    school.deletedFormArchive.splice(deletedIdx, 1);
    await school.save();

    return res.status(200).send({
      formArchive: school.formArchive,
      deletedFormArchive: school.deletedFormArchive,
    });
  } catch (err) {
    logger.error(err.message);
    return fail(res, err.status || 500, "serverError");
  }
};

/**
 * @memberof APIs.SchoolAPI
 * @function RemoveFormArchive API
 * @description 삭제된 기록 양식 완전 삭제 API (휴지통에서 영구 삭제)
 * @version 2.0.0
 *
 * @param {Object} req
 *
 * @param {"DELETE"} req.method
 * @param {"/schools/:_id/deletedFormArchive/:label"} req.url
 *
 * @param {Object} req.user - "admin"|"manager"
 *
 * @param {Object} res
 * @param {TDeletedFormArchiveItem[]} res.deletedFormArchive - updated deletedFormArchive
 *
 */
export const removeFormArchive = async (req, res) => {
  try {
    const label = decodeURIComponent(req.params.label);

    const school = await School(req.user.academyId).findById(req.params._id);
    if (!school) {
      return res.status(404).send({ message: __NOT_FOUND("school") });
    }

    // 학생 값을 모두 지운 뒤에 휴지통에서 뺀다
    const purged = await purgeArchiveForm({
      academyId: req.user.academyId,
      schoolId: school._id,
      label,
    });
    if (!purged) {
      return res.status(404).send({ message: __NOT_FOUND("deletedFormArchive") });
    }

    return res.status(200).send({
      deletedFormArchive: purged.deletedFormArchive,
    });
  } catch (err) {
    logger.error(err.message);
    return fail(res, err.status || 500, "serverError");
  }
};

/**
 * @memberof APIs.SchoolAPI
 * @function DSchool API
 * @description 학교 삭제 API; 관련 데이터를 모두 삭제한다
 * @version 2.0.0
 *
 * @param {Object} req
 *
 * @param {"DELETE"} req.method
 * @param {"/schools/:_id"} req.url
 *
 * @param {Object} req.user - "admin"
 *
 * @param {Object} res
 *
 */
export const remove = async (req, res) => {
  try {
    const school = await School(req.user.academyId).findById(req.params._id);
    if (!school) {
      return res.status(404).send({ message: __NOT_FOUND("school") });
    }

    const admin = req.user;

    const users = await User(admin.academyId).find({
      "schools.school": school._id,
    });

    for (let user of users) {
      const idx = _.findIndex(user.schools, (userSchool) =>
        userSchool.school.equals(school._id)
      );
      if (idx !== -1) {
        user.schools.splice(idx, 1);
        user.isModified("schools");
      }
    }
    await Promise.all(users.map((user) => user.save()));
    const registeredIds = await Registration(admin.academyId).distinct("user", { school: school._id });
    await Promise.all([
      Enrollment(admin.academyId).deleteMany({ school: school._id }),
      removeKeptEvaluations(admin.academyId, { school: school._id }),
      Syllabus(admin.academyId).deleteMany({ school: school._id }),
      Registration(admin.academyId).deleteMany({ school: school._id }),
      Season(admin.academyId).deleteMany({ school: school._id }),
      Archive(admin.academyId).deleteMany({ school: school._id }),
      removeArchiveHistory(admin.academyId, school._id),
    ]);
    await syncParentAccountFlags(admin.academyId, [...users, ...registeredIds]);
    await school.delete();

    return res.status(200).send();
  } catch (err) {
    logger.error(err.message);
    return fail(res, 500, "serverError");
  }
};

/**
 * @memberof APIs.SchoolAPI
 * @function RSchoolDashboard API
 * @description 학교 대시보드 통계 조회 API
 * @version 2.1.0
 *
 * @param {Object} req
 * @param {"GET"} req.method
 * @param {"/schools/:_id/dashboard"} req.url
 * @param {Object} req.user - "admin"|"manager"
 * @param {7|14|30} [req.query.period=7] - traffic/AI 일별 기간
 * @param {"school"|"academy"} [req.query.scope=school] - KPI·학기 집계 범위
 *
 * @param {Object} res
 * @param {Object} res.dashboard
 */
export const dashboard = async (req, res) => {
  try {
    const academyId = req.user.academyId;
    const schoolId = req.params._id;
    const { period, scope } = parseDashboardQuery(
      req.query.period,
      req.query.scope
    );

    const school = await School(academyId).findById(schoolId);
    if (!school) {
      return res.status(404).send({ message: __NOT_FOUND("school") });
    }

    const dashboard = await buildSchoolDashboard(academyId, schoolId, { period, scope, viewer: req.user });
    return res.status(200).send({ dashboard });
  } catch (err) {
    logger.error(err.message);
    return fail(res, 500, "serverError");
  }
};

/**
 * @memberof APIs.SchoolAPI
 * @function RSchoolAiConfig API
 * @description 학교 AI 설정 조회
 */
export const findAiConfig = async (req, res) => {
  try {
    const school = await School(req.user.academyId).findById(req.params._id);
    if (!school) {
      return res.status(404).send({ message: __NOT_FOUND("school") });
    }
    ensureAiConfig(school);
    // skillTags로 libraryItemIds를 강제 복구하지 않음 — 스킬 설정 체크 해제가 유지되어야 함
    return res.status(200).send({ aiConfig: school.aiConfig, retentionInfo: await retentionInfo(req.user.academyId, school) });
  } catch (err) {
    logger.error(err.message);
    return fail(res, 500, "serverError");
  }
};

/**
 * @memberof APIs.SchoolAPI
 * @function USchoolAiConfig API
 * @description 학교 AI 권한·스킬 설정 업데이트
 */
export const updateAiConfig = async (req, res) => {
  try {
    const school = await School(req.user.academyId).findById(req.params._id);
    if (!school) {
      return res.status(404).send({ message: __NOT_FOUND("school") });
    }

    const aiConfig = ensureAiConfig(school);

    if (req.body.permission && typeof req.body.permission === "object") {
      if ("teacher" in req.body.permission) {
        aiConfig.permission.teacher = !!req.body.permission.teacher;
      }
      if ("student" in req.body.permission) {
        aiConfig.permission.student = !!req.body.permission.student;
      }
      if ("member" in req.body.permission) {
        aiConfig.permission.member = !!req.body.permission.member;
      }
      if ("formChat" in req.body.permission) {
        aiConfig.permission.formChat = !!req.body.permission.formChat;
      }
      if ("exceptions" in req.body.permission) {
        const exceptions = sanitizeAiPermissionExceptions(
          req.body.permission.exceptions
        );
        if (exceptions) aiConfig.permission.exceptions = exceptions;
      }
      // 권한만 저장해도 학교 설정이 권위가 되도록 빈 스킬 슬롯을 시드.
      // 활동 챗봇 스위치만 바꾼 것은 역할 권한을 정한 것이 아니므로, 예전 학기 권한을 따르던 학교는 그대로 둔다.
      const setsRoles = Object.keys(req.body.permission).some((key) => key !== "formChat");
      if (
        setsRoles &&
        (!aiConfig.skills ||
          typeof aiConfig.skills !== "object" ||
          Object.keys(aiConfig.skills).length === 0)
      ) {
        aiConfig.skills = Object.fromEntries(
          VALID_SKILL_IDS.map((id) => [
            id,
            {
              instructions: "",
              libraryItemIds: [],
            },
          ])
        );
      }
    }

    if (req.body.skills && typeof req.body.skills === "object") {
      const nextSkills = { ...(aiConfig.skills || {}) };
      for (const skillId of Object.keys(req.body.skills)) {
        if (!VALID_SKILL_IDS.includes(skillId)) {
          return res.status(400).send({ message: FIELD_INVALID("skills") });
        }
        nextSkills[skillId] = await normalizeSkillConfig(
          req.user.academyId,
          school._id,
          skillId,
          req.body.skills[skillId] || {}
        );
      }
      aiConfig.skills = nextSkills;
    }

    if (req.body.retention && typeof req.body.retention === "object") {
      aiConfig.retention = nextRetention(aiConfig.retention, req.body.retention);
    }

    school.aiConfig = aiConfig;
    school.markModified("aiConfig");
    await school.save();

    return res.status(200).send({ aiConfig: school.aiConfig, retentionInfo: await retentionInfo(req.user.academyId, school) });
  } catch (err) {
    logger.error(err.message);
    return res
      .status(err.status || 500)
      .send(err.message ? { message: err.message } : sentence("serverError"));
  }
};

const sendLibraryError = (res, err) => {
  logger.error(err.message);
  return res
    .status(err.status || 500)
    .send(err.message ? bodyOf(err) : sentence("serverError"));
};

/**
 * @memberof APIs.SchoolAPI
 * @function RSchoolAiLibrary API
 * @description 학교 AI 라이브러리 목록 (공식·공유·본인 개인)
 */
export const listAiLibrary = async (req, res) => {
  try {
    const school = await School(req.user.academyId).findById(req.params._id);
    if (!school) {
      return res.status(404).send({ message: __NOT_FOUND("school") });
    }
    const items = await listLibraryItems({
      academyId: req.user.academyId,
      schoolId: school._id,
      userId: req.user._id,
      kind: req.query.kind,
      visibility: req.query.visibility,
    });
    return res.status(200).send({ items });
  } catch (err) {
    return sendLibraryError(res, err);
  }
};

/**
 * @memberof APIs.SchoolAPI
 * @function CSchoolAiLibraryItem API
 * @description 학교 공식 AI 라이브러리 텍스트 항목 추가
 */
export const createAiLibraryItem = async (req, res) => {
  try {
    const school = await School(req.user.academyId).findById(req.params._id);
    if (!school) {
      return res.status(404).send({ message: __NOT_FOUND("school") });
    }
    const item = await createLibraryItemDoc({
      academyId: req.user.academyId,
      school,
      user: req.user,
      isStaff: true,
      body: { ...(req.body || {}), visibility: "school" },
    });
    return res.status(200).send({ item, aiConfig: school.aiConfig });
  } catch (err) {
    return sendLibraryError(res, err);
  }
};

/**
 * @memberof APIs.SchoolAPI
 * @function USchoolAiLibraryItem API
 * @description 학교 AI 라이브러리 항목 수정
 */
export const updateAiLibraryItem = async (req, res) => {
  try {
    const school = await School(req.user.academyId).findById(req.params._id);
    if (!school) {
      return res.status(404).send({ message: __NOT_FOUND("school") });
    }
    const item = await updateLibraryItemDoc({
      academyId: req.user.academyId,
      school,
      user: req.user,
      isStaff: true,
      itemId: req.params.itemId,
      body: req.body || {},
    });
    return res.status(200).send({ item, aiConfig: school.aiConfig });
  } catch (err) {
    return sendLibraryError(res, err);
  }
};

/**
 * @memberof APIs.SchoolAPI
 * @function DSchoolAiLibraryItem API
 * @description 학교 AI 라이브러리 항목 삭제
 */
export const deleteAiLibraryItem = async (req, res) => {
  try {
    const school = await School(req.user.academyId).findById(req.params._id);
    if (!school) {
      return res.status(404).send({ message: __NOT_FOUND("school") });
    }
    await deleteLibraryItemDoc({
      academyId: req.user.academyId,
      school,
      user: req.user,
      isStaff: true,
      itemId: req.params.itemId,
    });
    return res.status(200).send({ success: true });
  } catch (err) {
    return sendLibraryError(res, err);
  }
};

/**
 * @memberof APIs.SchoolAPI
 * @function CSchoolAiLibraryUpload API
 * @description 학교 공식 AI 라이브러리 파일 업로드
 */
export const uploadAiLibraryItem = async (req, res) => {
  try {
    const school = await School(req.user.academyId).findById(req.params._id);
    if (!school) {
      return res.status(404).send({ message: __NOT_FOUND("school") });
    }

    return await receiveLibraryUpload(req, res, { school, isStaff: true, visibility: "school", onError: sendLibraryError });
  } catch (err) {
    return sendLibraryError(res, err);
  }
};

/**
 * @memberof APIs.SchoolAPI
 * @function RSchoolAiLibraryDownload API
 * @description 학교 AI 라이브러리 파일 다운로드 URL
 */
export const downloadAiLibraryItem = async (req, res) => {
  try {
    const url = await libraryFileUrl({
      academyId: req.user.academyId,
      schoolId: req.params._id,
      userId: req.user._id,
      itemId: req.params.itemId,
    });
    return res.status(200).send({ url });
  } catch (err) {
    return sendLibraryError(res, err);
  }
};

