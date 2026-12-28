/**
 * DocSettingAPI namespace — 학교의 문서번호 규칙과 서명. 모두 그 학교의 관리자만 쓴다.
 * @namespace APIs.DocSettingAPI
 *
 * GET    /doc-settings?school                 { rule, next: { "<새로 시작하는 달>": { year, seq } }, signs[{ label, height, url }] }
 * PUT    /doc-settings/number                 { school, rule: { format, digits, startMonth }, next? }
 * POST   /doc-settings/signs?school&label…    그림 파일(multipart file). replace=1이면 같은 이름의 그림을 바꾼다
 * PUT    /doc-settings/signs                  { school, label, height }
 * DELETE /doc-settings/signs?school&label
 */
import multer from "multer";
import { logger } from "../log/logger.js";
import { DocIssueSetting, School } from "../models/index.js";
import { FIELD_INVALID, LIMIT_FILE_SIZE, PERMISSION_DENIED, __NOT_FOUND } from "../messages/index.js";
import { bodyOf, fail } from "../messages/sentences.js";
import { requestTimeZone } from "../services/academyTimeZone.js";
import { isId } from "../services/docAccess.js";
import { nextNumbers, readRule, sanitizeRule, setNextSeq } from "../services/docNumber.js";
import { SIGN_MAX_BYTES, loadSetting, removeSign, resizeSign, saveSign, signView } from "../services/docSigns.js";
import { isSchoolManager } from "../utils/schoolManager.js";

const receive = multer({ storage: multer.memoryStorage(), limits: { files: 1, fileSize: SIGN_MAX_BYTES } }).single("file");

const serverFail = (res, err) => {
  logger.error(err?.message || String(err));
  return fail(res, 500, "serverError");
};

/** 요청한 학교. 그 학교의 관리자가 아니면 답을 보내고 null. */
const managedSchool = async (req, res, id) => {
  if (!isId(id)) {
    res.status(400).send({ message: FIELD_INVALID("school") });
    return null;
  }
  if (!isSchoolManager(req.user, id)) {
    res.status(403).send({ message: PERMISSION_DENIED });
    return null;
  }
  const school = await School(req.user.academyId).findById(id).select("schoolId").lean();
  if (!school) res.status(404).send({ message: __NOT_FOUND("school") });
  return school;
};

const sendSetting = async (req, res, school) => {
  const { academyId } = req.user;
  const setting = await loadSetting(academyId, school._id);
  return res.status(200).send({
    rule: readRule(setting?.number),
    next: await nextNumbers(academyId, school._id, setting?.number, new Date(), await requestTimeZone(req)),
    signs: (setting?.signs || []).map(signView),
  });
};

/** 학교를 확인하고 일을 한 뒤 바뀐 설정을 돌려준다. */
const change = (idOf, work) => async (req, res) => {
  try {
    const school = await managedSchool(req, res, idOf(req));
    if (!school) return undefined;
    const result = await work(req, school);
    if (!result.ok) return res.status(result.status).send(bodyOf(result));
    return await sendSetting(req, res, school);
  } catch (err) {
    return serverFail(res, err);
  }
};
const inBody = (req) => req.body?.school;
const inQuery = (req) => req.query?.school;

/** @memberof APIs.DocSettingAPI @function RDocSetting API */
export const find = change(inQuery, async () => ({ ok: true }));

/** @memberof APIs.DocSettingAPI @function UDocNumberRule API — 이미 발급한 번호는 바뀌지 않는다. */
export const updateNumber = change(inBody, async (req, school) => {
  const { academyId } = req.user;
  const checked = sanitizeRule(req.body?.rule);
  if (!checked.ok) return { status: 400, ...checked };
  const rule = checked.value;
  const zone = await requestTimeZone(req);
  const at = new Date();
  const saved = readRule((await loadSetting(academyId, school._id))?.number);
  // 이어 가기로 바꾸면 지금 세던 번호의 뒤부터 센다. 다음 번호를 직접 정했으면 그 값이다.
  let next = req.body?.next;
  if (next === undefined && rule.startMonth === 0 && saved.startMonth !== 0) {
    next = (await nextNumbers(academyId, school._id, saved, at, zone))[saved.startMonth].seq;
  }
  if (next !== undefined) {
    const set = await setNextSeq({ academyId, schoolId: school._id, rule, next, at, zone });
    if (!set.ok) return set;
  }
  await DocIssueSetting(academyId).updateOne({ school: school._id }, { $set: { number: rule } }, { upsert: true });
  return { ok: true };
});

/** @memberof APIs.DocSettingAPI @function CDocSign API — 권한을 먼저 보고 파일을 받는다. */
export const uploadSign = async (req, res) => {
  try {
    if (!(await managedSchool(req, res, inQuery(req)))) return undefined;
  } catch (err) {
    return serverFail(res, err);
  }
  return receive(req, res, (err) => {
    if (err?.code === "LIMIT_FILE_SIZE") return res.status(409).send({ message: LIMIT_FILE_SIZE });
    if (err) return fail(res, 400, "docSignImage");
    return change(inQuery, (request, school) =>
      saveSign({
        academyId: request.user.academyId,
        schoolId: school._id,
        label: request.query.label,
        height: Number(request.query.height) || undefined,
        replace: request.query.replace === "1",
        file: request.file,
        user: request.user,
      })
    )(req, res);
  });
};

/** @memberof APIs.DocSettingAPI @function UDocSign API */
export const updateSign = change(inBody, (req, school) =>
  resizeSign({ academyId: req.user.academyId, schoolId: school._id, label: String(req.body?.label ?? ""), height: req.body?.height })
);

/** @memberof APIs.DocSettingAPI @function DDocSign API */
export const deleteSign = change(inQuery, (req, school) =>
  removeSign({ academyId: req.user.academyId, school, label: String(req.query?.label ?? "") })
);
