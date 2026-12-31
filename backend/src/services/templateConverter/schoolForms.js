/**
 * 기록 양식(School.formArchive의 항목 하나)과 평가 항목(Season.formEvaluation의 항목 하나) 변환기(#2791).
 *
 * 둘 다 이름이 곧 키라 id가 없고, 정의 안에 사람·학교 아이디·파일 키가 없다(조사 문서 3·4절).
 * 싣는 것은 정의뿐이다: 학생 값, 휴지통, 평가 값, 등록마다의 사본은 싣지 않는다.
 * 평가 항목의 `auth`는 `authOption`에서 나오는 값이라 싣지 않고, 받을 때 다시 만든다.
 *
 * 칸 종류와 권한 값은 모델의 허용값(constants/schoolForms.js, utils/archiveAccessLevels.js)으로 검사한다.
 * 화면의 저장 API는 이 값을 검사하지 않으므로(조사 문서 R1) 내보낼 때와 받을 때 모두 검사한다.
 * 틀린 값은 변환기 오류(INVALID_RECORD_FORM · INVALID_EVALUATION_ITEM)이고 컨트롤러가 400으로 답한다.
 * DB를 읽거나 쓰지 않는다.
 */
import { converterError } from "./boardActivity.js";
import { EVALUATION_AUTH_OPTIONS, EVALUATION_COMBINE_BY, EVALUATION_TYPES, RECORD_DATA_TYPES, RECORD_FIELD_TYPES } from "../../constants/schoolForms.js";
import { ARCHIVE_MANAGER_LEVELS, ARCHIVE_PARENT_LEVELS, ARCHIVE_STUDENT_LEVELS, ARCHIVE_TEACHER_LEVELS } from "../../utils/archiveAccessLevels.js";
import { evaluationAuthOf } from "../../utils/evaluationForm.js";
import { isMaxBytes } from "../archiveFieldLimit.js";

export const SCHOOL_FORM_PURPOSES = Object.freeze(["template"]);

/** 이름·선택지 길이와 개수의 상한. 화면에는 상한이 없어 넉넉히 잡는다(본문이 끝없이 커지지 않게 할 뿐이다). */
export const SCHOOL_FORM_LIMITS = Object.freeze({ name: 100, option: 200, fields: 100, options: 200 });

const RECORD_AUTH = Object.freeze({
  authTeacher: ARCHIVE_TEACHER_LEVELS,
  authStudent: ARCHIVE_STUDENT_LEVELS,
  authParent: ARCHIVE_PARENT_LEVELS,
  authManager: ARCHIVE_MANAGER_LEVELS,
});

const isRecord = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
const plainOf = (value) => JSON.parse(JSON.stringify(value ?? null));

/**
 * 이름으로 쓸 수 있는 글자인지. 이름은 학생 값과 출력 양식 경로(`학교//archive//이름//칸`)의 키라
 * 비었거나 경로 구분자(`//`)가 든 이름은 받지 않는다.
 */
const isName = (value) => typeof value === "string" && value.trim() !== "" && value.length <= SCHOOL_FORM_LIMITS.name && !value.includes("//");

/** 선택지 목록. 없으면 빈 목록, 글자가 아닌 것이 섞였으면 null. */
const optionsOf = (value) => {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value) || value.length > SCHOOL_FORM_LIMITS.options) return null;
  return value.every((one) => typeof one === "string" && one.length <= SCHOOL_FORM_LIMITS.option) ? [...value] : null;
};

/** 허용값 목록에서 고른 값. 비어 있으면 기본값, 목록에 없으면 null. */
const pick = (value, allowed, fallback) => {
  if (value === undefined || value === null || value === "") return fallback;
  return allowed.includes(value) ? value : null;
};

const flag = (value) => (value === undefined || value === null ? false : typeof value === "boolean" ? value : null);

/** 같은 이름이 둘 있으면 true. */
export const hasDuplicate = (names) => new Set(names).size !== names.length;

/**
 * 기록 양식 항목 하나를 검사해 모델에 넣을 모양으로 맞춘다. 내보내기와 받기가 함께 쓴다.
 * @throws 변환기 오류(INVALID_RECORD_FORM)
 */
