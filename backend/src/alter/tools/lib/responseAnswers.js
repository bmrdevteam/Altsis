/**
 * 내 응답으로 낼 답을 활동의 칸(field) 값으로 바꾼다. No DB.
 *
 * 활동 편집 화면에서 「지금 연 활동에 내 응답으로 '파랑0829'를 제출해 줘」라고 하면 Alter는 응답을 낼 길이 없어
 * 「직접 제출하는 기능을 지원하지 않는다」고 답했다(#1362). 응답 화면의 응답 초안은 칸을 채울 뿐 내지 않는다.
 * 그래서 화면에서 손으로 내는 것과 같은 값(칸 id → 값)을 코드가 만들고, 확인 카드를 누르면 화면과 같은
 * 응답 저장 컨트롤러로 낸다. 값의 꼴은 화면(AltFormRenderer)이 저장하는 꼴과 같다:
 * 글·서술은 글자, 숫자는 수, 날짜 YYYY-MM-DD, 시각 HH:MM, 객관식·드롭다운은 보기 하나, 여럿 고르기는 보기 배열,
 * 체크는 참·거짓, 날짜 여러 개는 날짜 배열, 별점·척도는 수, 링크는 { url }, 사람은 { user, userId, userName }.
 * 답에 따라 보이는 칸은 서버와 같은 판정(services/fieldCondition.js)으로 가려, 지금 답에서 보이는 칸만 채우고 필수를 본다.
 * 파일·서명·그림·위치처럼 화면에서만 넣는 칸이 꼭 채울 칸이면 나머지를 채워 임시 저장한다: 전에는 그런 칸이 하나만 있어도
 * (비워도 되는 칸이라도) 활동 전체를 거절하고 화면 링크만 줬다(2026-12-30).
 */

import { amountWords } from "../../../utils/hangulAmount.js";
import { quoteWith } from "../../core/particle.js";
import { findQuestion, TYPE_LABEL } from "./activityEdit.js";
import { isFormQuestion } from "../../../utils/formQuestions.js";
import { dateRuleError } from "../../../utils/dateRule.js";
import { isFieldVisible } from "../../../services/fieldCondition.js";
import { findPerson } from "../../../services/formResponsePeople.js";
import { isNullText } from "./modelText.js";

/** Alter가 대신 채워 낼 수 있는 칸. */
const SIMPLE = new Set(["text", "textarea", "number", "date", "time", "select", "radio", "multiSelect", "checkbox", "multiDate", "rating", "scale", "link", "userSelect"]);
/** 응답자가 넣는 값이 없는 칸(선착순 수 보이기). */
const NO_INPUT = new Set(["counter"]);
const DEFAULT_TOP = 5;
const CHOICE = new Set(["select", "radio"]);
const YES = ["예", "네", "응", "yes", "y", "true", "체크", "o", "동의", "1"];
const NO = ["아니오", "아니요", "아니", "no", "n", "false", "x", "0", "체크안함", "미동의"];

export const isSimpleField = (field) => SIMPLE.has(field.type);

const plain = (field) => (field && typeof field.toObject === "function" ? field.toObject() : { ...field });
const squash = (text) => String(text ?? "").replace(/\s+/g, "").toLowerCase();
const label = (field) => String(field?.label || "").slice(0, 40);
const empty = (value) =>
  value === undefined || value === null || (typeof value === "string" && !value.trim()) || (Array.isArray(value) && value.length === 0);

/** 응답하는 사람이 채우는 칸(안내 글 빼고). */
export const respondentFields = (form) =>
  (form?.fields || []).map(plain).filter((field) => field.permission === "respondent" && isFormQuestion(field) && !NO_INPUT.has(field.type));

/**
 * Alter가 대신 낼 수 없는 까닭. 낼 수 있으면 "".
 * @param {object} form AltForm
 * @param {{ weekday?: boolean }} [opts] weekday: 요일마다 내는 활동인지(불러온 쪽이 판정)
 */
export const cannotSubmitFor = (form, { weekday = false } = {}) => {
  if (weekday) return "요일마다 회차를 골라 내는 활동이라";
  const fields = respondentFields(form);
  if (!fields.length) return "응답하는 사람이 채울 칸이 없는 활동이라";
  if (!fields.some(isSimpleField)) return `${[...new Set(fields.map((field) => TYPE_LABEL[field.type] || field.type))].slice(0, 4).join("·")} 칸(${fields.map((field) => `「${label(field)}」`).slice(0, 3).join(", ")})뿐이라`;
  return "";
};

const pickOption = (field, raw) => {
  const options = (field.options || []).map(String);
  const text = String(raw ?? "").trim();
  const exact = options.find((one) => one === text);
  if (exact !== undefined) return { value: exact };
  const same = options.filter((one) => squash(one) === squash(text));
  if (same.length === 1) return { value: same[0] };
  const bare = text.endsWith("번") ? text.slice(0, -1).trim() : text;
  const numbered = /^\d+$/.test(bare) ? Number(bare) : NaN;
  if (Number.isInteger(numbered) && numbered >= 1 && numbered <= options.length) return { value: options[numbered - 1] };
  return { error: `「${label(field)}」의 보기에 ${quoteWith(text.slice(0, 30), "이/가")} 없습니다. 보기: ${options.join(" / ")}` };
};

