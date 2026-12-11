/**
 * 사용자에게 나가는 글의 마지막 손질. 모델에게 규칙을 더 얹지 않고 코드가 보장한다.
 * - 날짜(core/koDates): 틀린 요일은 고치고 빠진 요일은 붙인다. "다음 주 금요일"처럼 읽는 날에 따라
 *   바뀌는 말 뒤에는 실제 날짜를 붙인다. 초안은 나중에 읽히므로 "내일·모레"에도 붙인다.
 * - 내부 말: 도구 이름은 그 라벨로, '도구 결과' 같은 말은 사용자 말로 바꾼다.
 * 도구 이름은 실행 목록에서 받는다(agent 코드에 도구 이름을 쓰지 않는다).
 */

import { anchorRelativeDates, groundWeekdays } from "../core/koDates.js";
import { particle } from "../core/particle.js";

const PAIRS = { 으로: "으로/로", 로: "으로/로", 을: "을/를", 를: "을/를", 이: "이/가", 가: "이/가", 은: "은/는", 는: "은/는", 과: "과/와", 와: "과/와" };

const escape = (text) => String(text).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const INTERNAL_PHRASES = [
  [/도구\s*결과/g, "조회 결과"],
  [/도구에서/g, "조회한 자료에서"],
  [/도구를\s*(호출|사용)해/g, "조회해"],
  [/도구\s*호출/g, "조회"],
];

/** @param {Array<{ name?: string, label?: string }>} tools */
export const toolLabelMap = (tools = []) => {
  const map = new Map();
  for (const tool of tools) {
    const name = String(tool?.name || "");
    if (name.includes("_")) map.set(name, String(tool?.label || "").trim() || "조회");
  }
  return map;
};

export const plainWords = (text, labels = new Map()) => {
  let out = String(text || "");
  for (const [name, label] of labels) {
    // 라벨로 바꾸면 받침이 달라지므로 바로 뒤 조사도 다시 고른다("get_my_courses로" → "내 수업으로").
    out = out.replace(
      new RegExp(`\`?\\b${escape(name)}\\b\`?(으로|로|을|를|이|가|은|는|과|와)?`, "g"),
      (_m, josa) => `${label}${josa ? particle(label, PAIRS[josa]) : ""}`
    );
  }
  for (const [re, to] of INTERNAL_PHRASES) out = out.replace(re, to);
  return out;
};

// 요일을 먼저 맞추고 붙인 뒤 상대 날짜를 푼다(풀어 붙인 날짜는 요일이 맞으므로 다시 건드리지 않는다).
const groundDates = (text, now, dayWords) =>
  anchorRelativeDates(groundWeekdays(text, { now, insertMissing: true }).text, { now, dayWords }).text;

/** 대화 답: 지금 읽으므로 "내일"은 두고, 주+요일 말과 요일만 맞춘다. */
export const polishAnswer = (text, { now = new Date(), labels } = {}) => groundDates(plainWords(text, labels), now, false);

const DRAFT_FIELDS = { document: "content", activity: "description" };

/** 문서·활동 초안: 나중에 읽히므로 "내일·모레"에도 날짜를 붙인다. */
export const polishDraft = (draft, { now = new Date(), labels } = {}) => {
  const field = draft && DRAFT_FIELDS[draft.kind];
  if (!field || typeof draft[field] !== "string") return draft;
  const text = groundDates(plainWords(draft[field], labels), now, true);
  return text === draft[field] ? draft : { ...draft, [field]: text };
};
