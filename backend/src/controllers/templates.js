/**
 * TemplateAPI namespace
 * @namespace APIs.TemplateAPI
 * @see TTemplate in {@link Models.Template}
 * @description 공용 템플릿 저장·목록·적용·삭제(#2778). 본문은 변환기(services/templateConverter)가 만들고 읽는다.
 * 보이는 범위는 services/templates.js의 visibleTemplateFilter 한 곳이 정한다(다른 학원의 템플릿은 404).
 * 이름 검사 문턱은 controllers/templateSharing.js(#2801), 작성자의 수정은 controllers/templateEdit.js(#2818)에 있다.
 * 파일로 내려받기·올리기와 기본 템플릿은 controllers/templateFiles.js에 있다(#2804).
 */
import mongoose from "mongoose";
import { logger } from "../log/logger.js";
import { FIELD_INVALID, FIELD_IN_USE, FIELD_REQUIRED, PERMISSION_DENIED, __NOT_FOUND } from "../messages/index.js";
import { bodyOf, fail } from "../messages/sentences.js";
import { Form, School } from "../models/index.js";
import { BOARD, BOARD_ACTIVITY, BOARD_POST, PACK, TEMPLATE_CATEGORIES, TEMPLATE_FORMAT_VERSION, TEMPLATE_KINDS } from "../constants/templates.js";
import { canManageForm, canModifyForm } from "../services/altForms.js";
import { findLiveBoard, loadLiveFormBoard } from "../services/liveFormBoard.js";
import { loadLivePostBoard } from "../services/livePostBoard.js";
import { canEditPost } from "../services/postEditAccess.js";
import { boardAccess } from "../services/boardAccess.js";
import { boardCreationAccess, boardPayloadOf, loadBoardContent, receiveBoard, receiveBoardPost } from "../services/boardTransfer.js";
import { requestTimeZone } from "../services/academyTimeZone.js";
import { receiveBoardActivity, refusalOfConverterError } from "../services/boardActivityTransfer.js";
import { receiveAdminForm } from "../services/adminFormTransfer.js";
import { exportForTransfer, isAdminFormKind } from "../services/templateConverter/index.js";
import { collectBoardActivityPeople } from "../services/templateConverter/boardActivityPeople.js";
import { filesLeftBehind } from "../services/templateConverter/leftBehind.js";
import * as store from "../services/templates.js";
import { replaceImages, replaceTags } from "../utils/htmlText.js";
import { stoppedByNameCheck } from "./templateSharing.js";
import { applyPack, packPayloadFromSchool, previewPackApply } from "../services/templatePack.js";

const isId = (value) => typeof value === "string" && mongoose.isValidObjectId(value);
const send = (res, status, message) => res.status(status).send({ message });

const { isOwner, canUseTemplateKind: canUseKind } = store;
/** 변환기·옮기기 서비스의 거절을 응답으로. 거절이 아니면 false. */
export const sendRefusal = (res, err) => {
  const refusal = err?.status && err.body ? err : refusalOfConverterError(err);
  if (!refusal || refusal.status >= 500) return false;
  res.status(refusal.status).send(refusal.body);
  return true;
};

