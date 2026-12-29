/**
 * AI 라이브러리의 파일: 올리기, 바꾸기, 글자 다시 읽기, 원문 보기·내려받기.
 * 학교 화면(controllers/aiLibrary.js)과 학교 관리(controllers/schools.js)가 함께 쓴다.
 *
 * 원문은 버킷에 그대로 두고(fileKey), 거기서 뽑은 글자를 content에 저장해 AI가 읽는다.
 * 원문 주소도 항목 읽기 권한(getLibraryItem)을 거치므로 공개 범위가 항목과 같다.
 */
import multer from "multer";
import { logger } from "../log/logger.js";
import { FIELD_REQUIRED, __NOT_FOUND } from "../messages/index.js";
import { fail, sentence } from "../messages/sentences.js";
import { schoolAiLibraryMulter } from "../_s3/aiRefMulter.js";
import { fileBucket, fileS3, signUrl, signUrlForView } from "../_s3/fileBucket.js";
import { documentExtension, documentText, extensionOf } from "../utils/documentText.js";
import { tryCommitUpload } from "./academyStorage.js";
import { PROMPT_LIMITS, truncateText } from "./aiPromptPolicy.js";
import { createLibraryItemDoc, getLibraryItem, getWritableLibraryItem, saveLibraryItemContent } from "./aiLibrary.js";
import { libraryExtractNotice } from "./libraryExtractNotice.js";

export const LIBRARY_FILE_MB = 10;
const URL_SECONDS = 300;

/** 지침 하나의 길이. 화면의 글 칸과 같다. */
const INSTRUCTION_CHARS = 8000;
const contentLimitOf = (kind) => (kind === "instruction" ? INSTRUCTION_CHARS : PROMPT_LIMITS.LIBRARY_CONTENT_CHARS);

/** 글자를 못 읽은 까닭 → 알릴 문장 */
const UNREAD = { LOCKED: "extractLocked", TOO_BIG: "extractTooBig" };

/**
 * 파일에서 글자를 뽑고 저장할 길이로 자른다. 잠겼거나 깨진 파일도 원문은 둘 수 있으므로 오류 대신 알림으로 돌려준다.
 * @returns {Promise<{ content: string, extractWarning?: string, extractNotice?: object }>}
 */
export const readLibraryText = async (body, { name, mimeType, kind } = {}) => {
  let extracted = "";
  try {
    extracted = await documentText(body, { name, mimeType });
  } catch (err) {
    logger.warn(`library text: ${extensionOf(name)} ${err.code || err.message}`);
    if (UNREAD[err.code]) {
      const notice = sentence(UNREAD[err.code]);
      return { content: "", extractWarning: notice.message, extractNotice: notice };
    }
  }
  const contentLimit = contentLimitOf(kind);
  const content = truncateText(extracted, contentLimit);
  return {
    content,
    ...libraryExtractNotice({
      extractedLength: extracted.length,
      contentLength: content.length,
      contentLimit,
      mimetype: extensionOf(name) === "pdf" ? "application/pdf" : mimeType,
    }),
  };
};

const readStored = async (key) => (await fileS3.getObject({ Bucket: fileBucket, Key: key }).promise()).Body;

const removeStored = async (key) => {
  if (!key) return;
  try {
    await fileS3.deleteObject({ Bucket: fileBucket, Key: key }).promise();
  } catch (err) {
    logger.error("Failed to delete S3 file: " + err.message);
  }
};

const answerUploadError = (res, err) => {
  if (err.code === "LIMIT_FILE_SIZE") return fail(res, 400, "fileTooLarge", { mb: LIBRARY_FILE_MB });
  if (err.code === "INVALID_FILE_TYPE") return fail(res, 400, "aiRefFileTypeUnsupported");
  logger.error(err.message);
  return fail(res, 500, "serverError");
};

/**
 * 폼의 파일 하나를 버킷에 받고 store를 부른다. store가 실패하면 받은 파일을 지운다(주인 없는 파일이 남지 않게).
 * @param {(uploaded: { fileMeta: object, text: object }) => Promise<object>} store 응답에 실을 것
 */