const recordFormOf = (raw) => {
  const bad = () => converterError("INVALID_RECORD_FORM");
  if (!isRecord(raw) || !isName(raw.label)) throw bad();
  const dataType = pick(raw.dataType, RECORD_DATA_TYPES, "array");
  const rawFields = raw.fields ?? [];
  if (dataType === null || !Array.isArray(rawFields) || rawFields.length > SCHOOL_FORM_LIMITS.fields) throw bad();
  const fields = rawFields.map((field) => {
    if (!isRecord(field) || !isName(field.label)) throw bad();
    const value = { label: field.label, type: pick(field.type, RECORD_FIELD_TYPES, "input"), options: optionsOf(field.options), runningTotal: flag(field.runningTotal), total: flag(field.total) };
    if (Object.values(value).includes(null) || !isMaxBytes(field.maxBytes)) throw bad();
    return field.maxBytes ? { ...value, maxBytes: field.maxBytes } : value;
  });
  if (hasDuplicate(fields.map((field) => field.label))) throw bad();
  const auth = Object.fromEntries(Object.entries(RECORD_AUTH).map(([key, allowed]) => [key, pick(raw[key], allowed, "undefined")]));
  if (Object.values(auth).includes(null)) throw bad();
  const keepFromAi = flag(raw.keepFromAi);
  if (keepFromAi === null) throw bad();
  return { label: raw.label, dataType, fields, ...auth, ...(keepFromAi ? { keepFromAi } : {}) };
};

/**
 * 저장된 기록 양식 항목을 옮길 모양으로. 기본값(빈 선택지, 꺼진 합산)은 싣지 않는다.
 * @param {object} item School.formArchive의 항목 하나
 * @param {"template"} purpose
 * @returns {{ label: string, dataType: string, fields: object[], authTeacher: string, authStudent: string, authParent: string, authManager: string }}
 */
export const exportRecordForm = (item, purpose) => {
  if (!SCHOOL_FORM_PURPOSES.includes(purpose)) throw converterError("UNKNOWN_PURPOSE");
  const value = recordFormOf(plainOf(item));
  return {
    ...value,
    fields: value.fields.map((field) => ({
      label: field.label,
      type: field.type,
      ...(field.options.length > 0 ? { options: field.options } : {}),
      ...(field.runningTotal ? { runningTotal: true } : {}),
      ...(field.total ? { total: true } : {}),
      ...(field.maxBytes ? { maxBytes: field.maxBytes } : {}),
    })),
  };
};

/**
 * 옮길 모양을 학교의 기록 양식에 더할 항목으로.
 * @throws 변환기 오류(INVALID_RECORD_FORM)
 */
export const importRecordForm = (portable) => recordFormOf(plainOf(portable));

/**
 * 평가 항목 하나를 검사해 맞춘다(auth 제외).
 * 종류가 빈 항목은 "input"으로 본다 — 모델의 기본값이 채워지지 않아(조사 문서 E1) 저장된 자료에 빈 것이 있다.
 * @throws 변환기 오류(INVALID_EVALUATION_ITEM)
 */
const evaluationItemOf = (raw) => {
  const bad = () => converterError("INVALID_EVALUATION_ITEM");
  if (!isRecord(raw) || !isName(raw.label)) throw bad();
  const value = {
    label: raw.label,
    type: pick(raw.type, EVALUATION_TYPES, "input"),
    options: optionsOf(raw.options),
    combineBy: pick(raw.combineBy, EVALUATION_COMBINE_BY, "term"),
    authOption: pick(raw.authOption, EVALUATION_AUTH_OPTIONS, "editByTeacher"),
  };
  if (Object.values(value).includes(null)) throw bad();
  return value;
};

/**
 * 저장된 평가 항목을 옮길 모양으로. `auth`는 싣지 않는다.
 * @param {object} item Season.formEvaluation의 항목 하나
 * @param {"template"} purpose
 * @returns {{ label: string, type: string, options?: string[], combineBy: string, authOption: string }}
 */
export const exportEvaluationItem = (item, purpose) => {
  if (!SCHOOL_FORM_PURPOSES.includes(purpose)) throw converterError("UNKNOWN_PURPOSE");
  const { options, ...value } = evaluationItemOf(plainOf(item));
  return { label: value.label, type: value.type, ...(options.length > 0 ? { options } : {}), combineBy: value.combineBy, authOption: value.authOption };
};

/**
 * 옮길 모양을 학기의 평가 항목에 더할 항목으로. `auth`는 `authOption`에서 다시 만든다.
 * @throws 변환기 오류(INVALID_EVALUATION_ITEM)
 */
export const importEvaluationItem = (portable) => {
  const value = evaluationItemOf(plainOf(portable));
  return { ...value, auth: evaluationAuthOf(value.authOption) };
};
