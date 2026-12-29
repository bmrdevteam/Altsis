/**
 * 템플릿 수정(#2818): 작성자가 자기 템플릿의 이름·설명·분류·공유 범위를 고치고, 「내용 바꾸기」로 본문을 다시 담는다.
 * 누가 고칠 수 있는지와 무엇이 저장되는지는 services/templates.js가 정한다. 여기서는 요청을 읽고 응답을 쓴다.
 * 본문을 다시 담는 길은 저장과 같다(controllers/templates.js의 contentFromSource, services/templatePack.js의 packPayloadFromSchool).
 * @namespace APIs.TemplateAPI
 */
import mongoose from "mongoose";
import { logger } from "../log/logger.js";
import { FIELD_INVALID, PERMISSION_DENIED, __NOT_FOUND } from "../messages/index.js";
import { fail } from "../messages/sentences.js";
import { PACK, TEMPLATE_CATEGORIES } from "../constants/templates.js";
import { packPayloadFromSchool } from "../services/templatePack.js";
import * as store from "../services/templates.js";
import { contentFromSource, sendRefusal } from "./templates.js";
import { stoppedByNameCheck } from "./templateSharing.js";

const TITLE_MAX = 120;
const DESCRIPTION_MAX = 1000;

const isId = (value) => typeof value === "string" && mongoose.isValidObjectId(value);
const send = (res, status, message) => res.status(status).send({ message });

/**
 * 고칠 칸을 읽는다. 주지 않은 칸은 undefined(그대로 둔다). 틀린 값이면 그 칸의 이름을 invalid로 돌려준다.
 * @returns {{ invalid?: string, title?: string, description?: string, category?: string, scope?: string }}
 */
const readChanges = (body) => {
  const changes = {};
  if (body.title !== undefined) {
    const title = typeof body.title === "string" ? body.title.trim() : "";
    if (!title || title.length > TITLE_MAX) return { invalid: "title" };
    changes.title = title;
  }
  if (body.description !== undefined) {
    if (typeof body.description !== "string") return { invalid: "description" };
    changes.description = body.description.slice(0, DESCRIPTION_MAX);
  }
  if (body.category !== undefined) {
    if (!TEMPLATE_CATEGORIES.includes(body.category)) return { invalid: "category" };
    changes.category = body.category;
  }
  if (body.scope !== undefined) {
    if (!store.isTemplateScope(body.scope)) return { invalid: "scope" };
    changes.scope = body.scope;
  }
  return changes;
};

/**
 * 「내용 바꾸기」: 다시 담을 본문. 고르지 않았으면 빈 결과(본문은 그대로).
 * 보드 활동·관리자 양식·보드 문서는 같은 종류의 원본(body.source), 보드는 원본과 담을 활동·문서(body.activities · body.posts), 꾸러미는 지금 학교에서 다시 고른 것(body.school과 담을 것들).
 * @returns {Promise<{ content?: { payload: object, localPeople?: object|null }, error?: { status: number, body: object } }>}
 */
const readContent = async (user, template, body, title) => {
  if (template.kind === PACK) {
    if (body.school === undefined) return {};
    const { payload, error } = await packPayloadFromSchool(user, body, title);
    return error ? { error } : { content: { payload } };
  }
  if (body.source === undefined) return {};
  const { payload, localPeople, error } = await contentFromSource(user, template.kind, body.source, body);
  return error ? { error } : { content: { payload, localPeople } };
};

/**
 * @memberof APIs.TemplateAPI
 * @function UTemplate API
 * @description 작성자가 자기 템플릿을 고친다(#2818). 작성자가 아니면 403, 보이지 않는 템플릿은 404다. 준 칸만 바뀐다.
 *  - 이름·설명·분류·공유 범위: 범위는 나만 | 아카데미 | 전체 어느 쪽으로든 바꾼다. 「전체」가 되면 학원 안 사람 정보는 지운다.
 *  - 내용 바꾸기: 지금의 활동·양식(같은 종류)을 다시 담는다. 본문이 통째로 바뀌고 버전(revision)이 하나 오른다.
 *    꾸러미는 만들 때처럼 학교와 담을 것을 다시 고른다.
 * 학원 안팎에 보이는 채로(「아카데미」·「전체」) 범위를 넓히거나 이름·설명·내용을 바꾸면 이름 검사 문턱을 거친다:
 * 본문에 사람 정보가 있고 acceptNameCheck가 없으면 아무것도 쓰지 않고 409 { message, nameCheck }.
 *
 * @param {"PUT"} req.method
 * @param {"/templates/:_id"} req.url
 * @param {string} [req.body.title]
 * @param {string} [req.body.description]
 * @param {"request"|"lesson"|"record"|"survey"|"etc"} [req.body.category] - 보드 활동일 때만 저장한다
 * @param {"private"|"school"|"global"} [req.body.scope]
 * @param {string} [req.body.source] - 내용 바꾸기(보드 활동·관리자 양식): 다시 담을 원본의 _id. 템플릿과 같은 종류여야 한다
 * @param {string} [req.body.school] - 내용 바꾸기(꾸러미): 다시 고를 학교의 _id. season · formArchive · formEvaluation · forms는 만들 때와 같다
 * @param {boolean} [req.body.acceptNameCheck] - 이름 검사에서 찾은 것을 보고 그대로 진행
 * @param {Object} res.template - 본문을 뺀 템플릿
 */
export const update = async (req, res) => {
  try {
    const template = isId(req.params._id) ? await store.findVisibleTemplate(req.user, req.params._id) : null;
    if (!template) return send(res, 404, __NOT_FOUND("template"));
    if (!store.canUseTemplateKind(req.user, template.kind) || !store.canEditTemplate(req.user, template)) return send(res, 403, PERMISSION_DENIED);
    const body = req.body || {};
    const { invalid, ...changes } = readChanges(body);
    if (invalid) return send(res, 400, FIELD_INVALID(invalid));

    const title = changes.title ?? template.title;
    const description = changes.description ?? template.description ?? "";
    const { content, error } = await readContent(req.user, template, body, title);
    if (error) return res.status(error.status).send(error.body);

    const scope = changes.scope ?? template.scope;
    const shownChanged = !!content || title !== template.title || description !== (template.description ?? "") || store.widensScope(template.scope, scope);
    if (scope !== "private" && shownChanged) {
      const checked = { academyId: req.user.academyId, title, description, payload: content ? content.payload : template.payload };
      if (await stoppedByNameCheck(req, res, checked)) return undefined;
    }

    const { template: updated, tooLarge, notFound } = await store.updateTemplate(req.user, template, { ...changes, content });
    if (tooLarge) return send(res, 413, FIELD_INVALID("payload"));
    if (notFound) return send(res, 404, __NOT_FOUND("template"));
    return res.status(200).send({ template: updated });
  } catch (err) {
    if (sendRefusal(res, err)) return undefined;
    logger.error(err.message);
    return fail(res, 500, "serverError");
  }
};
