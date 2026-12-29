/**
 * 「자유」 중복 검사(화면 이름: 선착순·자리 예약)에서 값마다 몇 자리가 남았는지 센다.
 * 응답 화면이 고르기 전에 남은 자리와 마감을 보여 주는 데 쓴다. 자리를 실제로 잡는 것은 dupCounters.js다.
 */
import { buildDupCounterKeys, dupFieldType, isEmptyDupValue, multiDateDupField } from "./altForms.js";

/** 보기 목록이 있는 문항: 보기마다 센다. */
const OPTION_TYPES = new Set(["select", "radio", "multiSelect"]);
/** 보기 목록이 없는 문항: 고른 날짜마다 센다. */
const DATE_TYPES = new Set(["date", "multiDate"]);
const DAY_KEY = /^\d{4}-\d{2}-\d{2}$/;
/** 한 번에 세는 날짜 수의 상한 */
const MAX_DATES = 100;

export const isSeatFieldType = (type) => OPTION_TYPES.has(type) || DATE_TYPES.has(type);

const distinctTexts = (values) => [...new Set(values.filter((value) => typeof value === "string" && value !== ""))];

/** 자리를 셀 값: 보기 문항은 보기 모두, 날짜 문항은 지금 고른 날짜 */
const seatValues = (field, current) => {
  if (!DATE_TYPES.has(dupFieldType(field))) return distinctTexts(Array.isArray(field.options) ? field.options : []);
  const picked = Array.isArray(current) ? current : [current];
  return distinctTexts(picked)
    .filter((value) => DAY_KEY.test(value))
    .slice(0, MAX_DATES);
};

const plainData = (data) => (data instanceof Map ? Object.fromEntries(data) : data || {});

/** 조합 키마다 낸 응답 수 */
const countKeys = (dupFields, dateField, rows, excludeRowId) => {
  const excluded = excludeRowId ? String(excludeRowId) : "";
  const counts = new Map();
  for (const row of rows || []) {
    if (excluded && String(row?._id) === excluded) continue;
    const data = plainData(row?.data);
    for (const key of buildDupCounterKeys(dupFields, (id) => data[id], dateField)) {
      counts.set(key, (counts.get(key) || 0) + 1);
    }
  }
  return counts;
};

/**
 * 한 문항의 값마다 남은 자리. 함께 묶인 다른 문항이 비어 있으면 셀 수 없다(ready: false).
 * 여러 날짜·교시를 골랐으면 가장 적게 남은 것을 따른다.
 * @param {Object} params
 * @param {Array} params.dupFields 묶인 문항
 * @param {Object} params.targetField 자리를 보일 문항
 * @param {Object} params.values 지금 고른 값 `{ 문항 id: 값 }`
 * @param {Array} [params.rows] 제출본 `{ _id, data }`
 * @param {number} params.allowedCount 같은 값을 받는 수
 * @param {string} [params.excludeRowId] 수정 중인 자신의 응답
 * @returns {{ ready: boolean, left: Record<string, number>, options: string[] }} options는 아직 고를 수 있는 값(양식 순서)
 */
export const freeSeats = ({ dupFields, targetField, values, rows, allowedCount, excludeRowId }) => {
  const fields = dupFields || [];
  const targetId = targetField?._id != null ? String(targetField._id) : "";
  const current = values && typeof values === "object" ? values : {};
  const siblings = fields.filter((field) => String(field._id) !== targetId);
  if (!targetId || siblings.length === fields.length || siblings.some((field) => isEmptyDupValue(current[String(field._id)]))) {
    return { ready: false, left: {}, options: [] };
  }
  const limit = Number(allowedCount);
  const cap = Number.isFinite(limit) && limit > 0 ? limit : 1;
  const dateField = multiDateDupField(fields);
  const counts = countKeys(fields, dateField, rows, excludeRowId);
  const left = {};
  const options = [];
  for (const value of seatValues(targetField, current[targetId])) {
    const keys = buildDupCounterKeys(fields, (id) => (String(id) === targetId ? value : current[String(id)]), dateField);
    if (keys.length === 0) continue;
    left[value] = Math.max(0, Math.min(...keys.map((key) => cap - (counts.get(key) || 0))));
    if (left[value] > 0) options.push(value);
  }
  return { ready: true, left, options };
};
