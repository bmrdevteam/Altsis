import { documentText, extensionOf } from "../utils/documentText.js";
import { imageForModel } from "./alterModelImage.js";
import { logger } from "../log/logger.js";
import { AI_ERRORS, truncateText, PROMPT_LIMITS } from "./aiPromptPolicy.js";

const MIN_PDF_CHARS = 40;

const IMAGE_MIMES = new Set([
  "image/png",
  "image/jpeg",
  "image/jpg",
  "image/webp",
]);

const isAlterImageMime = (mimeType) =>
  IMAGE_MIMES.has(String(mimeType || "").toLowerCase());

/** 옛 형식은 읽지 못한다. 무엇으로 저장하면 되는지 알린다. */
const SAVE_AS = { xls: "xlsx", doc: "docx", ppt: "pptx" };
const uploadError = (code, message) => Object.assign(new Error(message), { status: 400, code });
const READ_ERRORS = {
  LOCKED: (name) => `"${name}"은 암호가 걸렸거나 배포용으로 잠긴 파일이라 읽을 수 없습니다. 잠금을 풀어 다시 첨부해 주세요.`,
  TOO_BIG: (name) => `"${name}"의 내용이 너무 큽니다. 필요한 부분만 나눠 첨부해 주세요.`,
};

/** 브라우저가 잘못된 mime을 줄 때 확장자로 보정 */
export const resolveAlterMime = (mimeType, originalName) => {
  const lower = String(originalName || "").toLowerCase();
  if (lower.endsWith(".pdf")) return "application/pdf";
  if (lower.endsWith(".docx")) {
    return "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
  }
  if (lower.endsWith(".xlsx") || lower.endsWith(".xlsm")) {
    return "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
  }
  if (lower.endsWith(".pptx")) {
    return "application/vnd.openxmlformats-officedocument.presentationml.presentation";
  }
  if (lower.endsWith(".hwpx")) return "application/hwp+zip";
  if (lower.endsWith(".hwp")) return "application/vnd.hancom.hwp";
  if (lower.endsWith(".md") || lower.endsWith(".markdown")) return "text/markdown";
  if (lower.endsWith(".csv")) return "text/csv";
  if (lower.endsWith(".txt")) return "text/plain";
  if (lower.endsWith(".json")) return "application/json";
  if (lower.endsWith(".png")) return "image/png";
  if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "image/jpeg";
  if (lower.endsWith(".webp")) return "image/webp";
  return String(mimeType || "").toLowerCase();
};

/**
 * 업로드된 Alter 첨부 처리.
 * 문서 → 텍스트 추출 / 이미지 → key 보관
 */
export const processAlterUpload = async ({
  buffer,
  mimeType,
  originalName,
  fileKey,
  fileSize,
  maxChars = PROMPT_LIMITS.DOCUMENT_DRAFT_SOURCE_CHARS,
}) => {
  const mime = resolveAlterMime(mimeType, originalName);
  const name = String(originalName || "첨부").trim() || "첨부";

  if (isAlterImageMime(mime)) {
    return {
      kind: "image",
      name,
      mimeType: mime,
      key: fileKey,
      fileSize: fileSize || 0,
    };
  }

  const extension = extensionOf(name);
  if (SAVE_AS[extension]) {
    throw uploadError("OLD_FORMAT", `.${extension} 파일은 읽지 못합니다. .${SAVE_AS[extension]}로 저장해 다시 첨부해 주세요.`);
  }

  let text = "";
  try {
    text = await documentText(buffer, { name, mimeType });
  } catch (err) {
    if (READ_ERRORS[err?.code]) throw uploadError(err.code, READ_ERRORS[err.code](name));
    const e = new Error(
      `"${name}"에서 텍스트를 추출하지 못했습니다. 다른 파일을 시도해 주세요.`
    );
    e.status = 400;
    e.code = "EXTRACT_FAILED";
    throw e;
  }

  text = String(text || "").trim();
  if (!text) {
    const e = new Error(`"${name}"에서 읽을 수 있는 텍스트가 없습니다.`);
    e.status = 400;
    e.code = "EMPTY_TEXT";
    throw e;
  }
  if (mime === "application/pdf" && text.length < MIN_PDF_CHARS) {
    const e = new Error(
      `"${name}"에서 글자를 거의 찾지 못했습니다. 스캔본이면 이미지로 첨부해 주세요.`
    );
    e.status = 400;
    e.code = "SCAN_PDF";
    throw e;
  }

  return {
    kind: "text",
    name,
    text: truncateText(text, maxChars),
    mimeType: mime,
    key: fileKey,
    fileSize: fileSize || 0,
  };
};

