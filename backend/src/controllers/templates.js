/**
 * TemplateAPI namespace
 * @namespace APIs.TemplateAPI
 * @see TTemplate in {@link Models.Template}
 * @description 공용 템플릿 저장·목록·적용·삭제(#2778). 본문은 변환기(services/templateConverter)가 만들고 읽는다.
 * 보이는 범위는 services/templates.js의 visibleTemplateFilter 한 곳이 정한다(다른 학원의 템플릿은 404).
 */
import mongoose from "mongoose";
import { logger } from "../log/logger.js";
import { FIELD_INVALID, FIELD_IN_USE, FIELD_REQUIRED, PERMISSION_DENIED, __NOT_FOUND } from "../messages/index.js";
import { bodyOf, fail } from "../messages/sentences.js";
import { Form, School } from "../models/index.js";
import { ADMIN_FORM_TYPES, BOARD_ACTIVITY, GLOBAL_SCOPE, PACK, TEMPLATE_FORMAT_VERSION } from "../constants/templates.js";
import { canManageForm, canModifyForm } from "../services/altForms.js";
import { findLiveBoard, loadLiveFormBoard } from "../services/liveFormBoard.js";
import { requestTimeZone } from "../services/academyTimeZone.js";
import { receiveBoardActivity, refusalOfConverterError } from "../services/boardActivityTransfer.js";
import { receiveAdminForm } from "../services/adminFormTransfer.js";
import { exportForTransfer, isAdminFormKind } from "../services/templateConverter/index.js";
import { collectBoardActivityPeople } from "../services/templateConverter/boardActivityPeople.js";
import { canRemoveTemplate, findTemplateForPreview, findVisibleTemplate, isOwner, isTemplateKind, isTemplateSaveScope, isTemplateScope, listTemplates, payloadForApply, removeTemplate, saveTemplate, setPackScope } from "../services/templates.js";
import { applyPack, packPayloadFromSchool, previewPackApply } from "../services/templatePack.js";
import { hasAnySchoolManagerRole } from "../utils/schoolManager.js";

const isId = (value) => typeof value === "string" && mongoose.isValidObjectId(value);
const send = (res, status, message) => res.status(status).send({ message });

/**
 * 관리자 양식(시간표·강의계획서·출력)과 꾸러미는 양식 화면과 같이 학교 관리자만 다룬다. 꾸러미는 대상 학교의 관리자인지도 서비스가 본다.
 * 소유자는 꾸러미만 본다(#2798: 「전체」 꾸러미 관리, 학원 추가). 소유자에게 무엇이 보이는지는 visibleTemplateFilter가 정한다.
 */
const canUseKind = (user, kind) => (isOwner(user) ? kind === PACK : kind === BOARD_ACTIVITY || hasAnySchoolManagerRole(user));

/** 변환기·옮기기 서비스의 거절을 응답으로. 거절이 아니면 false. */
const sendRefusal = (res, err) => {
  const refusal = err?.status && err.body ? err : refusalOfConverterError(err);
  if (!refusal || refusal.status >= 500) return false;
  res.status(refusal.status).send(refusal.body);
  return true;
};

/**
 * 템플릿으로 저장할 원본을 찾아 권한을 본다.
 * 보드 활동은 내려받기와 같은 권한(수정할 수 있는 사람), 관리자 양식은 학교 관리자.
 * @returns {Promise<{ source?: object, error?: { status: number, body: object } }>}
 */
const loadSource = async (user, kind, sourceId) => {
  if (!canUseKind(user, kind)) return { error: { status: 403, body: { message: PERMISSION_DENIED } } };
  if (kind === BOARD_ACTIVITY) {
    const { form, board, error } = await loadLiveFormBoard(user.academyId, sourceId);
    if (error) return { error: { status: error.status, body: bodyOf(error) } };
    if (!canModifyForm(form, board, user)) return { error: { status: 403, body: { message: PERMISSION_DENIED } } };
    return { source: form };
  }
  const form = await Form(user.academyId).findOne({ _id: sourceId, type: kind });
  if (!form) return { error: { status: 404, body: { message: __NOT_FOUND("form") } } };
  return { source: form };
};

