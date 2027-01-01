/**
 * 계정 없이 내는 답: 어떤 칸을 보이고, 받은 값을 어떤 모양으로만 저장하는지.
 * 로그인하지 않은 사람이 보낸 값이라 화면을 믿지 않는다. 표에 없는 종류의 칸은 밖에 내보내지도, 받지도 않는다.
 */
import { isExamForm } from "../quizExamRules.js";
import { getDuplicateCheckFields, isWeekdayScheduleEnabled } from "../altForms.js";

const DAY_KEY = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
const CLOCK = /^([01]\d|2[0-3]):[0-5]\d$/;
const TEXT_MAX = 500;
const LONG_TEXT_MAX = 5000;
const DATES_MAX = 31;

const text = (max) => (value) => (typeof value === "string" && value.length <= max ? value.trim() : undefined);
const matching = (pattern) => (value) => (typeof value === "string" && pattern.test(value) ? value : undefined);
const number = (value) => (value !== "" && typeof value !== "boolean" && Number.isFinite(Number(value)) ? Number(value) : undefined);
const stepFrom = (min, max) => (value) => {
  const step = number(value);
  return Number.isInteger(step) && step >= min && step <= max ? step : undefined;
};
const option = (value, field) => (typeof value === "string" && (field.options || []).includes(value) ? value : undefined);
const listOf = (one, max) => (value, field) => {
  if (!Array.isArray(value) || value.length > max) return undefined;
  const items = [...new Set(value)].map((item) => one(item, field));
  return items.includes(undefined) ? undefined : items;
};

/** 종류마다 저장할 값으로 바꾸는 법. undefined면 받을 수 없는 값이다 */
const READERS = Object.freeze({
  text: text(TEXT_MAX),
  textarea: text(LONG_TEXT_MAX),
  number,
  date: matching(DAY_KEY),
  multiDate: listOf(matching(DAY_KEY), DATES_MAX),
  time: matching(CLOCK),
  select: option,
  radio: option,
  multiSelect: listOf(option, 200),
  checkbox: (value) => (typeof value === "boolean" ? value : undefined),
  rating: (value, field) => stepFrom(1, field.validation?.maxStars || 5)(value),
  scale: (value, field) => stepFrom(field.validation?.min ?? 1, field.validation?.max ?? 5)(value),
});

const isBlank = (value) => value === undefined || value === null || value === "" || (Array.isArray(value) && value.length === 0);
const answered = (field) => field.permission === "respondent" && field.type !== "content";
const supported = (field) => Object.hasOwn(READERS, field.type) && !field.deposit;

/** 셈한 값이 들어가는 칸은 쓰는 칸이 아니다 */
const written = (field) => !field.validation?.calc;

/** 밖에서 답하는 칸 */
export const guestFieldsOf = (form) => form.fields.filter((field) => answered(field) && supported(field) && written(field));
/** 답하는 칸이지만 계정이 있어야 쓸 수 있어 밖에 보이지 않는 칸 */
export const leftOutFields = (form) => form.fields.filter((field) => answered(field) && !supported(field) && field.type !== "counter");

/** 이 활동을 계정 없이 받을 수 없으면 그 까닭 { kind, params } */
export const whyNotGuest = (form) => {
  const settings = form.settings || {};
  const seatMode = getDuplicateCheckFields(form)[0]?.duplicateCheck?.mode || "free";
  const special = form.kind === "app" || isExamForm(form) || settings.quizMode || settings.assessmentMode || settings.directInputMode || isWeekdayScheduleEnabled(form) || seatMode !== "free";
  if (special) return { kind: "guestModeUnsupported" };
  const needed = leftOutFields(form).find((field) => field.required);
  if (needed) return { kind: "guestFieldUnsupported", params: { label: needed.label } };
  return guestFieldsOf(form).length ? null : { kind: "guestNoFields" };
};

/**
 * 받은 답을 저장할 모양으로. 모르는 칸은 버리고, 모양이 틀린 칸이 있으면 그 이름을 돌려준다.
 * @returns {{ answers: Record<string, unknown> } | { wrong: string }}
 */
export const readAnswers = (fields, raw) => {
  const given = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
  const answers = {};
  for (const field of fields) {
    const id = String(field._id);
    const value = Object.hasOwn(given, id) ? given[id] : null;
    if (isBlank(value)) {
      answers[id] = null;
      continue;
    }
    const read = READERS[field.type](value, field);
    if (read === undefined) return { wrong: field.label };
    answers[id] = field.type === "checkbox" && !read ? null : read;
  }
  return { answers };
};

const plain = (value) => (value?.toObject ? value.toObject() : value);
/** 밖으로 내보내는 칸의 모양. 정답, 메모, 첨부 키처럼 적지 않은 것은 나가지 않는다 */
export const publicField = (field) => {
  const { _id, label, type, required, options, validation, content, displayCondition } = plain(field);
  return {
    _id: String(_id),
    label,
    type,
    required: required === true,
    ...(options?.length ? { options } : {}),
    ...(validation ? { validation } : {}),
    ...(displayCondition?.enabled ? { displayCondition } : {}),
    ...(type === "content" ? { content } : {}),
  };
};
