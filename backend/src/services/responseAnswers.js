/**
 * 응답을 낼 때의 답 검사 한 곳(#2620).
 * 처음 낼 때와 「수정」해서 다시 낼 때가 같은 함수를 지난다. 예전에는 숨은 질문 비우기·필수·날짜 검사가
 * 처음 내는 가지에만 있어, 다시 내면 숨은 답이 남고 막아 둔 날짜도 저장됐다.
 */
import { isFieldVisible } from "./altForms.js";
import { assertAiChatRequiredOnSubmit } from "./formAiChat.js";
import { validateDocResponseField } from "../utils/docResponseField.js";
import { sentence } from "../messages/sentences.js";
import { DEFAULT_TIME_ZONE, wallPartsToUtc } from "../utils/schoolTime.js";

/** 날짜 칸의 값(「YYYY-MM-DD」)의 숫자. 꼴이 다르면 null. 그달에 없는 날은 예전처럼 다음 달로 넘겨 읽는다. */
const dayPartsOf = (value) => {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(typeof value === "string" ? value : "");
  if (!match || +match[2] < 1 || +match[2] > 12 || +match[3] < 1 || +match[3] > 31) return null;
  return { year: +match[1], month: +match[2], day: +match[3] };
};
const weekdayOfParts = (parts) => (parts ? new Date(Date.UTC(parts.year, parts.month - 1, parts.day)).getUTCDay() : NaN);
/** 그 날짜에서 며칠 옮긴 날의 그 시각(학교 시간대). 꼴이 틀리면 Invalid Date. */
const wallAt = (parts, dayShift, hour, minute, zone) =>
  parts ? wallPartsToUtc({ ...parts, day: parts.day + dayShift, hour, minute: minute ?? NaN }, zone) : new Date(NaN);

/** 응답자가 쓰는 칸 */
export const respondentFieldsOf = (form) =>
  (form.fields || []).filter((f) => f.permission === "respondent" && f.type !== "content");

/** 낼 답: 보이는 칸은 받은 값, 숨은 칸은 null. answers는 화면이 보인 전체 답(다시 낼 때는 저장된 값에 받은 값을 얹은 것). */
export const visibleAnswers = (fields, answers) => {
  const data = {};
  for (const field of fields) {
    const id = field._id.toString();
    if (!isFieldVisible(field, answers)) data[id] = null;
    else if (id in answers) data[id] = answers[id];
  }
  return data;
};

const blank = (value) => value === undefined || value === null || value === "" || (Array.isArray(value) && value.length === 0);

/**
 * 날짜 칸 제한(시작·끝·요일·고를 수 있는 시간). 어긋나면 알릴 말(응답 본문 `{ message, code, params }`), 아니면 null.
 * 요일과 「고를 수 있는 시간」은 학교 시간대(`zone`)의 달력·벽시계로 본다.
 */
export const dateRuleError = (field, rawValue, now = new Date(), zone = DEFAULT_TIME_ZONE) => {
  if (!rawValue) return null;
  const v = field.validation;
  const dates = Array.isArray(rawValue) ? rawValue : [rawValue];
  for (const value of dates) {
    if (v?.minDate && value < v.minDate) return sentence("dateAfterMin", { label: field.label, date: v.minDate });
    if (v?.maxDate && value > v.maxDate) return sentence("dateBeforeMax", { label: field.label, date: v.maxDate });
    if (v?.allowedDays && v.allowedDays.length < 7 && !v.allowedDays.includes(weekdayOfParts(dayPartsOf(value)))) {
      return sentence("dateWeekdayNotAllowed", { label: field.label });
    }
    if (v?.availableFrom && v?.availableUntil) {
      const [fH, fM] = v.availableFrom.split(":").map(Number);
      const [uH, uM] = v.availableUntil.split(":").map(Number);
      const parts = dayPartsOf(value);
      const winStart = wallAt(parts, -(v.availableFromDays ?? 1), fH, fM, zone);
      const winEnd = wallAt(parts, v.availableUntilDays ?? 0, uH, uM, zone);
      if (now.getTime() < winStart.getTime() || now.getTime() > winEnd.getTime()) return sentence("dateNotAvailableNow", { label: field.label });
    }
  }
  return null;
};

/**
 * 보이는 칸의 답 검사: 문서 응답, AI 대화 필수, 필수, 날짜 제한. 첫 오류 말(응답 본문 `{ message, code, params }`) 또는 null.
 * 결재·회람 칸은 따로(validateApprovalSubmit) 본다. zone은 학교 시간대(날짜 칸의 요일·시간 제한).
 */
export const answerError = async (form, data, { answers, academyId, user, rowId = null, zone = DEFAULT_TIME_ZONE }) => {
  for (const field of respondentFieldsOf(form)) {
    if (!isFieldVisible(field, answers)) continue;
    const value = data[field._id.toString()];
    if (field.type === "docResponse") {
      const docError = validateDocResponseField(field, value);
      if (docError) return docError;
      continue;
    }
    if (field.type === "aiChat") {
      const aiError = await assertAiChatRequiredOnSubmit({ academyId, form, row: rowId ? { _id: rowId } : null, field, visible: true, user });
      if (aiError) return aiError;
      continue;
    }
    if (field.type === "approval" || field.type === "circulation") continue;
    if (field.required && blank(value)) return sentence("requiredFieldMissing", { label: field.label });
    if (field.type === "date" || field.type === "multiDate") {
      const dateError = dateRuleError(field, value, new Date(), zone);
      if (dateError) return dateError;
    }
  }
  return null;
};
