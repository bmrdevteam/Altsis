/**
 * 템플릿 파일 변환기(#2804): 템플릿 하나를 파일(JSON)로 내보내고, 올린 파일을 템플릿 본문으로 받는다.
 *
 *   저장된 템플릿 ──exportTemplateFile──▶ 템플릿 파일 ──readTemplateFile──▶ 템플릿으로 저장할 값
 *
 * 받는 파일은 네 가지다. 어느 것이든 종류마다의 변환기로 **받은 뒤**(받기 검사) 「템플릿」 쓰임으로 **다시 내보낸다**.
 * 그래서 파일에 무엇이 적혀 있든 본문에는 변환기가 아는 키만 남고, 사람 정보·첨부 파일·날짜·공개 범위는 남지 않는다.
 *
 * | 파일 | 알아보는 표시 | 종류 |
 * | :--- | :--- | :--- |
 * | 템플릿 파일(이 파일이 내보낸 것) | `format: "altsis-template"` | 파일의 `kind` |
 * | 꾸러미 파일 | `pack`(이름)과 `formArchive`·`formEvaluation`·`forms` | pack |
 * | 관리자 양식 파일 | `type`(시간표·강의계획서·출력)과 `data` | 그 `type` |
 * | 보드 활동 내려받기 파일(#2778) | `fields` | boardActivity |
 *
 * 템플릿 파일에는 종류·언어·버전·이름·설명·본문과, 보드 활동이면 분류(`category`, #2813)만 싣는다. 분류가 목록 밖의 값이면 없는 것으로 받는다(= 기타).
 * 사용 횟수는 싣지 않는다. 만든 학원, 만든 사람, 학원 안 사람 정보(localPeople), 범위는 싣지 않는다.
 * DB를 읽거나 쓰지 않는다.
 */
import { converterError, exportBoardActivity, importBoardActivity } from "./boardActivity.js";
import { SCHOOL_ID_PLACEHOLDER, exportAdminForm, importAdminForm } from "./adminForm.js";
import { exportPack, importPack } from "./pack.js";
import { exportBoardPost, importBoardPost } from "./boardPost.js";
import { exportBoard, importBoard } from "./board.js";
import { ADMIN_FORM_TYPES, BOARD, BOARD_ACTIVITY, BOARD_POST, PACK, TEMPLATE_FORMAT_VERSION, TEMPLATE_KINDS, templateCategoryOf } from "../../constants/templates.js";
import { SUPPORTED_LOCALES } from "../../utils/locale.js";

/** 템플릿 파일의 표시. 이 값이 있으면 `kind`·`payload`를 읽고, 없으면 모양으로 종류를 알아본다. */
export const TEMPLATE_FILE_FORMAT = "altsis-template";

/** 이름·설명 길이의 상한(models/Template.js와 같다). */
export const TEMPLATE_FILE_LIMITS = Object.freeze({ title: 120, description: 1000 });

const PACK_LIST_KEYS = Object.freeze(["formArchive", "formEvaluation", "forms"]);

const isRecord = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
const textOf = (value) => (typeof value === "string" ? value.trim() : "");
const localeOf = (value) => (SUPPORTED_LOCALES.includes(value) ? value : undefined);

/**
 * 저장된 템플릿을 파일로. 사람 정보와 만든 학원은 싣지 않는다(고른 칸만 옮긴다).
 * @param {{ kind: string, locale?: string, version?: number, title: string, description?: string, payload: object }} template
 * @returns {{ format: string, kind: string, locale: string, version: number, title: string, description: string, category?: string, payload: object }}
 */
export const exportTemplateFile = (template) => {
  if (!isRecord(template) || !TEMPLATE_KINDS.includes(template.kind) || !isRecord(template.payload)) throw converterError("INVALID_FILE");
  const category = templateCategoryOf(template.kind, template.category);
  return {
    format: TEMPLATE_FILE_FORMAT,
    kind: template.kind,
    locale: template.locale,
    version: template.version ?? TEMPLATE_FORMAT_VERSION,
    title: template.title,
    description: template.description || "",
    ...(category ? { category } : {}),
    payload: template.payload,
  };
};

