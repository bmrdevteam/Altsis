/**
 * 서버가 만드는 화면 글에 「종류(키)와 값」을 덧붙이는 한 통로. No domain imports.
 *
 * 한국어 글(text)은 지금까지와 같은 글자로 만들고 그대로 보낸다(Alter·저장·한국어 화면이 읽는 글).
 * 옆에 `i18n: { key, params }`를 덧붙이면 다른 언어 화면이 그 키의 사전 글로 그린다(프런트 alterUi/say.ts).
 * - 카드 조각(제목·요약·항목·주석)은 i18n 칸에 직접 싣는다(core/confirmation.js가 다듬어 내보낸다).
 * - 생각 과정 줄(단계 글·도구 결과 한 줄)은 글만 넘기면 된다. say로 만든 글은 saidOf가 다시 알아본다
 *   (도구 결과에 칸을 더하지 않으므로 Alter에 가는 결과 글자가 달라지지 않는다).
 */
import { SAYINGS } from "./sayings.js";

const KEY_RE = /^[A-Za-z][A-Za-z0-9_.]{0,79}$/;
const PARAM_LIMIT = 8;
const VALUE_LIMIT = 200;
const REMEMBER_LIMIT = 2000;

const fill = (template, params) => template.replace(/\{\{(\w+)\}\}/g, (_, name) => String(params?.[name] ?? ""));

/** 화면에 내보낼 수 있는 i18n 칸만 남긴다(키 모양, 글자·수 값만). 아니면 undefined. */
export const cleanSay = (value) => {
  const key = String(value?.key || "");
  if (!KEY_RE.test(key)) return undefined;
  const params = {};
  for (const [name, raw] of Object.entries(value?.params && typeof value.params === "object" ? value.params : {}).slice(0, PARAM_LIMIT)) {
    if (typeof raw === "number" && Number.isFinite(raw)) params[name] = raw;
    else if (typeof raw === "string") params[name] = raw.slice(0, VALUE_LIMIT);
  }
  // more: 이 종류의 글이 한국어 글의 일부만 옮긴다(다시 읽은 값·까닭이 더 있다) — 화면이 원문을 펼쳐 볼 수 있게 둔다.
  // check: 저장 뒤 다시 읽어 확인되지 않은 결과 — 화면이 그 사실을 그 언어로 잇는다.
  const check = value?.check === "failed" || value?.check === "error" ? value.check : "";
  return { key, params, ...(value?.more === true ? { more: true } : {}), ...(check ? { check } : {}) };
};

// say로 만든 글 → 그 종류와 값. 같은 글은 같은 종류다(틀이 한 곳이므로). 오래된 것부터 버린다.
const said = new Map();
const remember = (text, i18n) => {
  said.delete(text);
  said.set(text, i18n);
  if (said.size > REMEMBER_LIMIT) said.delete(said.keys().next().value);
};

/**
 * @param {string} key sayings.js의 열쇠
 * @param {Record<string, string | number>} [params] 틀에 끼울 값(사용자 글·수·도구 id)
 * @returns {{ text: string, i18n: { key: string, params: object } }}
 */
export const say = (key, params = {}) => {
  const template = SAYINGS[key];
  if (typeof template !== "string") throw new Error(`없는 화면 글 열쇠입니다: ${key}`);
  const out = { text: fill(template, params), i18n: cleanSay({ key, params }) };
  remember(out.text, out.i18n);
  return out;
};

/**
 * 한국어 글은 따로 만들고(조사가 갈리거나 날짜가 끼어 틀과 다를 때) 다른 언어 화면의 종류만 붙인다.
 * 글은 받은 그대로다. 사전의 ko 글은 그 종류의 대표 문장(「을(를)」)이다.
 */
export const sayAs = (text, key, params = {}) => {
  if (typeof SAYINGS[key] !== "string") throw new Error(`없는 화면 글 열쇠입니다: ${key}`);
  const out = { text: String(text ?? ""), i18n: cleanSay({ key, params }) };
  remember(out.text, out.i18n);
  return out;
};

/**
 * 저장 결과 글의 종류와 값(다른 언어 화면용). 도구가 say로 만든 글이면 그 종류, 아니면 「도구 이름: 저장했습니다」 일반 문구.
 * 화면은 값의 tool(도구 id)로 그 언어의 도구 이름을 끼운다. 결과 글(text)은 바꾸지 않는다.
 */
export const savedSay = (summary, tool, ok = true) =>
  (ok && saidOf(summary)) || cleanSay({ key: ok ? "say.result.saved" : "say.result.itemFailed", params: { tool: String(tool || "") } });

/**
 * 결과 글이 종류의 글보다 많은 것을 말할 때의 표시를 붙인다(글과 종류는 그대로).
 * more: 다시 읽은 값·확인되지 않은 까닭·저장하지 못한 까닭이 글에 더 있다. check: 확인되지 않은 저장(failed·error).
 */
export const sayWith = (said, { more = false, check = "" } = {}) =>
  cleanSay({ ...said, ...(more ? { more: true } : {}), ...(check ? { check } : {}) });

/** 화면에 내보낼 결과 종류 목록(줄마다 하나). 남는 것이 없으면 undefined. */
export const cleanSayList = (list) => {
  const out = (Array.isArray(list) ? list : []).slice(0, 8).map(cleanSay).filter(Boolean);
  return out.length ? out : undefined;
};

/** say로 만든 글이면 그 종류와 값, 아니면 undefined. */
export const saidOf = (text) => said.get(String(text ?? "").trim());

const isSaid = (value) => Boolean(value && typeof value === "object" && typeof value.text === "string" && value.i18n);
const textOf = (value) => (isSaid(value) ? value.text : value);

/**
 * 확인 카드 항목 한 줄. 이름표·값·바꾸기 전 값에 say 결과를 넘기면 글과 i18n 칸으로 나눠 싣는다.
 * 사용자 글(이름·제목·본문)은 글자 그대로 넘긴다.
 */
export const sayField = (label, value, before) => {
  const i18n = {
    ...(isSaid(label) ? { label: label.i18n } : {}),
    ...(isSaid(value) ? { value: value.i18n } : {}),
    ...(isSaid(before) ? { before: before.i18n } : {}),
  };
  return {
    label: textOf(label),
    value: textOf(value),
    ...(before !== undefined ? { before: textOf(before) } : {}),
    ...(Object.keys(i18n).length ? { i18n } : {}),
  };
};

/** 덩이·카드의 i18n 칸(이름 → { key, params })을 다듬는다. 남는 것이 없으면 undefined. */
export const cleanSayMap = (map, names) => {
  const out = {};
  for (const name of names) {
    const one = cleanSay(map?.[name]);
    if (one) out[name] = one;
  }
  return Object.keys(out).length ? out : undefined;
};
