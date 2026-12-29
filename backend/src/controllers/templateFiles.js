/**
 * 템플릿 파일(#2804): 템플릿 하나를 파일로 내려받기, 파일을 올려 템플릿으로 저장하기, 저장소의 기본 템플릿과 맞추기.
 * 파일을 읽고 쓰는 일은 변환기(services/templateConverter/templateFile.js)가 한다 — 올린 본문은 종류마다의 받기 검사를 거친다.
 * 누구에게 보이는지와 「없을 때만 넣기」는 services/templates.js가 정한다. 여기서는 요청을 읽고 응답을 쓴다.
 * @namespace APIs.TemplateAPI
 */
import mongoose from "mongoose";
import { logger } from "../log/logger.js";
import { FIELD_INVALID, FIELD_IN_USE, FIELD_REQUIRED, PERMISSION_DENIED, __NOT_FOUND } from "../messages/index.js";
import { fail } from "../messages/sentences.js";
import { GLOBAL_SCOPE } from "../constants/templates.js";
import { exportTemplateFile, readTemplateFile } from "../services/templateConverter/templateFile.js";
import { applyDefaultTemplates, planDefaultTemplates } from "../services/templateDefaults.js";
import * as store from "../services/templates.js";
import { sendRefusal } from "./templates.js";
import { stoppedByNameCheck } from "./templateSharing.js";

const isId = (value) => typeof value === "string" && mongoose.isValidObjectId(value);
const send = (res, status, message) => res.status(status).send({ message });
const { isOwner, canUseTemplateKind: canUseKind } = store;

/**
 * @memberof APIs.TemplateAPI
 * @function RTemplateFile API
 * @description 보이는 템플릿 하나를 파일(JSON)로 준다. 종류·언어·버전·이름·설명·본문만 담는다.
 * 만든 학원, 만든 사람, 학원 안 사람 정보, 범위는 담지 않는다(본문에는 처음부터 사람이 없다).
 * 보이지 않는 템플릿은 404, 관리자 양식·꾸러미 종류는 학교 관리자(와 소유자)에게만 준다.
 *
 * @param {"GET"} req.method
 * @param {"/templates/:_id/file"} req.url
 * @param {Object} res.file - { format: "altsis-template", kind, locale, version, title, description, payload }
 */
export const download = async (req, res) => {
  try {
    const template = isId(req.params._id) ? await store.findTemplateForPreview(req.user, req.params._id) : null;
    if (!template) return send(res, 404, __NOT_FOUND("template"));
    if (!canUseKind(req.user, template.kind)) return send(res, 403, PERMISSION_DENIED);
    return res.status(200).send({ file: exportTemplateFile(template) });
  } catch (err) {
    if (sendRefusal(res, err)) return undefined;
    logger.error(err.message);
    return fail(res, 500, "serverError");
  }
};

/**
 * 올릴 범위. 소유자는 학원이 없어 「전체」로만, 학원의 사람은 어느 범위로든 올린다(#2818: 「전체」도 바로 된다).
 * @returns {{ scope?: string, status?: number, message?: string }}
 */
const uploadScopeOf = (user, asked) => {
  const scope = asked ?? (isOwner(user) ? GLOBAL_SCOPE : "private");
  if (!store.isTemplateScope(scope)) return { status: 400, message: FIELD_INVALID("scope") };
  if (isOwner(user) && scope !== GLOBAL_SCOPE) return { status: 403, message: PERMISSION_DENIED };
  return { scope };
};

