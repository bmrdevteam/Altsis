/**
 * 학교 서명(직인·교장 서명 등) — 학교 관리자가 등록하고, 양식에 자리를 넣은 문서에만 발급할 때 붙는다.
 *
 * - 원본은 비공개 파일(`{academyId}/docsign/…`)이고 학교 관리자만 연다. 발급 전 화면에는 이름만 나간다.
 * - 발급할 때 발급본 전용 사본을 뜬다. 서명을 바꾸거나 지워도 이미 발급한 문서는 그때의 서명 그대로다.
 * - 자리는 있는데 서명이 없거나 사본을 못 뜨면 발급하지 않는다(서명 빠진 문서가 나가지 않게).
 */
import crypto from "crypto";
import { logger } from "../log/logger.js";
import { DocIssueSetting, Form } from "../models/index.js";
import { fileBucket, fileS3, signUrlForView } from "../_s3/fileBucket.js";
import { sentence, sentenceError } from "../messages/sentences.js";
import { isAcademyFileKey } from "../utils/academyFileKey.js";
import { formSignLabels } from "./docIssueInfo.js";

const FOLDER = "docsign";
const EXT = Object.freeze({ "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp" });
export const SIGN_MAX_BYTES = 2 * 1024 * 1024;
export const SIGN_HEIGHTS = Object.freeze([12, 18, 27]);
const LABEL_MAX = 30;
const SIGNS_MAX = 30;