/** 문서 템플릿의 설명으로 쓸 본문 첫머리: 그림·태그·꾸밈 표시를 걷어 낸 글. */
const excerptOf = (content) =>
  replaceTags(replaceImages(String(content || "")))
    .replace(/[#*_`>|~-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 140);

/**
 * 템플릿으로 저장할 원본을 찾아 권한을 본다.
 * 보드 활동은 내려받기와 같은 권한(수정할 수 있는 사람), 관리자 양식은 학교 관리자.
 * 보드 문서(#2822)는 그 문서를 고칠 수 있는 사람(작성자, 공개된 문서면 학교 관리자도).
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
  if (kind === BOARD_POST) {
    const { post, board, error } = await loadLivePostBoard(user.academyId, sourceId, { lean: true });
    if (error) return { error: { status: error.status, body: bodyOf(error) } };
    if (!canEditPost(user, post, board)) return { error: { status: 403, body: { message: PERMISSION_DENIED } } };
    return { source: post };
  }
  const form = await Form(user.academyId).findOne({ _id: sourceId, type: kind });
  if (!form) return { error: { status: 404, body: { message: __NOT_FOUND("form") } } };
  return { source: form };
};

/**
 * 원본(보드 활동·관리자 양식·보드 문서·보드)을 「템플릿」 쓰임의 본문으로 내보낸다. 저장(create)과 내용 바꾸기(templateEdit.js)가 함께 쓴다.
 * 본문에는 사람이 없다. 같은 학원에서 다시 쓸 때 되살리도록 보드 활동의 사람 정보만 따로 돌려준다.
 * 보드(#2822)는 보드를 관리할 수 있는 사람만 담고, 담을 활동(picks.activities, 없으면 모두)과 문서(picks.posts, 없으면 담지 않는다)를 고른다.
 * 보드에 담긴 활동의 사람 정보는 보관하지 않는다(보드 템플릿은 사람을 되살리지 않는다).
 * @returns {Promise<{ source?: object, payload?: object, localPeople?: object|null, left?: number, error?: { status: number, body: object } }>}
 */
export const contentFromSource = async (user, kind, sourceId, picks = {}) => {
  if (!sourceId) return { error: { status: 400, body: { message: FIELD_REQUIRED("source") } } };
  if (!isId(sourceId)) return { error: { status: 400, body: { message: FIELD_INVALID("source") } } };
  if (kind === BOARD) {
    const content = await loadBoardContent(user, sourceId, { activities: picks.activities, posts: picks.posts });
    if (content.error) return { error: content.error };
    return { source: { title: content.board.name, description: content.board.description }, payload: boardPayloadOf(content), localPeople: null, left: filesLeftBehind(content) };
  }
  const { source, error } = await loadSource(user, kind, sourceId);
  if (error) return { error };
  // 웹앱 활동의 본문은 템플릿 형식에 실리지 않는다.
  if (kind === BOARD_ACTIVITY && source.kind === "app") return { error: { status: 400, body: { message: FIELD_INVALID("kind") } } };
  return { source, payload: exportForTransfer(kind, source, "template"), localPeople: kind === BOARD_ACTIVITY ? collectBoardActivityPeople(source) : null, left: filesLeftBehind({ activities: kind === BOARD_ACTIVITY ? [source] : [], posts: kind === BOARD_POST ? [source] : [] }) };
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
  if (scope !== "private" && (await stoppedByNameCheck(req, res, { academyId: req.user.academyId, title, description, payload }))) return undefined;
  const { template, tooLarge } = await store.saveTemplate({ user: req.user, kind: PACK, title, description, payload, scope });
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
 * @param {"boardActivity"|"boardPost"|"board"|"timetable"|"syllabus"|"print"|"pack"} req.body.kind - pack이면 source 대신 createPack의 값을 받는다
 * @param {string} req.body.source - 원본의 _id(보드 활동이면 AltForm, 보드 문서면 Post, 보드면 Board, 아니면 Form)
 * @param {string[]} [req.body.activities] - 보드일 때 담을 활동의 _id들. 없으면 모두(웹앱 활동은 담기지 않는다)
 * @param {string[]} [req.body.posts] - 보드일 때 담을 문서의 _id들. 없으면 문서는 담지 않는다
 * @param {string} [req.body.title] - 없으면 원본의 이름
 * @param {string} [req.body.description]
 * @param {"request"|"lesson"|"record"|"survey"|"etc"} [req.body.category] - 분류(#2813). 보드 활동일 때만 저장한다. 목록 밖의 값은 400, 없으면 화면이 「기타」로 묶는다
 * @param {"private"|"school"|"global"} [req.body.scope="private"] - 나만 | 아카데미 | 전체. 저장할 수 있는 사람은 누구나 「전체」를 고를 수 있고 바로 모든 학원에 보인다(#2818)
 * @param {boolean} [req.body.acceptNameCheck] - 이름 검사에서 찾은 것을 보고 그대로 진행(#2801).
 *   「아카데미」·「전체」로 저장할 때 본문에 사람 정보가 있고 이 값이 없으면 저장하지 않고 409 { message, nameCheck: { findings, total } }
 * @param {number} res.left - 템플릿에 담기지 않은 그림·첨부의 수
 * @param {Object} res.template - 본문을 뺀 템플릿. 작성자 이름(createdByName)과 고치고 지울 수 있는지(can)가 실린다
 */
export const create = async (req, res) => {
  try {
    const { kind, source: sourceId } = req.body || {};
    if (!kind) return send(res, 400, FIELD_REQUIRED("kind"));
    if (!store.isTemplateKind(kind)) return send(res, 400, FIELD_INVALID("kind"));
    const scope = req.body.scope ?? "private";
    if (!store.isTemplateScope(scope)) return send(res, 400, FIELD_INVALID("scope"));
    const { category } = req.body;
    if (category !== undefined && !TEMPLATE_CATEGORIES.includes(category)) return send(res, 400, FIELD_INVALID("category"));
    // 소유자는 학원의 사람이 아니라 저장할 원본이 없다.
    if (isOwner(req.user)) return send(res, 403, PERMISSION_DENIED);
    if (kind === PACK) return await createPack(req, res, scope);

    const { source, payload, localPeople, left, error } = await contentFromSource(req.user, kind, sourceId, req.body);
    if (error) return res.status(error.status).send(error.body);
    const title = String(req.body.title || "").trim() || String(source.title || "").trim();
    if (!title || title.length > 120) return send(res, 400, FIELD_INVALID("title"));
    const ownDescription = kind === BOARD_POST ? excerptOf(payload.content) : kind === BOARD_ACTIVITY || kind === BOARD ? source.description || "" : "";
    const description = String(req.body.description ?? ownDescription).slice(0, 1000);

    if (scope !== "private" && (await stoppedByNameCheck(req, res, { academyId: req.user.academyId, title, description, payload }))) return undefined;
    const { template, tooLarge } = await store.saveTemplate({ user: req.user, kind, title, description, category, payload, localPeople, scope });
    if (tooLarge) return send(res, 413, FIELD_INVALID("payload"));
    return res.status(200).send({ template, left });
  } catch (err) {
    if (sendRefusal(res, err)) return undefined;
    logger.error(err.message);
    return fail(res, 500, "serverError");
  }
};

/**
 * @memberof APIs.TemplateAPI
 * @function RTemplates API
 * @description 보이는 템플릿 목록(본문 제외). 내 학원의 「아카데미」 템플릿과 내가 만든 「나만」 템플릿, 그리고 「전체」 템플릿(#2798·#2801).
 * 소유자에게는 「전체」만 나온다. 줄마다 작성자 이름(createdByName)과 고치고 지울 수 있는지(can)가 실린다(#2818).
 * 다른 학원의 템플릿에는 작성자의 계정 번호와 학원이 실리지 않는다(이름만).
 *
 * @param {"GET"} req.method
 * @param {"/templates"} req.url
 * @param {string} [req.query.kind] - 종류를 좁힐 때. 쉼표로 여럿(#2813: 「timetable,syllabus,print,pack」 = 양식 관리의 고르기 창)
 * @param {string} [req.query.scope] - 범위를 좁힐 때: private | school | global. 쉼표로 여럿(「private,school」 = 아카데미의 것)
 * @param {"ko"|"en"} [req.query.locale] - 그 언어로 만든 것만(#2801)
 * @param {Object[]} res.templates - 본문은 없고, 카드가 쓸 본문 조각(peek)과 분류(category)·사용 횟수(useCount)가 실린다(#2813)
 */
export const find = async (req, res) => {
  try {
    const asked = req.query?.kind === undefined ? undefined : String(req.query.kind).split(",");
    if (asked && !asked.every(store.isTemplateKind)) return send(res, 400, FIELD_INVALID("kind"));
    const scopes = req.query?.scope === undefined ? undefined : String(req.query.scope).split(",");
    if (scopes && !scopes.every(store.isTemplateScope)) return send(res, 400, FIELD_INVALID("scope"));
    const locale = req.query?.locale;
    if (locale !== undefined && !store.isTemplateLocale(locale)) return send(res, 400, FIELD_INVALID("locale"));
    const usable = (asked || TEMPLATE_KINDS).filter((kind) => canUseKind(req.user, kind));
    const templates = usable.length > 0 ? await store.listTemplates(req.user, { kinds: usable, scopes, locale }) : [];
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
    const template = isId(req.params._id) ? await store.findTemplateForPreview(req.user, req.params._id) : null;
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
 * @description 템플릿으로 새 양식을 만든다. 만들어졌으면 그 템플릿의 사용 횟수를 하나 올린다(#2813. 꾸러미는 끝까지 들어갔을 때).
 *  - 보드 활동: body.board에 비공개 활동과 빈 기록 시트를 만든다(올리기와 같은 권한).
 *    결재자·회람 대상·결재 그룹 구성원은 지금도 학원에 있는 계정만 되살리고, 되살린 수와 못 살린 수를 res.people로 알린다.
 *  - 관리자 양식: 새 양식을 만든다(학교 관리자). 출력 양식은 body.school의 학교 아이디를 자료 연결 경로에 넣는다.
 *  - 보드 문서(#2822): body.board에 초안 문서를 만든다(문서 쓰기와 같은 권한). res.post
 *  - 보드(#2822): body.school에 새 보드를 만든다(보드 만들기와 같은 권한). 활동은 비공개로, 문서는 초안으로 들어간다.
 *    이름(body.title, 없으면 템플릿에 담긴 보드 이름)이 그 학교의 보드와 겹치면 「이름 (2)」처럼 붙인다. res.board, res.counts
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
 * @param {Object} [req.body.match] - 꾸러미일 때 맞추기(#2808): { term?: { "꾸러미의 이름": "이 학교의 이름" }, grade?, subject? }. 없거나 비운 이름은 그대로 둔다
 * @param {Object} res.form
 * @param {Object} [res.result] - 꾸러미일 때
 * @param {Object} [res.sheet] - 보드 활동일 때
 * @param {{ restored: number, missing: number }} [res.people] - 보드 활동일 때. missing이 있으면 그 자리는 다시 지정해야 한다
 */
export const apply = async (req, res) => {
  try {
    if (!isId(req.params._id)) return send(res, 404, __NOT_FOUND("template"));
    const template = await store.findVisibleTemplate(req.user, req.params._id);
    if (!template) return send(res, 404, __NOT_FOUND("template"));
    // 소유자는 학원의 사람이 아니라 적용할 곳이 없다.
    if (isOwner(req.user) || !canUseKind(req.user, template.kind)) return send(res, 403, PERMISSION_DENIED);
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
      const { portable, restored, missing } = await store.payloadForApply(req.user, template);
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
      await store.countTemplateUse(template._id);
      return res.status(200).send({ form, sheet, people: { restored, missing } });
    }

    if (template.kind === BOARD_POST) {
      if (!body.board) return send(res, 400, FIELD_REQUIRED("board"));
      const board = isId(body.board) ? await findLiveBoard(req.user.academyId, body.board) : null;
      if (!board) return send(res, 404, __NOT_FOUND("board"));
      // 문서 쓰기와 같은 권한
      if (!(await boardAccess(req.user.academyId, board, req.user)).canWrite) return send(res, 403, PERMISSION_DENIED);
      const post = await receiveBoardPost({ user: req.user, board, portable: template.payload, title });
      await store.countTemplateUse(template._id);
      return res.status(200).send({ post });
    }

    if (template.kind === BOARD) {
      if (!body.school) return send(res, 400, FIELD_REQUIRED("school"));
      const school = isId(body.school) ? await School(req.user.academyId).findById(body.school).select("schoolId schoolName boardCreationPermission").lean() : null;
      if (!school) return send(res, 404, __NOT_FOUND("school"));
      // 보드 만들기와 같은 권한
      const { allowed, isManager } = await boardCreationAccess(req.user.academyId, req.user, school);
      if (!allowed) return send(res, 403, PERMISSION_DENIED);
      const made = await receiveBoard({ user: req.user, school, isManager, portable: template.payload, name: title, zone: await requestTimeZone(req), seasonId: body.season });
      await store.countTemplateUse(template._id);
      return res.status(200).send(made);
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
    await store.countTemplateUse(template._id);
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
 * @param {Object} [req.body.match] - 맞추기(#2808). 적용과 같은 값
 * @param {Object} res.plan - { school, season, items: { part, name, action: "add"|"skip", reason? }[], match? }.
 *   match는 꾸러미에 맞출 이름이 있을 때만: { kind: "term"|"grade"|"subject", names: { from, to }[], options: string[] }[]
 */
export const previewApply = async (req, res) => {
  try {
    const template = isId(req.params._id) ? await store.findTemplateForPreview(req.user, req.params._id) : null;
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
 * @description 템플릿을 지운다(#2818). 작성자, 작성자 학원의 학원 관리자(「아카데미」·「전체」 템플릿), 소유자(「전체」 템플릿).
 * 다른 학원의 사람은 「전체」 템플릿을 지우지 못한다(403). 규칙은 services/templates.js의 canRemoveTemplate 한 곳이다.
 *
 * @param {"DELETE"} req.method
 * @param {"/templates/:_id"} req.url
 */
export const remove = async (req, res) => {
  try {
    const template = isId(req.params._id) ? await store.findVisibleTemplate(req.user, req.params._id) : null;
    if (!template) return send(res, 404, __NOT_FOUND("template"));
    if (!store.canRemoveTemplate(req.user, template)) return send(res, 403, PERMISSION_DENIED);
    await store.removeTemplate(template);
    return res.status(200).send();
  } catch (err) {
    logger.error(err.message);
    return fail(res, 500, "serverError");
  }
};