/**
 * 꾸러미 만들기(#2791): 지금 학교의 설정에서 고른 기록 양식·평가 항목·관리자 양식을 한 묶음으로 저장한다(그 학교의 학교 관리자).
 * body: { kind: "pack", title, scope?, description?, school, season?, formArchive?: 이름[], formEvaluation?: 이름[], forms?: _id[] }
 */
const createPack = async (req, res, scope) => {
  if (!canUseKind(req.user, PACK)) return send(res, 403, PERMISSION_DENIED);
  const title = String(req.body.title || "").trim();
  if (!title) return send(res, 400, FIELD_REQUIRED("title"));
  if (title.length > 120) return send(res, 400, FIELD_INVALID("title"));
  const { payload, error } = await packPayloadFromSchool(req.user, req.body, title);
  if (error) return res.status(error.status).send(error.body);
  const description = String(req.body.description ?? "").slice(0, 1000);
  const { template, tooLarge } = await saveTemplate({ user: req.user, kind: PACK, title, description, scope, payload });
  if (tooLarge) return send(res, 413, FIELD_INVALID("payload"));
  return res.status(200).send({ template });
};

/**
 * @memberof APIs.TemplateAPI
 * @function CTemplate API
 * @description 양식을 템플릿으로 저장한다. 응답·사람 정보·첨부 파일 키·날짜는 변환기가 본문에서 뺀다.
 * 보드 활동의 결재자·회람 대상·결재 그룹 구성원은 본문과 따로 보관해, 만든 학원에서 적용할 때만 되살린다.
 *
 * @param {"POST"} req.method
 * @param {"/templates"} req.url
 * @param {Object} req.body
 * @param {"boardActivity"|"timetable"|"syllabus"|"print"|"pack"} req.body.kind - pack이면 source 대신 createPack의 값을 받는다
 * @param {string} req.body.source - 원본의 _id(보드 활동이면 AltForm, 아니면 Form)
 * @param {string} [req.body.title] - 없으면 원본의 이름
 * @param {string} [req.body.description]
 * @param {"private"|"school"} [req.body.scope="private"] - 나만 | 우리 학교. 「전체」(global)는 저장할 때 고를 수 없다(400) — 소유자가 바꾼다(UTemplateScope)
 * @param {Object} res.template - 본문을 뺀 템플릿
 */
export const create = async (req, res) => {
  try {
    const { kind, source: sourceId, scope = "private" } = req.body || {};
    if (!kind) return send(res, 400, FIELD_REQUIRED("kind"));
    if (!isTemplateKind(kind)) return send(res, 400, FIELD_INVALID("kind"));
    if (!isTemplateSaveScope(scope)) return send(res, 400, FIELD_INVALID("scope"));
    if (kind === PACK) return await createPack(req, res, scope);
    if (!sourceId) return send(res, 400, FIELD_REQUIRED("source"));
    if (!isId(sourceId)) return send(res, 400, FIELD_INVALID("source"));

    const { source, error } = await loadSource(req.user, kind, sourceId);
    if (error) return res.status(error.status).send(error.body);
    // 웹앱 활동의 본문은 템플릿 형식에 실리지 않는다.
    if (kind === BOARD_ACTIVITY && source.kind === "app") return send(res, 400, FIELD_INVALID("kind"));

    const payload = exportForTransfer(kind, source, "template");
    const title = String(req.body.title || "").trim() || String(source.title || "").trim();
    if (!title || title.length > 120) return send(res, 400, FIELD_INVALID("title"));
    const description = String(req.body.description ?? (kind === BOARD_ACTIVITY ? source.description || "" : "")).slice(0, 1000);

    // 본문에는 사람이 없다. 같은 학원에서 다시 쓸 때 되살리도록 사람 정보만 따로 보관한다.
    const localPeople = kind === BOARD_ACTIVITY ? collectBoardActivityPeople(source) : null;
    const { template, tooLarge } = await saveTemplate({ user: req.user, kind, title, description, scope, payload, localPeople });
    if (tooLarge) return send(res, 413, FIELD_INVALID("payload"));
    return res.status(200).send({ template });
  } catch (err) {
    if (sendRefusal(res, err)) return undefined;
    logger.error(err.message);
    return fail(res, 500, "serverError");
  }
};

