/**
 * 조건부 필드 표시: 이 답에서 이 문항이 보이는가.
 * 응답 검사(services/responseAnswers.js), 초안 저장, 퀴즈 채점(services/quizGrade.js)이 같은 판정을 쓴다.
 */
import { DEFAULT_TIME_ZONE, dayKey, zonedParts } from "../utils/schoolTime.js";

/**
 * 자동 값(오늘 날짜·지금 시각·요일). 셋 다 학교 시간대의 같은 순간에서 읽는다 — 화면(AltFormRenderer)과 같은 값이어야 한다.
 * @param {string} varId
 * @param {{ now?: Date, timeZone?: string }} [clock] 조건을 보는 순간과 학원의 시간대(conditionClock)
 */
const getSystemVariableValue = (varId, { now = new Date(), timeZone = DEFAULT_TIME_ZONE } = {}) => {
  switch (varId) {
    case "_system_date":
      return dayKey(now, timeZone);
    case "_system_time": {
      const { hour, minute } = zonedParts(now, timeZone);
      return `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
    }
    case "_system_day":
      return ["일", "월", "화", "수", "목", "금", "토"][zonedParts(now, timeZone).weekday];
    default:
      return "";
  }
};

/**
 * 조건부 필드 표시 - 조건 평가
 * @param {Object} condition - { fieldId, operator, value }
 * @param {Object} data - 현재 응답 데이터 (fieldId → value)
 * @param {{ now?: Date, timeZone?: string }} [clock] - 자동 값의 기준(conditionClock)
 * @returns {boolean}
 */
export const evaluateCondition = (condition, data, clock) => {
  const fieldId = condition.fieldId?.toString();
  const fieldValue = fieldId?.startsWith("_system_")
    ? getSystemVariableValue(fieldId, clock)
    : data[fieldId];

  switch (condition.operator) {
    case "equals":
      if (Array.isArray(fieldValue)) {
        return fieldValue.includes(condition.value);
      }
      return String(fieldValue ?? "") === String(condition.value ?? "");
    case "notEquals":
      if (Array.isArray(fieldValue)) {
        return !fieldValue.includes(condition.value);
      }
      return String(fieldValue ?? "") !== String(condition.value ?? "");
    case "contains":
      if (Array.isArray(fieldValue)) {
        return fieldValue.includes(condition.value);
      }
      return String(fieldValue ?? "").includes(String(condition.value ?? ""));
    // 아직 고르지 않은 날짜는 앞뒤가 없다(#2586: 빈 값이 「이전」으로 읽혀 질문이 보였다). 화면·서버가 같은 규칙.
    case "before":
      return String(fieldValue ?? "") !== "" && String(fieldValue) < String(condition.value ?? "");
    case "after":
      return String(fieldValue ?? "") !== "" && String(fieldValue) > String(condition.value ?? "");
    case "isEmpty":
      return (
        fieldValue === undefined ||
        fieldValue === null ||
        fieldValue === "" ||
        (Array.isArray(fieldValue) && fieldValue.length === 0)
      );
    case "isNotEmpty":
      return !(
        fieldValue === undefined ||
        fieldValue === null ||
        fieldValue === "" ||
        (Array.isArray(fieldValue) && fieldValue.length === 0)
      );
    default:
      return true;
  }
};

/**
 * 필드의 표시 조건을 평가하여 필드가 보이는지 판단
 * @param {Object} field - AltForm field (displayCondition 포함)
 * @param {Object} data - 현재 응답 데이터
 * @param {{ now?: Date, timeZone?: string }} [clock] - 자동 값의 기준(conditionClock)
 * @returns {boolean} true면 필드 표시
 */
export const isFieldVisible = (field, data, clock) => {
  if (!field.displayCondition?.enabled) return true;
  if (
    !field.displayCondition.conditions ||
    field.displayCondition.conditions.length === 0
  )
    return true;

  const results = field.displayCondition.conditions.map((c) =>
    evaluateCondition(c, data, clock)
  );

  if (field.displayCondition.logic === "or") {
    return results.some((r) => r);
  }
  return results.every((r) => r); // "and" (default)
};