/**
 * @memberof APIs.TemplateAPI
 * @function CTemplateFile API
 * @description 파일을 올려 템플릿으로 저장한다. 받는 파일: 템플릿 파일(RTemplateFile이 준 것), 보드 활동 내려받기 파일(#2778),
 * 관리자 양식 파일(type·title·data), 꾸러미 파일. 본문은 변환기의 받기 검사를 거친 뒤 「템플릿」 쓰임으로 다시 내보내 저장한다 —
 * 파일에 사람 정보(결재자·회람 대상·멤버)·첨부·날짜가 적혀 있어도 본문에 남지 않는다. 틀린 파일은 400이다.
 * 학원의 사람은 「나만」·「아카데미」·「전체」로, 소유자는 「전체」로만 올린다(그 밖은 403). 종류마다의 권한은 저장과 같다(관리자 양식·꾸러미는 학교 관리자).
 * 같은 범위에 같은 이름·종류·언어가 있으면 덮어쓰지 않고 409다. 「나만」이 아니면 이름 검사 문턱(#2801)을 거친다.
 *
 * @param {"POST"} req.method
 * @param {"/templates/file"} req.url
 * @param {Object} req.body.file - 파일을 JSON으로 읽은 값
 * @param {"private"|"school"|"global"} [req.body.scope] - 없으면 소유자는 「전체」, 그 밖은 「나만」
 * @param {boolean} [req.body.acceptNameCheck] - 이름 검사에서 찾은 것을 보고 그대로 진행
 * @param {Object} res.template - 본문을 뺀 템플릿
 */
export const upload = async (req, res) => {
  try {
    const body = req.body || {};
    if (body.file === undefined || body.file === null) return send(res, 400, FIELD_REQUIRED("file"));
    const { scope, status, message } = uploadScopeOf(req.user, body.scope);
    if (!scope) return send(res, status, message);
    const read = readTemplateFile(body.file);
    if (!canUseKind(req.user, read.kind)) return send(res, 403, PERMISSION_DENIED);
    if (scope !== "private" && (await stoppedByNameCheck(req, res, { academyId: req.user.academyId, ...read }))) return undefined;
    const { template, exists, tooLarge } = await store.addTemplateIfNew({ user: req.user, ...read, scope });
    if (tooLarge) return send(res, 413, FIELD_INVALID("payload"));
    if (exists) return send(res, 409, FIELD_IN_USE("title"));
    return res.status(200).send({ template });
  } catch (err) {
    if (sendRefusal(res, err)) return undefined;
    logger.error(err.message);
    return fail(res, 500, "serverError");
  }
};

/**
 * @memberof APIs.TemplateAPI
 * @function RDefaultTemplates API
 * @description 저장소의 기본 템플릿과 「전체」를 견준 계획: 넣을 것, 내용이 달라 바꿀 수 있는 것, 이제 기본 템플릿이 아니라 뺄 수 있는 것. 소유자만 본다.
 * 아무것도 쓰지 않는다.
 *
 * @param {"GET"} req.method
 * @param {"/templates/defaults"} req.url
 * @param {Object} res.plan - { add: { kind, title }[], update: TTemplate[], remove: TTemplate[] } — update·remove에는 untouched(넣은 뒤 고치지 않았는지)가 붙는다
 */
export const planDefaults = async (req, res) => {
  try {
    if (!isOwner(req.user)) return send(res, 403, PERMISSION_DENIED);
    return res.status(200).send({ plan: await planDefaultTemplates(req.user) });
  } catch (err) {
    logger.error(err.message);
    return fail(res, 500, "serverError");
  }
};

const idsOf = (value) => (Array.isArray(value) ? value.filter(isId) : []);

/**
 * @memberof APIs.TemplateAPI
 * @function CDefaultTemplates API
 * @description 저장소의 기본 템플릿(backend/seed/templates/) 가운데 없는 것을 「전체」로 넣고, 고른 것을 바꾸고 뺀다. 소유자만 한다.
 * 고른 것이 없으면 넣기만 한다(있는 것은 그대로다). 계획(RDefaultTemplates)에 없는 번호는 무시한다.
 *
 * @param {"POST"} req.method
 * @param {"/templates/defaults"} req.url
 * @param {string[]} [req.body.update] - 지금의 기본 템플릿으로 내용을 바꿀 템플릿
 * @param {string[]} [req.body.remove] - 뺄 템플릿
 * @param {Object} res.result - { items: { key, action, kind?, title?, status: "done"|"skipped"|"failed" }[] }
 */
export const applyDefaults = async (req, res) => {
  try {
    if (!isOwner(req.user)) return send(res, 403, PERMISSION_DENIED);
    const { update, remove } = req.body || {};
    return res.status(200).send({ result: await applyDefaultTemplates(req.user, { update: idsOf(update), remove: idsOf(remove) }) });
  } catch (err) {
    logger.error(err.message);
    return fail(res, 500, "serverError");
  }
};