/**
 * @memberof APIs.TemplateAPI
 * @function RTemplates API
 * @description 보이는 템플릿 목록(본문 제외). 내 학원의 「우리 학교」 템플릿과 내가 만든 「나만」 템플릿, 그리고 「전체」 꾸러미(#2798).
 * 소유자에게는 「전체」 꾸러미와 학원들의 「우리 학교」 꾸러미가 나온다. 다른 학원의 템플릿에는 만든 사람이 실리지 않는다.
 *
 * @param {"GET"} req.method
 * @param {"/templates"} req.url
 * @param {string} [req.query.kind]
 * @param {"private"|"school"|"global"} [req.query.scope] - 범위를 좁힐 때
 * @param {Object[]} res.templates
 */
export const find = async (req, res) => {
  try {
    const asked = req.query?.kind;
    if (asked !== undefined && !isTemplateKind(asked)) return send(res, 400, FIELD_INVALID("kind"));
    const scope = req.query?.scope;
    if (scope !== undefined && !isTemplateScope(scope)) return send(res, 400, FIELD_INVALID("scope"));
    const usable = (asked ? [asked] : [BOARD_ACTIVITY, ...ADMIN_FORM_TYPES, PACK]).filter((kind) => canUseKind(req.user, kind));
    const templates = usable.length > 0 ? await listTemplates(req.user, { kinds: usable, scope }) : [];
    return res.status(200).send({ templates });
  } catch (err) {
    logger.error(err.message);
    return fail(res, 500, "serverError");
  }
};

/**
 * @memberof APIs.TemplateAPI
 * @function RTemplate API
 * @description 보이는 템플릿 하나를 본문과 함께 준다(미리 보기, #2786). 본문에는 사람이 없고, 학원 안 사람 정보는 싣지 않는다.
 * 보이지 않는 템플릿은 없는 것과 같이 404, 관리자 양식 종류는 학교 관리자에게만 준다.
 *
 * @param {"GET"} req.method
 * @param {"/templates/:_id"} req.url
 * @param {Object} res.template - 본문(payload)을 실은 템플릿
 */
export const findOne = async (req, res) => {
  try {
    const template = isId(req.params._id) ? await findTemplateForPreview(req.user, req.params._id) : null;
    if (!template) return send(res, 404, __NOT_FOUND("template"));
    if (!canUseKind(req.user, template.kind)) return send(res, 403, PERMISSION_DENIED);
    return res.status(200).send({ template });
  } catch (err) {
    logger.error(err.message);
    return fail(res, 500, "serverError");
  }
};