/** 파일 앞머리로 본 진짜 그림 형식. 이름이나 보낸 형식만 믿지 않는다. */
export const imageTypeOf = (buffer) => {
  if (!Buffer.isBuffer(buffer) || buffer.length < 12) return null;
  if (buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "image/png";
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return "image/jpeg";
  if (buffer.toString("latin1", 0, 4) === "RIFF" && buffer.toString("latin1", 8, 12) === "WEBP") return "image/webp";
  return null;
};

/** 서명 이름. 양식의 자료 경로(`학교//issue//sign//이름`)에 들어가므로 `/`를 쓸 수 없다. */
export const cleanSignLabel = (raw) => {
  const label = String(raw ?? "").replace(/\s+/g, " ").trim();
  return label && label.length <= LABEL_MAX && !label.includes("/") ? label : null;
};

export const loadSetting = (academyId, schoolId) => DocIssueSetting(academyId).findOne({ school: schoolId }).lean();

/** 설정 화면에 보낼 모양(학교 관리자만). */
export const signView = (sign) => ({ label: sign.label, height: sign.height, url: signUrlForView(sign.key) });

const removeFile = (key) =>
  fileS3
    .deleteObject({ Bucket: fileBucket, Key: key })
    .promise()
    .catch((err) => logger.warn(`doc sign file delete failed: ${err?.message || err}`));

/**
 * 서명을 등록하거나(새 이름), 같은 이름의 그림을 바꾼다(replace).
 * @returns {Promise<{ ok: true } | { ok: false, status: number, message: string }>}
 */
export const saveSign = async ({ academyId, schoolId, label: raw, height, replace, file, user }) => {
  const label = cleanSignLabel(raw);
  if (!label) return { ok: false, status: 400, ...sentence("docSignName", { n: LABEL_MAX }) };
  const type = imageTypeOf(file?.buffer);
  if (!type) return { ok: false, status: 400, ...sentence("docSignImage") };

  const setting = await loadSetting(academyId, schoolId);
  const before = (setting?.signs || []).find((sign) => sign.label === label);
  if (before && !replace) return { ok: false, status: 409, ...sentence("docSignExists") };
  if (!before && replace) return { ok: false, status: 404, ...sentence("docSignMissing", { label }) };
  if (!before && (setting?.signs || []).length >= SIGNS_MAX) return { ok: false, status: 409, ...sentence("docSignMax", { n: SIGNS_MAX }) };

  const key = `${academyId}/${FOLDER}/${schoolId}/${crypto.randomUUID()}.${EXT[type]}`;
  await fileS3.putObject({ Bucket: fileBucket, Key: key, Body: file.buffer, ContentType: type, ACL: "private" }).promise();
  const next = {
    label,
    key,
    height: SIGN_HEIGHTS.includes(height) ? height : before?.height || 18,
    originalName: String(file.originalname || "").slice(0, 200),
    updatedBy: { userId: user.userId, userName: user.userName },
    updatedAt: new Date(),
  };
  const Setting = DocIssueSetting(academyId);
  // 읽은 뒤 다른 관리자가 같은 이름을 바꿨으면 조건에 걸려 쓰이지 않는다.
  let saved;
  if (before) {
    saved = await Setting.updateOne({ school: schoolId, signs: { $elemMatch: { label, key: before.key } } }, { $set: { "signs.$": next } });
  } else {
    await Setting.updateOne({ school: schoolId }, { $setOnInsert: { school: schoolId } }, { upsert: true });
    saved = await Setting.updateOne({ school: schoolId, "signs.label": { $ne: label } }, { $push: { signs: next } });
  }
  if (!saved.modifiedCount) {
    await removeFile(key);
    return { ok: false, status: 409, ...sentence("docSignExists") };
  }
  if (before) await removeFile(before.key);
  return { ok: true };
};

export const resizeSign = async ({ academyId, schoolId, label, height }) => {
  if (!SIGN_HEIGHTS.includes(height)) return { ok: false, status: 400, ...sentence("docNoRuleInvalid") };
  const saved = await DocIssueSetting(academyId).updateOne({ school: schoolId, "signs.label": label }, { $set: { "signs.$.height": height } });
  return saved.matchedCount ? { ok: true } : { ok: false, status: 404, ...sentence("docSignMissing", { label }) };
};

/** 이 서명 자리가 든, 보관하지 않은 출력 양식의 이름 하나(없으면 null). */
const formUsing = async (academyId, schoolKey, label) => {
  const forms = Form(academyId).find({ type: "print", archived: { $ne: true } }).select("title data").lean().cursor();
  for await (const form of forms) {
    if (formSignLabels(form.data, schoolKey).includes(label)) return form.title;
  }
  return null;
};

/** 서명을 지운다. 양식이 쓰고 있으면 지우지 않는다(그 양식이 발급되지 않게 되므로). */
export const removeSign = async ({ academyId, school, label }) => {
  const setting = await loadSetting(academyId, school._id);
  const sign = (setting?.signs || []).find((one) => one.label === label);
  if (!sign) return { ok: false, status: 404, ...sentence("docSignMissing", { label: String(label) }) };
  const form = await formUsing(academyId, school.schoolId, label);
  if (form) return { ok: false, status: 409, ...sentence("docSignInUse", { form }) };
  await DocIssueSetting(academyId).updateOne({ school: school._id }, { $pull: { signs: { label } } });
  await removeFile(sign.key);
  return { ok: true };
};

/**
 * 이 양식을 발급하는 데 필요한 서명. 하나라도 등록돼 있지 않으면 까닭을 담아 던진다.
 * 결재의 마지막 승인도 승인을 적기 전에 이것을 부른다.
 * @param {{ form: object, schoolKey: string, setting: object|null }} args schoolKey는 School.schoolId(양식 경로의 맨 앞)
 * @returns {object[]} 저장된 서명들
 */
export const signsForForm = ({ form, schoolKey, setting }) =>
  formSignLabels(form?.data, schoolKey).map((label) => {
    const sign = (setting?.signs || []).find((one) => one.label === label);
    if (!sign) throw sentenceError("docSignMissing", { label }, { status: 409 });
    return sign;
  });

/**
 * 서명을 발급본 사본으로 뜬다. 자료 사진과 달리 못 뜨면 발급을 멈춘다.
 * @param {{ academyId: string, signs: object[], keyOf: (index: number, sourceKey: string) => string, copy: (source: string, target: string) => Promise<unknown> }} args
 * @returns {Promise<{ signs: Record<string, object>, files: object[] }>}
 */
export const copySigns = async ({ academyId, signs, keyOf, copy }) => {
  const out = {};
  const files = [];
  for (const [index, sign] of signs.entries()) {
    if (!isAcademyFileKey(academyId, FOLDER, sign.key)) throw sentenceError("docSignMissing", { label: sign.label }, { status: 409 });
    const key = keyOf(index, sign.key);
    await copy(sign.key, key);
    out[sign.label] = { key, originalName: sign.label, height: sign.height };
    files.push({ key, source: sign.key, label: "sign", fieldLabel: sign.label, originalName: sign.originalName });
  }
  return { signs: out, files };
};