const receiveFile = (req, res, { school, onError, kindOf }, store) =>
  new Promise((resolve) => {
    schoolAiLibraryMulter(String(school._id)).single("file")(req, res, async (err) => {
      const key = req.tmp?.key;
      try {
        if (err) return answerUploadError(res, err);
        if (!req.file) return res.status(400).send({ message: FIELD_REQUIRED("file") });
        if (!(await tryCommitUpload(res, req.user.academyId, req.file))) return undefined;
        const { originalname, size, mimetype } = req.file;
        const { content, ...notice } = await readLibraryText(await readStored(key), { name: originalname, mimeType: mimetype, kind: kindOf(req) });
        const item = await store({ content, fileMeta: { fileName: originalname, fileKey: key, fileSize: size, mimeType: mimetype } });
        return res.status(200).send({ item, aiConfig: school.aiConfig, contentLength: content.length, ...notice });
      } catch (innerErr) {
        await removeStored(req.file && key);
        return onError(res, innerErr);
      } finally {
        resolve();
      }
    });
  });

/** 파일로 새 항목 만들기. visibility를 주면 폼의 값 대신 쓴다(학교 관리 화면은 늘 학교 공식). */
export const receiveLibraryUpload = (req, res, { school, isStaff, visibility, onError }) =>
  receiveFile(req, res, { school, onError, kindOf: () => req.body?.kind }, ({ content, fileMeta }) =>
    createLibraryItemDoc({
      academyId: req.user.academyId,
      school,
      user: req.user,
      isStaff,
      body: {
        kind: req.body.kind,
        visibility: visibility || req.body.visibility,
        title: req.body.title || fileMeta.fileName,
        content,
        skillTags: req.body.skillTags,
      },
      fileMeta,
    })
  );

/** 항목의 파일만 새것으로 바꾼다. 제목·공개 범위·적용 스킬은 그대로다. 옛 파일은 저장이 끝난 뒤 지운다. */
export const receiveLibraryFileReplace = async (req, res, { school, isStaff, onError }) => {
  const target = { academyId: req.user.academyId, school, user: req.user, isStaff, itemId: req.params.itemId };
  // 고칠 수 없는 사람의 파일은 받기 전에 거절한다.
  const item = await getWritableLibraryItem(target);
  const oldKey = item.fileKey;
  return receiveFile(req, res, { school, onError, kindOf: () => item.kind }, async ({ content, fileMeta }) => {
    const saved = await saveLibraryItemContent(req.user.academyId, item, { ...fileMeta, content });
    await removeStored(oldKey);
    return saved;
  });
};

const textMulter = multer({ storage: multer.memoryStorage(), limits: { files: 1, fileSize: LIBRARY_FILE_MB * 1024 * 1024 } });

/** 파일을 저장하지 않고 글자만 읽어 돌려준다(지침을 파일로 쓰기). 응답: { fileName, content, ...알림 } */
export const receiveLibraryText = (req, res, { onError }) =>
  new Promise((resolve) => {
    textMulter.single("file")(req, res, async (err) => {
      try {
        if (err) return answerUploadError(res, err);
        if (!req.file) return res.status(400).send({ message: FIELD_REQUIRED("file") });
        const fileName = Buffer.from(req.file.originalname, "latin1").toString("utf8");
        if (!documentExtension(fileName, req.file.mimetype)) return answerUploadError(res, { code: "INVALID_FILE_TYPE" });
        const read = await readLibraryText(req.file.buffer, { name: fileName, mimeType: req.file.mimetype, kind: req.body?.kind });
        return res.status(200).send({ fileName, ...read });
      } catch (innerErr) {
        return onError(res, innerErr);
      } finally {
        resolve();
      }
    });
  });

/** 저장된 원문에서 글자를 다시 읽는다. 읽은 글자가 없으면 있던 글을 지우지 않고 거절한다. */
export const rereadLibraryItem = async (target) => {
  const item = await getWritableLibraryItem(target);
  if (!item.fileKey) throw Object.assign(new Error(__NOT_FOUND("library file")), { status: 404 });
  const { content, ...notice } = await readLibraryText(await readStored(item.fileKey), { name: item.fileName, mimeType: item.mimeType, kind: item.kind });
  if (!content) throw Object.assign(new Error(notice.extractWarning), { status: 400, code: notice.extractNotice.code });
  return { item: await saveLibraryItemContent(target.academyId, item, { content }), ...notice };
};

/**
 * 원문 주소(5분). view면 브라우저에서 바로 여는 주소. 브라우저가 그릴 수 있는 PDF만 그렇게 열고, 나머지는 늘 내려받는다.
 */
export const libraryFileUrl = async ({ view = false, ...target }) => {
  const item = await getLibraryItem(target);
  if (!item.fileKey) throw Object.assign(new Error(__NOT_FOUND("library file")), { status: 404 });
  if (view && extensionOf(item.fileName) === "pdf") return signUrlForView(item.fileKey, URL_SECONDS, "application/pdf");
  return signUrl(item.fileKey, item.fileName, URL_SECONDS).preSignedUrl;
};