/**
 * 브라우저가 보낸 첨부에서 이 학원의 Alter 첨부 경로가 아닌 이미지를 뺀다.
 * 모든 학원이 같은 버킷을 쓰므로, 경로를 확인하지 않으면 다른 학원 파일을 모델에 넘길 수 있다.
 */
export const scopeAlterAttachments = (attachments, academyId) => {
  const prefix = `${academyId}/alter/`;
  return (Array.isArray(attachments) ? attachments : []).filter((a) => {
    if (a?.kind !== "image") return true;
    const key = String(a?.key || "");
    return Boolean(academyId) && key.startsWith(prefix) && !key.includes("..");
  });
};

const readObject = async (Key) => {
  const { fileBucket, fileS3 } = await import("../_s3/fileBucket.js");
  return fileS3.getObject({ Bucket: fileBucket, Key }).promise();
};

/**
 * Alter 이미지 첨부를 읽어 모델에 보낼 parts로 만든다. 모든 스킬·에이전트·활동 챗봇이 이 한 곳을 지난다.
 * 저장된 원본은 그대로 두고, 모델에 보낼 것만 받는 크기로 줄인다(alterModelImage.js). 읽지 못한 사진은 뺀다.
 */
export const loadAlterImageParts = async (attachments = [], { getObject = readObject } = {}) => {
  const images = (attachments || []).filter(
    (a) => a?.kind === "image" && a?.key
  );
  const parts = [];
  for (const img of images.slice(0, 3)) {
    try {
      const obj = await getObject(String(img.key));
      const { data, mimeType } = await imageForModel(Buffer.from(obj.Body));
      parts.push({
        type: "image",
        mimeType,
        data: data.toString("base64"),
        name: String(img.name || "image"),
      });
    } catch (err) {
      logger.warn(`alter image skipped: ${String(err?.message || err).slice(0, 120)}`);
    }
  }
  return parts;
};

export const attachmentsToSourceText = (attachments = []) =>
  (attachments || [])
    .filter((a) => a?.kind === "text" && a?.text)
    .map((a) => `### ${a.name || "첨부"}\n${a.text}`)
    .join("\n\n");

/**
 * 텍스트 프롬프트 + 이미지 parts로 multimodal user content 구성
 */
export const buildMultimodalUserContent = async (textPrompt, attachments = [], deps) => {
  const imageParts = await loadAlterImageParts(attachments, deps);
  // 읽지 못한 사진을 말없이 빼면 모델이 못 본 사진을 본 것처럼 쓴다. 모델을 부르기 전에 알린다.
  const given = (attachments || []).filter((a) => a?.kind === "image" && a?.key).slice(0, 3).length;
  if (imageParts.length < given) {
    throw Object.assign(new Error("첨부한 사진을 읽지 못했습니다. PNG나 JPG로 저장해 다시 첨부해 주세요."), { status: 400, code: AI_ERRORS.NEEDS_INPUT });
  }
  const text = String(textPrompt || "").trim();
  if (imageParts.length === 0) return text;
  const parts = [];
  if (text) parts.push({ type: "text", text });
  parts.push(
    ...imageParts.map((p) => ({
      type: "image",
      mimeType: p.mimeType,
      data: p.data,
    }))
  );
  return parts;
};