/** 파일의 종류와, 그 종류의 변환기가 읽을 본문. 알아볼 수 없으면 INVALID_FILE. */
const partsOf = (file) => {
  if (!isRecord(file)) throw converterError("INVALID_FILE");
  if (file.format === TEMPLATE_FILE_FORMAT) {
    if (!TEMPLATE_KINDS.includes(file.kind)) throw converterError("UNSUPPORTED_KIND");
    if (!isRecord(file.payload)) throw converterError("INVALID_FILE");
    // 모르는 버전의 본문은 받지 않는다(적용도 모르는 버전은 거절한다).
    if (file.version !== undefined && !(file.version <= TEMPLATE_FORMAT_VERSION)) throw converterError("INVALID_FILE");
    return { kind: file.kind, portable: file.payload, title: textOf(file.title), description: file.description, locale: localeOf(file.locale), category: templateCategoryOf(file.kind, file.category) };
  }
  if (typeof file.pack === "string" && PACK_LIST_KEYS.some((key) => Array.isArray(file[key]))) return { kind: PACK, portable: file };
  if (ADMIN_FORM_TYPES.includes(file.type) && Array.isArray(file.data)) return { kind: file.type, portable: file };
  if (Array.isArray(file.fields)) return { kind: BOARD_ACTIVITY, portable: file };
  throw converterError("INVALID_FILE");
};

/**
 * 종류마다: 받기 검사를 거친 뒤 「템플릿」 쓰임으로 다시 내보낸 본문과, 본문에 적힌 이름·설명·언어.
 * 관리자 양식 경로의 학교 아이디 자리표시는 채우지 않고 그대로 둔다(템플릿을 적용할 때 대상 학교로 채운다).
 */
const BODY_OF = Object.freeze({
  [BOARD_ACTIVITY]: (portable) => {
    const payload = exportBoardActivity(importBoardActivity(portable), "template");
    return { payload, title: payload.title, description: payload.description };
  },
  [PACK]: (portable, title) => {
    const received = importPack(portable, { schoolId: SCHOOL_ID_PLACEHOLDER });
    const payload = exportPack({ ...received, title: title || textOf(portable.pack), language: localeOf(portable.language) }, "template");
    return { payload, title: payload.pack, locale: localeOf(portable.language) };
  },
  // 보드 문서·보드(#2822)는 템플릿 파일(format 표시가 있는 것)로만 받는다. 받은 값을 다시 내보내므로 파일에 적힌 사람·첨부·파일 주소는 남지 않는다.
  [BOARD_POST]: (portable) => {
    const payload = exportBoardPost(importBoardPost(portable), "template");
    return { payload, title: payload.title };
  },
  [BOARD]: (portable) => {
    const payload = exportBoard(importBoard(portable), "template");
    return { payload, title: payload.name, description: payload.description };
  },
});
const adminFormBody = (kind) => (portable) => {
  if (portable.type !== kind) throw converterError("UNSUPPORTED_KIND");
  const payload = exportAdminForm(importAdminForm(portable, { schoolId: SCHOOL_ID_PLACEHOLDER }), "template");
  return { payload, title: payload.title };
};
const bodyOf = (kind) => BODY_OF[kind] || adminFormBody(kind);

/**
 * 올린 파일을 템플릿으로 저장할 값으로. 본문은 변환기의 받기 검사를 거친다.
 * 이름은 템플릿 파일이면 파일의 이름, 아니면 본문의 이름(활동·양식·꾸러미 이름)이다.
 *
 * @param {unknown} file 올린 파일을 JSON으로 읽은 값
 * @returns {{ kind: string, locale?: "ko"|"en", category?: string, version: number, title: string, description: string, payload: object }}
 *   category는 템플릿 파일에 적혀 있고 목록 안의 값일 때만 있다. locale은 파일에 적혀 있을 때만 있다(없으면 부르는 쪽이 올린 사람의 언어로 정한다)
 * @throws 변환기 오류(INVALID_FILE | UNSUPPORTED_KIND | INVALID_ATTACHMENT_KEY | INVALID_BOARD | INVALID_POST | INVALID_PACK | INVALID_RECORD_FORM | INVALID_EVALUATION_ITEM | INVALID_TITLE)
 */
export const readTemplateFile = (file) => {
  const parts = partsOf(file);
  const body = bodyOf(parts.kind)(parts.portable, parts.title);
  const title = parts.title || textOf(body.title);
  if (!title || title.length > TEMPLATE_FILE_LIMITS.title) throw converterError("INVALID_TITLE");
  const description = typeof parts.description === "string" ? parts.description : textOf(body.description);
  const locale = parts.locale || body.locale;
  return {
    kind: parts.kind,
    ...(locale ? { locale } : {}),
    ...(parts.category ? { category: parts.category } : {}),
    version: TEMPLATE_FORMAT_VERSION,
    title,
    description: description.slice(0, TEMPLATE_FILE_LIMITS.description),
    payload: body.payload,
  };
};