const listOf = (raw) =>
  (Array.isArray(raw) ? raw : String(raw ?? "").split(/[,，、/]/))
    .map((one) => String(one).trim())
    .filter(Boolean);

const DAY_TEXT = /^\d{4}-\d{2}-\d{2}$/;
const topOf = (field) => (field.type === "rating" ? Number(field.validation?.maxStars) || DEFAULT_TOP : Number(field.validation?.max ?? DEFAULT_TOP));

const numberValue = (field, text, min, max) => {
  const value = typeof text === "number" ? text : Number(String(text ?? "").replace(/,/g, ""));
  if (!Number.isFinite(value) || String(text ?? "").trim() === "") return { error: `「${label(field)}」에는 숫자를 넣어야 합니다.` };
  if (min !== undefined && min !== null && value < Number(min)) return { error: `${quoteWith(label(field), "은/는")} ${min} 이상이어야 합니다.` };
  if (max !== undefined && max !== null && value > Number(max)) return { error: `${quoteWith(label(field), "은/는")} ${max} 이하여야 합니다.` };
  return { value };
};

/** 칸 하나의 답을 저장할 값으로. */
export const answerValue = (field, raw, { people = [], now, zone } = {}) => {
  const text = typeof raw === "string" ? raw.trim() : raw;
  switch (field.type) {
    case "text":
    case "textarea": {
      const value = amountWords(text ?? ""); // 문서 자리는 맞추는데 답 칸은 빠져 「468,400원 (사십육만사천사백원정)」이 결재 카드에 올랐다(2026-12-28 시험판 ch-01a)
      const max = Number(field.validation?.maxLength);
      if (max > 0 && value.length > max) return { error: `${quoteWith(label(field), "은/는")} ${max}자까지입니다(지금 ${value.length}자).` };
      return { value };
    }
    case "number":
      return numberValue(field, text, field.validation?.min, field.validation?.max);
    case "rating":
    case "scale": {
      const made = numberValue(field, text, field.type === "rating" ? 1 : field.validation?.min ?? 1, topOf(field));
      return made.error || Number.isInteger(made.value) ? made : { error: `「${label(field)}」에는 정수를 넣어야 합니다.` };
    }
    case "date":
    case "multiDate": {
      const days = field.type === "date" ? [String(text ?? "")] : [...new Set(listOf(text))].sort();
      if (!days.every((day) => DAY_TEXT.test(day))) return { error: `「${label(field)}」 날짜는 YYYY-MM-DD 꼴로 넣으세요${field.type === "date" ? "" : "(여럿은 쉼표)"}.` };
      const bad = dateRuleError(field, days, now, zone);
      return bad ? { error: bad.message } : { value: field.type === "date" ? days[0] : days };
    }
    case "link":
      return /^https?:\/\/\S+$/.test(String(text ?? "")) ? { value: { url: String(text) } } : { error: `「${label(field)}」에는 http로 시작하는 주소를 넣으세요.` };
    case "userSelect": {
      const person = findPerson(people, String(text ?? ""));
      return person ? { value: person } : { error: `「${label(field)}」에 넣을 ${quoteWith(String(text ?? "").slice(0, 30), "을/를")} 보드 구성원에서 한 사람으로 찾지 못했습니다.` };
    }
    case "time": {
      const m = String(text ?? "").match(/^(\d{1,2}):(\d{2})$/);
      if (!m || Number(m[1]) > 23 || Number(m[2]) > 59) return { error: `「${label(field)}」 시각은 HH:MM 꼴로 넣으세요.` };
      return { value: `${m[1].padStart(2, "0")}:${m[2]}` };
    }
    case "multiSelect": {
      const picked = [];
      for (const one of listOf(text)) {
        const hit = pickOption(field, one);
        if (hit.error) return hit;
        if (!picked.includes(hit.value)) picked.push(hit.value);
      }
      return { value: picked };
    }
    case "checkbox": {
      if (typeof text === "boolean") return { value: text };
      const word = squash(text);
      if (YES.includes(word)) return { value: true };
      if (NO.includes(word)) return { value: false };
      return { error: `${quoteWith(label(field), "은/는")} 체크 칸입니다. 예 또는 아니오로 넣으세요.` };
    }
    default:
      if (CHOICE.has(field.type)) return pickOption(field, text);
      return { error: `「${label(field)}」 칸은 Alter가 채우지 않습니다.` };
  }
};

/** 카드·답에 보일 값 글. */
export const answerShown = (field, value) => {
  if (field.type === "checkbox") return value ? "체크함" : "체크 안 함";
  if (Array.isArray(value)) return value.join(", ");
  if (value && typeof value === "object") return String(value.userName || value.url || "");
  return String(value).replace(/\s+/g, " ").slice(0, 80);
};

/** 이 답에서 보이는 칸들. 문서 자리·결재 칸도 같은 판정을 쓴다(lib/formalResponse.js). */
export const visibleTo = (fields, data, { now, zone } = {}) => fields.filter((field) => isFieldVisible(field, data, { now, timeZone: zone }));