/**
 * @memberof APIs.TemplateAPI
 * @function CApplyTemplate API
 * @description 템플릿으로 새 양식을 만든다.
 *  - 보드 활동: body.board에 비공개 활동과 빈 기록 시트를 만든다(올리기와 같은 권한).
 *    결재자·회람 대상·결재 그룹 구성원은 지금도 학원에 있는 계정만 되살리고, 되살린 수와 못 살린 수를 res.people로 알린다.
 *  - 관리자 양식: 새 양식을 만든다(학교 관리자). 출력 양식은 body.school의 학교 아이디를 자료 연결 경로에 넣는다.
 *  - 꾸러미(#2791): body.school(·body.season)에 기록 양식 → 평가 항목 → 시간표·강의계획서 → 출력 양식 순으로 넣는다(그 학교의 학교 관리자).
 *    이미 같은 이름이 있으면 덮어쓰지 않고 건너뛴다. res.result.items가 항목마다의 상태를 알린다.
 *    도중에 실패하면 500이고, 어디까지 들어갔는지가 res.result(complete: false, failed, items[].status)에 남는다.
 *
 * @param {"POST"} req.method
 * @param {"/templates/:_id/apply"} req.url
 * @param {string} [req.body.board] - 보드 활동일 때 대상 보드
 * @param {string} [req.body.school] - 출력 양식일 때 대상 학교의 _id
 * @param {string} [req.body.title]
 * @param {string} [req.body.openAt] - 보드 활동의 열림(템플릿에는 날짜가 없다)
 * @param {string} [req.body.closeAt] - 보드 활동의 마감
 * @param {string} [req.body.season] - AI 대화 칸을 쓸 수 있는지 볼 학기. 꾸러미면 평가 항목을 넣고 시간표·강의계획서를 지정할 학기
 * @param {string[]} [req.body.parts] - 꾸러미일 때 적용할 갈래(formArchive · formEvaluation · timetable · syllabus · print). 없으면 전부
 * @param {Object} res.form
 * @param {Object} [res.result] - 꾸러미일 때
 * @param {Object} [res.sheet] - 보드 활동일 때
 * @param {{ restored: number, missing: number }} [res.people] - 보드 활동일 때. missing이 있으면 그 자리는 다시 지정해야 한다
 */
export const apply = async (req, res) => {
  try {
    if (!isId(req.params._id)) return send(res, 404, __NOT_FOUND("template"));
    const template = await findVisibleTemplate(req.user, req.params._id);
    if (!template) return send(res, 404, __NOT_FOUND("template"));
    if (!canUseKind(req.user, template.kind)) return send(res, 403, PERMISSION_DENIED);
    if (!(template.version <= TEMPLATE_FORMAT_VERSION)) return send(res, 400, FIELD_INVALID("version"));
    const body = req.body || {};
    const title = typeof body.title === "string" ? body.title : undefined;
    if (title && title.trim().length > 120) return send(res, 400, FIELD_INVALID("title"));

    if (template.kind === BOARD_ACTIVITY) {
      if (!body.board) return send(res, 400, FIELD_REQUIRED("board"));
      const board = isId(body.board) ? await findLiveBoard(req.user.academyId, body.board) : null;
      if (!board) return send(res, 404, __NOT_FOUND("board"));
      if (!canManageForm(board, req.user)) return send(res, 403, PERMISSION_DENIED);
      for (const key of ["openAt", "closeAt"]) {
        if (body[key] && Number.isNaN(new Date(body[key]).getTime())) return send(res, 400, FIELD_INVALID(key));
      }
      const { portable, restored, missing } = await payloadForApply(req.user, template);
      const { form, sheet } = await receiveBoardActivity({
        academyId: req.user.academyId,
        board,
        user: req.user,
        portable,
        zone: await requestTimeZone(req),
        seasonId: body.season,
        title: title || template.title,
        forceDraft: true,
        period: { openAt: body.openAt, closeAt: body.closeAt },
      });
      return res.status(200).send({ form, sheet, people: { restored, missing } });
    }

    if (template.kind === PACK) {
      const applied = await applyPack(req.user, template, body);
      return res.status(applied.status).send(applied.body);
    }

    if (!isAdminFormKind(template.kind)) return send(res, 400, FIELD_INVALID("kind"));
    let schoolId;
    if (body.school) {
      const school = isId(body.school) ? await School(req.user.academyId).findById(body.school).select("schoolId").lean() : null;
      if (!school) return send(res, 404, __NOT_FOUND("school"));
      schoolId = school.schoolId;
    }
    const { form, titleInUse } = await receiveAdminForm({
      academyId: req.user.academyId,
      user: req.user,
      kind: template.kind,
      portable: template.payload,
      schoolId,
      title: title || template.title,
    });
    if (titleInUse) return send(res, 409, FIELD_IN_USE("title"));
    return res.status(200).send({ form });
  } catch (err) {
    if (err?.isConverterError && err.code === "SCHOOL_REQUIRED") return send(res, 400, FIELD_REQUIRED("school"));
    if (sendRefusal(res, err)) return undefined;
    logger.error(err.message);
    return fail(res, 500, "serverError");
  }
};

