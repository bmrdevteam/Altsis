/**
 * 응답을 낼 때의 답 검사 한 곳(#2620).
 * 처음 낼 때와 「수정」해서 다시 낼 때가 같은 함수를 지난다. 예전에는 숨은 질문 비우기·필수·날짜 검사가
 * 처음 내는 가지에만 있어, 다시 내면 숨은 답이 남고 막아 둔 날짜도 저장됐다.
 */
import { isFieldVisible } from "./altForms.js";
import { assertAiChatRequiredOnSubmit } from "./formAiChat.js";
import { validateDocResponseField } from "../utils/docResponseField.js";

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

/** 날짜 칸 제한(시작·끝·요일·고를 수 있는 시간). 어긋나면 알릴 말, 아니면 null. */
export const dateRuleError = (field, rawValue, now = new Date()) => {
  if (!rawValue) return null;
  const v = field.validation;
  const dates = Array.isArray(rawValue) ? rawValue : [rawValue];
  for (const value of dates) {
    if (v?.minDate && value < v.minDate) return `${field.label}: ${v.minDate} 이후 날짜를 선택해주세요.`;
    if (v?.maxDate && value > v.maxDate) return `${field.label}: ${v.maxDate} 이전 날짜를 선택해주세요.`;
    if (v?.allowedDays && v.allowedDays.length < 7 && !v.allowedDays.includes(new Date(`${value}T00:00:00`).getDay())) {
      return `${field.label}: 해당 요일은 선택할 수 없습니다.`;
    }
    if (v?.availableFrom && v?.availableUntil) {
      const [fH, fM] = v.availableFrom.split(":").map(Number);
      const [uH, uM] = v.availableUntil.split(":").map(Number);
      const winStart = new Date(`${value}T00:00:00`);
      winStart.setDate(winStart.getDate() - (v.availableFromDays ?? 1));
      winStart.setHours(fH, fM, 0, 0);
      const winEnd = new Date(`${value}T00:00:00`);
      winEnd.setDate(winEnd.getDate() + (v.availableUntilDays ?? 0));
      winEnd.setHours(uH, uM, 0, 0);
      if (now.getTime() < winStart.getTime() || now.getTime() > winEnd.getTime()) return `${field.label}: 현재 시간에 선택할 수 없는 날짜입니다.`;
    }
  }
  return null;
};

/**
 * 보이는 칸의 답 검사: 문서 응답, AI 대화 필수, 필수, 날짜 제한. 첫 오류 말 또는 null.
 * 결재·회람 칸은 따로(validateApprovalSubmit) 본다.
 */
export const answerError = async (form, data, { answers, academyId, user, rowId = null }) => {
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
    if (field.required && blank(value)) return `필수 항목을 입력해주세요: ${field.label}`;
    if (field.type === "date" || field.type === "multiDate") {
      const dateError = dateRuleError(field, value);
      if (dateError) return dateError;
    }
  }
  return null;
};
