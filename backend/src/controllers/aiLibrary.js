/**
 * Alter 라이브러리 API (교사·관리자)
 */
import { logger } from "../log/logger.js";
import { assertSeasonAiAccess } from "../services/aiSkills.js";
import { isStaffAuth } from "../services/aiLibraryAcl.js";
import {
  createLibraryItemDoc,
  deleteLibraryItemDoc,
  getLibraryItem,
  listLibraryItems,
  loadSchoolForLibrary,
  updateLibraryItemDoc,
} from "../services/aiLibrary.js";
import {
  libraryFileUrl,
  receiveLibraryFileReplace,
  receiveLibraryText,
  receiveLibraryUpload,
  rereadLibraryItem,
} from "../services/aiLibraryFiles.js";
import {
  FIELD_REQUIRED,
  PERMISSION_DENIED,
} from "../messages/index.js";
import { bodyOf, sentence } from "../messages/sentences.js";

const throwHttp = (status, message, code) => {
  const err = new Error(message);
  err.status = status;
  err.code = code || message;
  throw err;
};

const sendError = (res, err) => {
  logger.error(err.message);
  const status =
    Number.isInteger(err?.status) && err.status >= 400 && err.status < 600
      ? err.status
      : 500;
  return res
    .status(status)
    .send(
      status >= 500
        ? sentence("serverError")
        : {
            ...bodyOf({ ...err, message: err.message || "요청을 처리할 수 없습니다." }),
            ...(err.skill ? { skill: err.skill } : {}), // 자리가 없는 스킬(화면이 그 이름을 붙여 보인다)
          }
    );
};

/**
 * 관리자: 학교만으로 접근. 교사: 학기 AI + teacher 역할.
 */
export const assertLibraryPageAccess = async ({
  academyId,
  user,
  schoolId,
  seasonId,
}) => {
  if (!schoolId) {
    throwHttp(400, FIELD_REQUIRED("school"));
  }
  const school = await loadSchoolForLibrary(academyId, schoolId);
  const staff = isStaffAuth(user?.auth, user, schoolId);
  if (staff) {
    return { school, isStaff: true };
  }
  if (!seasonId) {
    throwHttp(400, FIELD_REQUIRED("season"));
  }
  const ctx = await assertSeasonAiAccess(academyId, user, seasonId);
  if (ctx.registration?.role !== "teacher") {
    throwHttp(403, PERMISSION_DENIED);
  }
  if (ctx.school && String(ctx.school._id) !== String(school._id)) {
    throwHttp(403, PERMISSION_DENIED);
  }
  return { school: ctx.school || school, isStaff: false };
};

const schoolIdFromReq = (req) =>
  req.query.school || req.body?.school || req.params.school;

export const list = async (req, res) => {
  try {
    const schoolId = schoolIdFromReq(req);
    const { school } = await assertLibraryPageAccess({
      academyId: req.user.academyId,
      user: req.user,
      schoolId,
      seasonId: req.query.season,
    });
    const items = await listLibraryItems({
      academyId: req.user.academyId,
      schoolId: school._id,
      userId: req.user._id,
      kind: req.query.kind,
      visibility: req.query.visibility,
    });
    return res.status(200).send({ items });
  } catch (err) {
    return sendError(res, err);
  }
};

export const findOne = async (req, res) => {
  try {
    const schoolId = schoolIdFromReq(req);
    const { school } = await assertLibraryPageAccess({
      academyId: req.user.academyId,
      user: req.user,
      schoolId,
      seasonId: req.query.season,
    });
    const item = await getLibraryItem({
      academyId: req.user.academyId,
      schoolId: school._id,
      userId: req.user._id,
      itemId: req.params.itemId,
    });
    return res.status(200).send({ item });
  } catch (err) {
    return sendError(res, err);
  }
};

export const create = async (req, res) => {
  try {
    const schoolId = schoolIdFromReq(req);
    const { school, isStaff } = await assertLibraryPageAccess({
      academyId: req.user.academyId,
      user: req.user,
      schoolId,
      seasonId: req.body?.season || req.query.season,
    });
    const item = await createLibraryItemDoc({
      academyId: req.user.academyId,
      school,
      user: req.user,
      isStaff,
      body: req.body || {},
    });
    return res.status(200).send({ item, aiConfig: school.aiConfig });
  } catch (err) {
    return sendError(res, err);
  }
};

export const update = async (req, res) => {
  try {
    const schoolId = schoolIdFromReq(req);
    const { school, isStaff } = await assertLibraryPageAccess({
      academyId: req.user.academyId,
      user: req.user,
      schoolId,
      seasonId: req.body?.season || req.query.season,
    });
    const item = await updateLibraryItemDoc({
      academyId: req.user.academyId,
      school,
      user: req.user,
      isStaff,
      itemId: req.params.itemId,
      body: req.body || {},
    });
    return res.status(200).send({ item, aiConfig: school.aiConfig });
  } catch (err) {
    return sendError(res, err);
  }
};

export const remove = async (req, res) => {
  try {
    const schoolId = schoolIdFromReq(req);
    const { school, isStaff } = await assertLibraryPageAccess({
      academyId: req.user.academyId,
      user: req.user,
      schoolId,
      seasonId: req.query.season,
    });
    await deleteLibraryItemDoc({
      academyId: req.user.academyId,
      school,
      user: req.user,
      isStaff,
      itemId: req.params.itemId,
    });
    return res.status(200).send({ success: true });
  } catch (err) {
    return sendError(res, err);
  }
};

export const download = async (req, res) => {
  try {
    const schoolId = schoolIdFromReq(req);
    const { school } = await assertLibraryPageAccess({
      academyId: req.user.academyId,
      user: req.user,
      schoolId,
      seasonId: req.query.season,
    });
    const url = await libraryFileUrl({
      academyId: req.user.academyId,
      schoolId: school._id,
      userId: req.user._id,
      itemId: req.params.itemId,
      view: req.query.view === "true",
    });
    return res.status(200).send({ url });
  } catch (err) {
    return sendError(res, err);
  }
};

/** 파일을 다루는 요청: 폼은 권한을 본 뒤에 읽으므로 학교·학기는 주소(쿼리)로 받는다. */
const accessFromQuery = (req) =>
  assertLibraryPageAccess({
    academyId: req.user.academyId,
    user: req.user,
    schoolId: req.query.school,
    seasonId: req.query.season,
  });

export const upload = async (req, res) => {
  try {
    const { school, isStaff } = await accessFromQuery(req);
    return await receiveLibraryUpload(req, res, { school, isStaff, onError: sendError });
  } catch (err) {
    return sendError(res, err);
  }
};

/** 저장하지 않고 파일의 글자만 읽는다(지침을 파일로 쓰기). */
export const readFile = async (req, res) => {
  try {
    await accessFromQuery(req);
    return await receiveLibraryText(req, res, { onError: sendError });
  } catch (err) {
    return sendError(res, err);
  }
};

export const replaceFile = async (req, res) => {
  try {
    const { school, isStaff } = await accessFromQuery(req);
    return await receiveLibraryFileReplace(req, res, { school, isStaff, onError: sendError });
  } catch (err) {
    return sendError(res, err);
  }
};

export const reread = async (req, res) => {
  try {
    const { school, isStaff } = await accessFromQuery(req);
    const result = await rereadLibraryItem({
      academyId: req.user.academyId,
      school,
      user: req.user,
      isStaff,
      itemId: req.params.itemId,
    });
    return res.status(200).send(result);
  } catch (err) {
    return sendError(res, err);
  }
};