/**
 * @memberof APIs.TemplateAPI
 * @function CTemplateApplyPreview API
 * @description 꾸러미를 적용하면 들어갈 것과 건너뛸 것을 미리 알려 준다(#2791). 아무것도 쓰지 않는다.
 *
 * @param {"POST"} req.method
 * @param {"/templates/:_id/apply/preview"} req.url
 * @param {string} req.body.school - 대상 학교의 _id
 * @param {string} [req.body.season] - 평가 항목을 넣고 시간표·강의계획서를 지정할 학기
 * @param {string[]} [req.body.parts] - 적용할 갈래. 없으면 전부
 * @param {Object} res.plan - { school, season, items: { part, name, action: "add"|"skip", reason? }[] }
 */
export const previewApply = async (req, res) => {
  try {
    const template = isId(req.params._id) ? await findTemplateForPreview(req.user, req.params._id) : null;
    if (!template) return send(res, 404, __NOT_FOUND("template"));
    if (!canUseKind(req.user, template.kind)) return send(res, 403, PERMISSION_DENIED);
    if (template.kind !== PACK) return send(res, 400, FIELD_INVALID("kind"));
    if (!(template.version <= TEMPLATE_FORMAT_VERSION)) return send(res, 400, FIELD_INVALID("version"));
    const previewed = await previewPackApply(req.user, template, req.body || {});
    return res.status(previewed.status).send(previewed.body);
  } catch (err) {
    if (sendRefusal(res, err)) return undefined;
    logger.error(err.message);
    return fail(res, 500, "serverError");
  }
};

/**
 * @memberof APIs.TemplateAPI
 * @function DTemplate API
 * @description 템플릿을 지운다. 만든 사람, 또는 「우리 학교」 템플릿이면 학원 관리자. 「전체」 꾸러미는 소유자만 지운다(#2798).
 *
 * @param {"DELETE"} req.method
 * @param {"/templates/:_id"} req.url
 */
export const remove = async (req, res) => {
  try {
    const template = isId(req.params._id) ? await findVisibleTemplate(req.user, req.params._id) : null;
    if (!template) return send(res, 404, __NOT_FOUND("template"));
    if (!canRemoveTemplate(req.user, template)) return send(res, 403, PERMISSION_DENIED);
    await removeTemplate(template);
    return res.status(200).send();
  } catch (err) {
    logger.error(err.message);
    return fail(res, 500, "serverError");
  }
};

/**
 * @memberof APIs.TemplateAPI
 * @function UTemplateScope API
 * @description 꾸러미를 「전체」로 올리거나 「우리 학교」로 내린다(#2798). 소유자만 한다. 꾸러미가 아닌 템플릿은 400이다.
 * 「전체」 꾸러미는 모든 학원의 학교 관리자에게 보이고 적용된다. 만든 사람의 이름과 학원 안 사람 정보는 학원 밖으로 나가지 않는다.
 *
 * @param {"PUT"} req.method
 * @param {"/templates/:_id/scope"} req.url
 * @param {"global"|"school"} req.body.scope
 * @param {Object} res.template - 본문과 만든 사람을 뺀 템플릿
 */
export const updateScope = async (req, res) => {
  try {
    if (!isOwner(req.user)) return send(res, 403, PERMISSION_DENIED);
    const scope = req.body?.scope;
    if (!scope) return send(res, 400, FIELD_REQUIRED("scope"));
    if (scope !== GLOBAL_SCOPE && scope !== "school") return send(res, 400, FIELD_INVALID("scope"));
    const { template, notPack } = isId(req.params._id) ? await setPackScope(req.params._id, scope) : {};
    if (notPack) return send(res, 400, FIELD_INVALID("kind"));
    if (!template) return send(res, 404, __NOT_FOUND("template"));
    return res.status(200).send({ template });
  } catch (err) {
    logger.error(err.message);
    return fail(res, 500, "serverError");
  }
};
