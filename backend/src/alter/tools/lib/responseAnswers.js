/**
 * 내 응답으로 낼 답을 활동의 칸(field) 값으로 바꾼다. No DB.
 *
 * 활동 편집 화면에서 「지금 연 활동에 내 응답으로 '파랑0829'를 제출해 줘」라고 하면 Alter는 응답을 낼 길이 없어
 * 「직접 제출하는 기능을 지원하지 않는다」고 답했다(#1362). 응답 화면의 응답 초안은 칸을 채울 뿐 내지 않는다.
 * 그래서 화면에서 손으로 내는 것과 같은 값(칸 id → 값)을 코드가 만들고, 확인 카드를 누르면 화면과 같은
 * 응답 저장 컨트롤러로 낸다. 값의 꼴은 화면(AltFormRenderer)이 저장하는 꼴과 같다:
 * 글·서술은 글자, 숫자는 수, 날짜 YYYY-MM-DD, 시각 HH:MM, 객관식·드롭다운은 보기 하나, 여럿 고르기는 보기 배열,
 * 체크는 참·거짓. 그 밖의 칸(파일·서명·그림·위치·결재·회람·사용자 고르기 등)과 조건부로 보이는 칸이 있는 활동,
 * 요일마다 내는 활동은(기안문·결재가 있는 활동은 formalResponse.js가 맡는다) Alter가 대신 내지 않고 응답 화면으로 보낸다(화면이 고르는 값을 Alter가 흉내 내지 않게).
 */

import { amountWords } from "../../../utils/hangulAmount.js";
import { quoteWith } from "../../core/particle.js";
import { findQuestion, TYPE_LABEL } from "./activityEdit.js";
import { isFormQuestion } from "../../../utils/formQuestions.js";

/** Alter가 대신 채워 낼 수 있는 칸. */
const SIMPLE = new Set(["text", "textarea", "number", "date", "time", "select", "radio", "multiSelect", "checkbox"]);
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
  (form?.fields || []).map(plain).filter((field) => field.permission === "respondent" && isFormQuestion(field));

/**
 * Alter가 대신 낼 수 없는 까닭. 낼 수 있으면 "".
 * @param {object} form AltForm
 * @param {{ weekday?: boolean }} [opts] weekday: 요일마다 내는 활동인지(불러온 쪽이 판정)
 */
export const cannotSubmitFor = (form, { weekday = false } = {}) => {
  if (weekday) return "요일마다 회차를 골라 내는 활동이라";
  const fields = respondentFields(form);
  if (!fields.length) return "응답하는 사람이 채울 칸이 없는 활동이라";
  const odd = fields.filter((field) => !SIMPLE.has(field.type));
  if (odd.length) {
    const kinds = [...new Set(odd.map((field) => TYPE_LABEL[field.type] || field.type))].slice(0, 4).join("·");
    return `${kinds} 칸(${odd.map((field) => `「${label(field)}」`).slice(0, 3).join(", ")})이 있어`;
  }
  if (fields.some((field) => field.displayCondition?.enabled)) return "답에 따라 보이는 칸이 바뀌는 활동이라";
  if (fields.some((field) => field.type === "date" && field.validation?.availableFrom)) return "고를 수 있는 날짜가 시각에 따라 바뀌는 칸이 있어";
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

const dateOk = (field, text) => {
  const v = field.validation || {};
  if (v.minDate && text < v.minDate) return `${quoteWith(label(field), "은/는")} ${v.minDate} 이후 날짜여야 합니다.`;
  if (v.maxDate && text > v.maxDate) return `${quoteWith(label(field), "은/는")} ${v.maxDate} 이전 날짜여야 합니다.`;
  if (Array.isArray(v.allowedDays) && v.allowedDays.length < 7) {
    const day = new Date(`${text}T00:00:00Z`).getUTCDay();
    if (!v.allowedDays.includes(day)) return `${quoteWith(label(field), "은/는")} 그 요일을 고를 수 없습니다.`;
  }
  return "";
};

/** 칸 하나의 답을 저장할 값으로. */
export const answerValue = (field, raw) => {
  const text = typeof raw === "string" ? raw.trim() : raw;
  switch (field.type) {
    case "text":
    case "textarea": {
      const value = amountWords(text ?? ""); // 문서 자리는 맞추는데 답 칸은 빠져 「468,400원 (사십육만사천사백원정)」이 결재 카드에 올랐다(2026-12-28 시험판 ch-01a)
      const max = Number(field.validation?.maxLength);
      if (max > 0 && value.length > max) return { error: `${quoteWith(label(field), "은/는")} ${max}자까지입니다(지금 ${value.length}자).` };
      return { value };
    }
    case "number": {
      const value = typeof text === "number" ? text : Number(String(text ?? "").replace(/,/g, ""));
      if (!Number.isFinite(value)) return { error: `「${label(field)}」에는 숫자를 넣어야 합니다.` };
      const { min, max } = field.validation || {};
      if (min !== undefined && min !== null && value < Number(min)) return { error: `${quoteWith(label(field), "은/는")} ${min} 이상이어야 합니다.` };
      if (max !== undefined && max !== null && value > Number(max)) return { error: `${quoteWith(label(field), "은/는")} ${max} 이하여야 합니다.` };
      return { value };
    }
    case "date": {
      const value = String(text ?? "");
      if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return { error: `「${label(field)}」 날짜는 YYYY-MM-DD 꼴로 넣으세요.` };
      const bad = dateOk(field, value);
      return bad ? { error: bad } : { value };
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
  return String(value).replace(/\s+/g, " ").slice(0, 80);
};

/**
 * 답 목록을 칸 값으로. 문항 번호는 활동 전체 칸 순서(read_form_responses·edit_activity와 같음)다.
 * 응답 칸이 하나뿐이면 문항을 비워도 그 칸으로 본다.
 * @param {object} form AltForm
 * @param {Array<{ question?: number|string, answer: unknown }>} answers
 * @returns {{ error?: string, data?: object, lines?: string[] }}
 */
export const buildResponseData = (form, answers = []) => {
  const all = (form?.fields || []).map(plain);
  const fillable = respondentFields(form);
  const data = {};
  const lines = [];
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
    if (field._id in data) return { error: `「${label(field)}」의 답이 두 번 들어왔습니다.` };
    const made = answerValue(field, one?.answer);
    if (made.error) return { error: made.error };
    if (empty(made.value)) continue;
    data[field._id] = made.value;
    lines.push(`${all.findIndex((each) => each._id === field._id) + 1}. ${label(field)}: ${answerShown(field, made.value)}`);
  }
  const missing = fillable.filter((field) => field.required && field.type !== "checkbox" && empty(data[field._id]));
  if (missing.length) {
    return {
      error: `꼭 채울 칸의 답이 없습니다: ${missing.map((field) => `「${label(field)}」`).join(", ")}. 사용자에게 그 답을 물은 뒤 다시 부르세요.`,
    };
  }
  if (!lines.length) return { error: "낼 답이 없습니다. answers에 문항과 답을 넣어 다시 부르세요." };
  return { data, lines };
};
