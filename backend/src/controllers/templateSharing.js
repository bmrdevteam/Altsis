/**
 * 템플릿 나누기(#2801): 「전체」로 올리기·내리기(소유자), 「공개 요청」(학원), 그리고 그 앞의 이름 검사 문턱.
 * 누가 무엇을 보고 바꿀 수 있는지는 services/templates.js가 정한다. 여기서는 요청을 읽고 응답을 쓴다.
 * @namespace APIs.TemplateAPI
 */
import mongoose from "mongoose";
import { logger } from "../log/logger.js";
import { FIELD_INVALID, FIELD_REQUIRED, PERMISSION_DENIED, __NOT_FOUND } from "../messages/index.js";
import { fail } from "../messages/sentences.js";
import { GLOBAL_SCOPE, PUBLISH_REQUEST_SCOPE } from "../constants/templates.js";
import * as store from "../services/templates.js";
import { ROOT_ACADEMY_ID } from "../utils/ownerBootstrap.js";
import { checkTemplateNames } from "../services/templateNameCheck.js";

const isId = (value) => typeof value === "string" && mongoose.isValidObjectId(value);
const send = (res, status, message) => res.status(status).send({ message });
const { isOwner, canUseTemplateKind: canUseKind } = store;

/** 이름 검사(#2801)에서 찾은 것이 있어 멈췄을 때의 응답 글. 화면은 nameCheck를 보여 주고, 「그대로 진행」이면 acceptNameCheck와 함께 다시 보낸다. */
export const NAME_CHECK_FOUND = "TEMPLATE_NAME_CHECK_FOUND";

/**
 * 이름 검사 문턱(#2801): 학원 안팎으로 나누기 전에 본문에 든 사람 정보를 찾는다.
 * 찾은 것이 있고 「그대로 진행」(body.acceptNameCheck)을 고르지 않았으면 409로 보여 주고 true를 돌려준다(부르는 쪽은 거기서 멈춘다).
 * 「우리 학교」 저장, 공개 요청, 소유자의 「전체」 올리기가 모두 이 한 곳을 거친다.
 * @param {{ academyId: string, title?: string, description?: string, payload: unknown }} template 사용자는 만든 학원(academyId)의 것으로 찾는다
 */
export const stoppedByNameCheck = async (req, res, template) => {
  if (req.body?.acceptNameCheck === true) return false;
  const nameCheck = await checkTemplateNames(template);
  if (nameCheck.findings.length === 0) return false;
  res.status(409).send({ message: NAME_CHECK_FOUND, nameCheck });
  return true;
};

/**
 * @memberof APIs.TemplateAPI
 * @function UTemplateScope API
 * @description 템플릿을 「전체」로 올리거나 「우리 학교」로 내린다(#2798 꾸러미, #2801 보드 활동·관리자 양식). 소유자만 한다.
 * 올릴 수 있는 것은 학원이 공개 요청을 한 「우리 학교」 템플릿과 「우리 학교」 꾸러미다(그 밖은 소유자에게 보이지 않아 404).
 * 올리기 전에 이름 검사를 한다: 본문에 사람 정보가 있고 acceptNameCheck가 없으면 올리지 않고 409 { message, nameCheck }.
 * 「전체」 템플릿은 모든 학원에 보이고 적용된다. 만든 사람의 이름과 학원 안 사람 정보는 학원 밖으로 나가지 않는다.
 *
 * @param {"PUT"} req.method
 * @param {"/templates/:_id/scope"} req.url
 * @param {"global"|"school"} req.body.scope
 * @param {boolean} [req.body.acceptNameCheck] - 이름 검사에서 찾은 것을 보고 그대로 올린다
 * @param {Object} res.template - 본문과 만든 사람을 뺀 템플릿
 */
export const updateScope = async (req, res) => {
  try {
    if (!isOwner(req.user)) return send(res, 403, PERMISSION_DENIED);
    const scope = req.body?.scope;
    if (!scope) return send(res, 400, FIELD_REQUIRED("scope"));
    if (scope !== GLOBAL_SCOPE && scope !== "school") return send(res, 400, FIELD_INVALID("scope"));
    const found = isId(req.params._id) ? await store.findOwnerTemplate(req.params._id) : null;
    if (!found) return send(res, 404, __NOT_FOUND("template"));
    // 소유자가 파일로 올린 템플릿(#2804)은 돌아갈 학원이 없어 내릴 수 없다(지운다).
    if (scope !== GLOBAL_SCOPE && found.academyId === ROOT_ACADEMY_ID) return send(res, 400, FIELD_INVALID("scope"));
    if (scope === GLOBAL_SCOPE && found.scope !== GLOBAL_SCOPE && (await stoppedByNameCheck(req, res, found))) return undefined;
    const { template } = await store.setTemplateScope(req.params._id, scope);
    if (!template) return send(res, 404, __NOT_FOUND("template"));
    return res.status(200).send({ template });
  } catch (err) {
    logger.error(err.message);
    return fail(res, 500, "serverError");
  }
};

/**
 * @memberof APIs.TemplateAPI
 * @function UTemplatePublishRequest API
 * @description 「우리 학교」 템플릿을 「전체」로 올려 달라고 소유자에게 요청하거나 요청을 거둔다(#2801).
 * 만든 사람과 학원 관리자가 한다. 소유자는 거두기(거절)만 한다. 「우리 학교」가 아닌 템플릿은 400이다.
 * 요청하기 전에 이름 검사를 한다: 본문에 사람 정보가 있고 acceptNameCheck가 없으면 요청하지 않고 409 { message, nameCheck }.
 *
 * @param {"PUT"} req.method
 * @param {"/templates/:_id/publish-request"} req.url
 * @param {boolean} req.body.requested
 * @param {boolean} [req.body.acceptNameCheck]
 * @param {Object} res.template - 본문을 뺀 템플릿
 */
export const updatePublishRequest = async (req, res) => {
  try {
    const requested = req.body?.requested;
    if (typeof requested !== "boolean") return send(res, 400, FIELD_INVALID("requested"));
    const found = isId(req.params._id) ? await store.findVisibleTemplate(req.user, req.params._id) : null;
    if (!found) return send(res, 404, __NOT_FOUND("template"));
    if (found.scope !== PUBLISH_REQUEST_SCOPE) return send(res, 400, FIELD_INVALID("scope"));
    if (!canUseKind(req.user, found.kind) || !store.canRequestPublish(req.user, found, requested)) return send(res, 403, PERMISSION_DENIED);
    if (requested && (await stoppedByNameCheck(req, res, found))) return undefined;
    const template = await store.setPublishRequest(req.user, req.params._id, requested);
    if (!template) return send(res, 404, __NOT_FOUND("template"));
    return res.status(200).send({ template });
  } catch (err) {
    logger.error(err.message);
    return fail(res, 500, "serverError");
  }
};