/** 답에 따라 보이는 칸이면 그 조건 한 마디. */
export const conditionText = (field, all) => {
  const { enabled, conditions = [], logic } = field.displayCondition || {};
  if (!enabled || !conditions.length) return "";
  const each = conditions.map((one) => `「${label(all.find((other) => String(other._id) === String(one.fieldId)) || { label: one.fieldId })}」 ${one.operator} ${[].concat(one.value ?? "").join("·")}`.trim());
  return ` [${each.join(logic === "or" ? " 또는 " : " 그리고 ")}일 때만 보임]`;
};
/** 답 칸 목록(값 없이 불렀을 때·칸을 못 찾았을 때 모델에게 준다). */
export const answerGuide = (form) => {
  const all = (form?.fields || []).map(plain);
  return respondentFields(form)
    .map((field) => {
      const no = all.findIndex((each) => String(each._id) === String(field._id)) + 1;
      const options = field.options?.length ? ` 보기 ${field.options.join(" / ")}` : field.type === "scale" || field.type === "rating" ? ` 1~${topOf(field)}` : "";
      return `${no}. 「${label(field)}」 ${TYPE_LABEL[field.type] || field.type}${options}${field.required ? " (필수)" : ""}${isSimpleField(field) ? "" : " — 응답 화면에서만 넣음"}${conditionText(field, all)}`;
    })
    .join("\n");
};

/**
 * 답 목록을 칸 값으로. 문항 번호는 활동 전체 칸 순서(read_form_responses·edit_activity와 같음)다.
 * 응답 칸이 하나뿐이면 문항을 비워도 그 칸으로 본다.
 * @param {object} form AltForm
 * @param {Array<{ question?: number|string, answer: unknown }>} answers
 * @param {{ people?: object[], now?: Date, zone?: string, draft?: boolean }} [opts] people: 사람 칸의 후보, draft: 임시 저장(필수가 비어도 됨)
 * @returns {{ error?: string, data?: object, lines?: string[], shown?: object[], hidden?: string[], manual?: string[], left?: string[], draft?: boolean }}
 *   hidden: 지금 답에서는 보이지 않아 뺀 칸, manual: 화면에서 넣을 칸, draft: 화면에서만 넣는 필수 칸이 있어 임시 저장으로 낸다
 */
export const buildResponseData = (form, answers = [], { people, now, zone, draft = false } = {}) => {
  const all = (form?.fields || []).map(plain);
  const fillable = respondentFields(form);
  const given = {};
  for (const one of answers) {
    let field = null;
    if (one?.question === undefined || one?.question === null || one?.question === "") {
      if (fillable.length !== 1) return { error: "어느 문항의 답인지 question에 번호나 문항 글을 넣어 다시 부르세요." };
      field = fillable[0];
    } else {
      const hit = findQuestion(all, one.question);
      if (hit.error) return { error: hit.error };
      field = all[hit.index];
      if (!fillable.some((each) => each._id === field._id)) return { error: `${quoteWith(label(field), "은/는")} 응답하는 사람이 채우는 칸이 아닙니다.` };
    }
    if (field._id in given) return { error: `「${label(field)}」의 답이 두 번 들어왔습니다.` };
    if (empty(one?.answer) || isNullText(one.answer)) continue; // 모르는 칸을 빈 글로 넘긴 것은 비워 두겠다는 뜻이다
    const made = answerValue(field, one.answer, { people, now, zone });
    if (made.error) return { error: made.error };
    if (!empty(made.value)) given[field._id] = made.value;
  }
  const visible = visibleTo(fillable, given, { now, zone });
  const answered = visible.filter((field) => field._id in given);
  const missing = visible.filter((field) => isSimpleField(field) && field.required && field.type !== "checkbox" && empty(given[field._id]));
  if (missing.length && !draft) {
    return {
      error: `꼭 채울 칸의 답이 없습니다: ${missing.map((field) => `「${label(field)}」${field.options?.length ? `(보기 ${field.options.join(" / ")})` : ""}`).join(", ")}. 사용자가 한 말에 있으면 넣어 다시 부르고, 없으면 그 답을 한 번에 물은 뒤 다시 부르세요.`,
    };
  }
  if (!answered.length) return { error: "낼 답이 없습니다. answers에 문항과 답을 넣어 다시 부르세요." };
  const manual = visible.filter((field) => !isSimpleField(field));
  return {
    data: Object.fromEntries(answered.map((field) => [field._id, given[field._id]])),
    lines: answered.map((field) => `${all.findIndex((each) => each._id === field._id) + 1}. ${label(field)}: ${answerShown(field, given[field._id])}`),
    shown: answered.map((field) => ({ label: String(field.label || ""), value: answerShown(field, given[field._id]) })),
    hidden: fillable.filter((field) => field._id in given && !visible.includes(field)).map(label),
    left: missing.map(label),
    manual: manual.map(label),
    byHand: manual.filter((field) => field.required).map(label), // 화면에서 넣어야 낼 수 있는 칸
    draft: draft || manual.some((field) => field.required),
  };
};
