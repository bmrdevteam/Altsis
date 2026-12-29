/**
 * 꾸러미 변환기(#2791): 기록 양식 여러 개, 평가 항목 여러 개, 관리자 양식(시간표·강의계획서·출력) 여러 개를 한 묶음으로.
 * 낱개를 옮겨 적는 일은 종류마다의 변환기(schoolForms.js, adminForm.js)가 하고, 이 파일은 묶고 풀 뿐이다.
 *
 * 옮길 모양:
 *   { pack, language, version, formArchive: 기록 양식[], formEvaluation: 평가 항목[], forms: 관리자 양식[] }
 * 관리자 양식은 「템플릿」 쓰임으로 내보낸 본문을 그대로 담는다(출력 양식 경로의 학교 아이디는 자리표시).
 * 템플릿을 가리키는 번호가 아니라 본문을 담으므로, 낱개 템플릿을 지워도 꾸러미는 그대로다.
 * 사람·파일·학생 값은 낱개 변환기가 이미 뺀다. DB를 읽거나 쓰지 않는다.
 */
import { converterError } from "./boardActivity.js";
import { exportAdminForm, importAdminForm } from "./adminForm.js";
import { exportEvaluationItem, exportRecordForm, hasDuplicate, importEvaluationItem, importRecordForm } from "./schoolForms.js";
import { ADMIN_FORM_TYPES, TEMPLATE_FORMAT_VERSION } from "../../constants/templates.js";

export const PACK_PURPOSES = Object.freeze(["template"]);

/** 꾸러미 하나에 담는 수의 상한. */
export const PACK_LIMITS = Object.freeze({ formArchive: 100, formEvaluation: 100, forms: 60 });

const isRecord = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
const listOf = (value, max) => {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value) || value.length > max) throw converterError("INVALID_PACK");
  return value;
};
const formKey = (form) => `${form.type}//${form.title}`;

/** 꾸러미 안에서 이름이 겹치면 적용할 때 뒤의 것이 조용히 빠지므로 처음부터 받지 않는다. */
const assertDistinct = (pack) => {
  const duplicated =
    hasDuplicate(pack.formArchive.map((item) => item.label)) || hasDuplicate(pack.formEvaluation.map((item) => item.label)) || hasDuplicate(pack.forms.map(formKey));
  if (duplicated) throw converterError("INVALID_PACK");
  if (pack.forms.some((form) => typeof form.title !== "string" || form.title.trim() === "")) throw converterError("INVALID_PACK");
  if (pack.formArchive.length + pack.formEvaluation.length + pack.forms.length === 0) throw converterError("INVALID_PACK");
};

/**
 * 고른 것들을 옮길 모양으로.
 * @param {object} source
 * @param {string} source.title 꾸러미 이름
 * @param {string} [source.language] 만든 사람의 화면 언어
 * @param {object[]} [source.formArchive] School.formArchive의 항목들
 * @param {object[]} [source.formEvaluation] Season.formEvaluation의 항목들
 * @param {object[]} [source.forms] Form 문서들(시간표·강의계획서·출력)
 * @param {"template"} purpose
 * @throws 변환기 오류(INVALID_PACK | INVALID_RECORD_FORM | INVALID_EVALUATION_ITEM | UNSUPPORTED_KIND)
 */
export const exportPack = (source, purpose) => {
  if (!PACK_PURPOSES.includes(purpose)) throw converterError("UNKNOWN_PURPOSE");
  if (!isRecord(source)) throw converterError("INVALID_PACK");
  const pack = {
    pack: typeof source.title === "string" ? source.title : "",
    language: typeof source.language === "string" ? source.language : "ko",
    version: TEMPLATE_FORMAT_VERSION,
    formArchive: listOf(source.formArchive, PACK_LIMITS.formArchive).map((item) => exportRecordForm(item, purpose)),
    formEvaluation: listOf(source.formEvaluation, PACK_LIMITS.formEvaluation).map((item) => exportEvaluationItem(item, purpose)),
    forms: listOf(source.forms, PACK_LIMITS.forms).map((form) => exportAdminForm(form, purpose)),
  };
  assertDistinct(pack);
  return pack;
};

/**
 * 옮길 모양을 대상 학교에 넣을 값으로. 하나라도 틀리면 아무것도 돌려주지 않는다(적용은 쓰기 전에 전체를 검사한다).
 * @param {object} portable
 * @param {{ schoolId?: string }} [options] 받는 학교의 학교 아이디. 출력 양식 경로의 자리표시를 채운다
 * @returns {{ formArchive: object[], formEvaluation: object[], forms: { type: string, title: string, data: object[] }[] }}
 * @throws 변환기 오류(INVALID_PACK | INVALID_RECORD_FORM | INVALID_EVALUATION_ITEM | UNSUPPORTED_KIND | SCHOOL_REQUIRED)
 */
export const importPack = (portable, options = {}) => {
  if (!isRecord(portable)) throw converterError("INVALID_PACK");
  if (portable.version !== undefined && !(portable.version <= TEMPLATE_FORMAT_VERSION)) throw converterError("INVALID_PACK");
  const forms = listOf(portable.forms, PACK_LIMITS.forms);
  if (forms.some((form) => !isRecord(form) || !ADMIN_FORM_TYPES.includes(form.type))) throw converterError("INVALID_PACK");
  const pack = {
    formArchive: listOf(portable.formArchive, PACK_LIMITS.formArchive).map(importRecordForm),
    formEvaluation: listOf(portable.formEvaluation, PACK_LIMITS.formEvaluation).map(importEvaluationItem),
    forms: forms.map((form) => importAdminForm(form, options)),
  };
  assertDistinct(pack);
  return pack;
};
