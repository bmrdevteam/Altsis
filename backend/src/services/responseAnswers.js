/**
 * 응답을 낼 때의 답 검사 한 곳(#2620).
 * 처음 낼 때와 「수정」해서 다시 낼 때가 같은 함수를 지난다. 예전에는 숨은 질문 비우기·필수·날짜 검사가
 * 처음 내는 가지에만 있어, 다시 내면 숨은 답이 남고 막아 둔 날짜도 저장됐다.
 */
import { isFieldVisible } from "./altForms.js";
import { assertAiChatRequiredOnSubmit } from "./formAiChat.js";
import { validateDocResponseField } from "../utils/docResponseField.js";
import { sentence } from "../messages/sentences.js";
import { dateRuleError } from "../utils/dateRule.js";
import { loadSchoolTimeZone } from "./academyTimeZone.js";

export { dateRuleError };

/** 응답자가 쓰는 칸 */
export const respondentFieldsOf = (form) =>
  (form.fields || []).filter((f) => f.permission === "respondent" && f.type !== "content");

/** 낼 답: 보이는 칸은 받은 값, 숨은 칸은 null. answers는 화면이 보인 전체 답(다시 낼 때는 저장된 값에 받은 값을 얹은 것). clock은 자동 값 조건의 기준(altForms.conditionClock). */
export const visibleAnswers = (fields, answers, clock) => {
  const data = {};
  for (const field of fields) {
    const id = field._id.toString();
    if (!isFieldVisible(field, answers, clock)) data[id] = null;
    else if (id in answers) data[id] = answers[id];
  }
  return data;
};

const blank = (value) => value === undefined || value === null || value === "" || (Array.isArray(value) && value.length === 0);

/**
 * 보이는 칸의 답 검사: 문서 응답, AI 대화 필수, 필수, 날짜 제한. 첫 오류 말(응답 본문 `{ message, code, params }`) 또는 null.
 * 결재·회람 칸은 따로(validateApprovalSubmit) 본다.
 */
export const answerError = async (form, data, { answers, academyId, user, rowId = null, clock }) => {
  let zone;
  for (const field of respondentFieldsOf(form)) {
    if (!isFieldVisible(field, answers, clock)) continue;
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
      // 요일·시간 제한은 조건과 같은 시계(clock)로 본다. 자동 값 조건이 없는 양식은 clock에 시간대가 없어 여기에서 한 번 읽는다.
      zone ??= clock?.timeZone ?? (await loadSchoolTimeZone(academyId));
      const dateError = dateRuleError(field, value, clock?.now, zone);
      if (dateError) return dateError;
    }
  }
  return null;
};
