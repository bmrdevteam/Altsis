/**
 * 서버가 만드는 화면 글에 「종류(키)와 값」을 덧붙이는 한 통로. No domain imports.
 *
 * 한국어 글(text)은 지금까지와 같은 글자로 만들고 그대로 보낸다(Alter·저장·한국어 화면이 읽는 글).
 * 옆에 `i18n: { key, params }`를 덧붙이면 다른 언어 화면이 그 키의 사전 글로 그린다(프런트 alterUi/say.ts).
 * - 카드 조각(제목·요약·항목·주석)은 i18n 칸에 직접 싣는다(core/confirmation.js가 다듬어 내보낸다).
 * - 여러 문장을 이어 만드는 글(카드 주석·요약 = 틀 문장 + 덧붙는 사실들)은 sayJoin으로 잇는다. 글은 조각을 그대로 이은 것이고,
 *   옆의 칸은 조각 목록 `{ parts: [{ key, params }], more? }`이다(more: 종류가 없는 조각이 섞여 있다 — 화면이 원문을 펼쳐 보인다).
 *   카드의 제목·요약·주석은 say·sayJoin으로 만든 글이면 칸을 따로 싣지 않아도 core/confirmation.js가 알아본다.
 * - 생각 과정 줄(단계 글·도구 결과 한 줄)은 글만 넘기면 된다. say로 만든 글은 saidOf가 다시 알아본다
 *   (도구 결과에 칸을 더하지 않으므로 Alter에 가는 결과 글자가 달라지지 않는다).
 */
import { SAYINGS } from "./sayings.js";

const KEY_RE = /^[A-Za-z][A-Za-z0-9_.]{0,79}$/;
const PARAM_LIMIT = 8;
const VALUE_LIMIT = 200;
const KEYS_LIMIT = 400;
const REMEMBER_LIMIT = 2000;
const PARTS_LIMIT = 30; // 채점 카드처럼 줄마다 조각이 붙는 요약(학생 여럿 × 문항)이 넘치지 않게

// 값 가운데 「이름Say」는 고정 낱말의 열쇠다(「켬」·「퀴즈」처럼 값 자리에 오는 시스템 낱말): `{{이름}}` 자리에 그 낱말의 틀을 끼운다.
// 다른 언어 화면은 같은 열쇠로 그 언어의 낱말을 끼운다(프런트 alterUi/say.ts). 사용자 글은 「이름」으로 그대로 넘긴다.
// 「이름Say」가 { key, params }이면 값이 낀 시스템 글(「12,000 Alt/일」)이고, 「이름Says」는 낱말 열쇠 목록(쉼표로 이은 글자 — 「월, 화」)이다.
const wordOf = (one) => (typeof one === "string" ? SAYINGS[one] : typeof SAYINGS[one?.key] === "string" ? fill(SAYINGS[one.key], one.params) : undefined);
const wordsOf = (keys) => (typeof keys === "string" && keys ? keys.split(",").map((key) => SAYINGS[key] ?? "").join(", ") : undefined);
// 값이 문장부호로 끝나는데 틀이 바로 뒤에 문장부호를 또 붙이면 겹친다(「반려 사유: 다시 내 주세요..」): 값의 것만 남긴다(화면 쪽 alterUi/say.ts도 같다).
const ENDS = /[.!?。…！？]$/;
function fill(template, params) {
  return template.replace(/\{\{(\w+)\}\}([.!?。])?/g, (_, name, end = "") => {
    const value = String(wordOf(params?.[`${name}Say`]) || wordsOf(params?.[`${name}Says`]) || (params?.[name] ?? ""));
    return end && ENDS.test(value.trimEnd()) ? value.trimEnd() : `${value}${end}`;
  });
}

/** 화면에 내보낼 수 있는 i18n 칸만 남긴다(키 모양, 글자·수 값만). 아니면 undefined. */
export const cleanSay = (value, nested = false) => {
  if (Array.isArray(value?.parts)) {
    // 조각 목록(sayJoin). 조각은 한 겹이다(조각 안의 조각은 없다).
    const parts = value.parts.filter((part) => !Array.isArray(part?.parts)).slice(0, PARTS_LIMIT).map((one) => cleanSay(one)).filter(Boolean);
    const cut = parts.length < value.parts.length;
    return parts.length ? { parts, ...(value.more === true || cut ? { more: true } : {}) } : undefined;
  }
  const key = String(value?.key || "");
  if (!KEY_RE.test(key)) return undefined;
  const params = {};
  for (const [name, raw] of Object.entries(value?.params && typeof value.params === "object" ? value.params : {}).slice(0, PARAM_LIMIT)) {
    if (typeof raw === "number" && Number.isFinite(raw)) params[name] = raw;
    else if (typeof raw === "string") params[name] = raw.slice(0, name.endsWith("Says") ? KEYS_LIMIT : VALUE_LIMIT);
    else if (!nested && name.endsWith("Say") && raw && typeof raw === "object" && cleanSay(raw, true)) params[name] = cleanSay(raw, true);
  }
  // more: 이 종류의 글이 한국어 글의 일부만 옮긴다(다시 읽은 값·까닭이 더 있다) — 화면이 원문을 펼쳐 볼 수 있게 둔다.
  // check: 저장 뒤 다시 읽어 확인되지 않은 결과 — 화면이 그 사실을 그 언어로 잇는다.
  const check = value?.check === "failed" || value?.check === "error" ? value.check : "";
  return { key, params, ...(value?.more === true ? { more: true } : {}), ...(check ? { check } : {}) };
};

// say로 만든 글 → 그 종류와 값. 같은 글은 같은 종류다(틀이 한 곳이므로). 오래된 것부터 버린다.
const saidTexts = new Map();
const remember = (text, i18n) => {
  saidTexts.delete(text);
  saidTexts.set(text, i18n);
  if (saidTexts.size > REMEMBER_LIMIT) saidTexts.delete(saidTexts.keys().next().value);
};

/**
 * @param {string} key sayings.js의 열쇠
 * @param {Record<string, string | number>} [params] 틀에 끼울 값(사용자 글·수·도구 id)
 * @returns {{ text: string, i18n: { key: string, params: object } }}
 */
export const say = (key, params = {}) => {
  const template = SAYINGS[key];
  if (typeof template !== "string") throw new Error(`없는 화면 글 열쇠입니다: ${key}`);
  return said(fill(template, params), key, params);
};

// 값이 한도보다 길면 종류를 싣지 않는다: 잘린 값으로 그리면 다른 언어 화면만 글의 일부를 잃는다. 종류가 없는 글은 화면이 원문을 펼쳐 보인다.
const fits = (params) =>
  Object.keys(params).length <= PARAM_LIMIT &&
  Object.entries(params).every(([name, value]) => (typeof value === "string" ? value.length <= (name.endsWith("Says") ? KEYS_LIMIT : VALUE_LIMIT) : !value || typeof value !== "object" || fits(value.params || {})));
const said = (text, key, params) => {
  if (!fits(params)) return { text };
  const out = { text, i18n: cleanSay({ key, params }) };
  remember(out.text.trim(), out.i18n);
  return out;
};

/**
 * 다른 언어 화면에 끼울 이름 목록 값(「가, 나 +2」). 한국어 글의 「외 2명」처럼 낱말이 섞이지 않게 수만 적는다.
 * 글(text)은 도구가 따로 만든다 — 이것은 sayAs의 값으로만 쓴다.
 */
export const listParam = (shown, total = shown.length) => `${shown.join(", ")}${total > shown.length ? ` +${total - shown.length}` : ""}`;

/**
 * 값 자리에 오는 고정 낱말(「켬」·「표」·「퀴즈」). 글이 짧아 사용자 글과 같을 수 있으므로 기억하지 않는다 —
 * 종류는 항목 칸에 직접 싣거나(sayField) 다른 틀의 값(`이름Say`)으로 넘긴다.
 */
export const sayWord = (key) => {
  if (!key.startsWith("say.word.") || typeof SAYINGS[key] !== "string") throw new Error(`없는 낱말 열쇠입니다: ${key}`);
  return { text: SAYINGS[key], i18n: cleanSay({ key, params: {} }) };
};

/**
 * 값 자리에 오는 짧은 시스템 값(「3명」·「2개」). 글이 짧아 사용자 글과 같을 수 있으므로 기억하지 않는다 — sayField로 칸에 직접 싣는다.
 */
export const sayValue = (key, params = {}) => {
  if (!key.startsWith("say.value.") || typeof SAYINGS[key] !== "string") throw new Error(`없는 값 열쇠입니다: ${key}`);
  return { text: fill(SAYINGS[key], params), i18n: cleanSay({ key, params }) };
};

/** 글은 도구가 만든 값 그대로이고(날짜 글 등) 칸에 실을 종류만 붙인다. 기억하지 않는다 — sayField로 칸에 직접 싣는다. */
export const sayValueAs = (text, key, params = {}) => {
  if (!key.startsWith("say.value.") || typeof SAYINGS[key] !== "string") throw new Error(`없는 값 열쇠입니다: ${key}`);
  return { text: String(text ?? ""), i18n: cleanSay({ key, params }) };
};

/**
 * 한국어 글은 따로 만들고(조사가 갈리거나 날짜가 끼어 틀과 다를 때) 다른 언어 화면의 종류만 붙인다.
 * 글은 받은 그대로다. 사전의 ko 글은 그 종류의 대표 문장(「을(를)」)이다.
 */
export const sayAs = (text, key, params = {}) => {
  if (typeof SAYINGS[key] !== "string") throw new Error(`없는 화면 글 열쇠입니다: ${key}`);
  return said(String(text ?? ""), key, params);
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
  const out = (Array.isArray(list) ? list : []).slice(0, 8).map((one) => cleanSay(one)).filter(Boolean);
  return out.length ? out : undefined;
};

// 값이 끼지 않는 틀은 글이 늘 같다. 기억이 밀려나도(REMEMBER_LIMIT) 알아보게 따로 찾는다.
// 낱말(say.word.*)은 글이 짧아 사용자 글과 같을 수 있으므로 글로 알아보지 않는다(sayWord로 칸에 직접 싣는다).
const FIXED = new Map(Object.entries(SAYINGS).filter(([key, template]) => !template.includes("{{") && !key.startsWith("say.word.")).map(([key, template]) => [template, { key, params: {} }]));

/** say·sayJoin으로 만든 글이면 그 종류와 값, 아니면 undefined. */
export const saidOf = (text) => saidTexts.get(String(text ?? "").trim()) || FIXED.get(String(text ?? "").trim());

/**
 * 조각을 이어 한 글로 만든다(틀 문장 + 덧붙는 사실들). 글은 `pieces.join(sep)` 그대로다 — 한국어 글자가 달라지지 않는다.
 * 조각이 say·sayJoin으로 만든 글이면 그 종류를 조각 목록에 싣고, 아닌 조각(사용자 글이 섞인 사실 등)이 있으면 more로 표시한다.
 * @param {string[]} pieces 이을 글(빈 글은 건너뛴다)
 * @returns {string} 이은 글. 그 종류는 saidOf(글)로 찾는다.
 */
export const sayJoin = (pieces, sep = "") => {
  const list = (Array.isArray(pieces) ? pieces : []).map((piece) => String(piece ?? ""));
  const text = list.join(sep);
  const parts = [];
  let more = false;
  for (const piece of list.filter((one) => one.trim())) {
    const known = saidOf(piece);
    if (!known) more = true;
    else if (known.parts) parts.push(...known.parts), (more = more || known.more === true);
    else parts.push(known);
  }
  const i18n = cleanSay({ parts, more });
  if (i18n && text.trim()) remember(text.trim(), i18n);
  return text;
};

/** 이어 만든 글에서 한 종류의 조각을 뺀 나머지 조각 목록(겹침 문장을 고쳐 쓸 때). 종류를 모르는 글이면 null. */
export const saidPartsWithout = (text, key) => {
  const known = saidOf(text);
  if (!known) return null;
  return { parts: (known.parts || [known]).filter((part) => part.key !== key), more: known.more === true };
};

/** 조각 목록 둘을 이은 글의 종류를 기억한다(글은 부르는 쪽이 만든다). 모르는 쪽이 있으면 more. */
export const rememberJoined = (text, ...sides) => {
  const parts = sides.flatMap((side) => side?.parts || (side?.key ? [side] : []));
  const more = sides.some((side) => !side || side.more === true);
  const i18n = cleanSay({ parts, more });
  if (i18n && String(text || "").trim()) remember(String(text).trim(), i18n);
};

/** 바로가기 칩 이름 「○○ 열기」(kind: sayings의 say.link.*). 이름은 30자까지 — 링크 다듬기가 그 종류를 알아본다(saidOf). */
export const openTitle = (name, kind = "open") => say(`say.link.${kind}`, { name: String(name ?? "").slice(0, 30) }).text;

/**
 * 글은 도구가 만들고(조사·쉼표로 잇는 한국어 꼴 그대로), 다른 언어 화면용 조각 목록만 붙인다.
 * 조각은 [열쇠, 값] 또는 null(옮길 틀이 없는 조각 — 화면이 원문을 펼쳐 보인다). 값이 한도보다 긴 조각도 옮기지 못한 조각이다.
 * @returns {string} 받은 글 그대로
 */
export const sayParts = (text, pieces) => {
  const list = (Array.isArray(pieces) ? pieces : []).filter((piece) => piece !== undefined && piece !== false && piece !== "" && piece !== 0);
  const parts = [];
  let more = false;
  for (const piece of list) {
    const [key, params = {}] = Array.isArray(piece) ? piece : [];
    if (key && typeof SAYINGS[key] !== "string") throw new Error(`없는 화면 글 열쇠입니다: ${key}`);
    if (key && fits(params)) parts.push({ key, params });
    else more = true;
  }
  rememberJoined(text, { parts, more });
  return String(text ?? "");
};

/**
 * 저장 뒤 결과 글에 「실제로 한 일」의 종류를 붙인다(say.done.* — core/sayingDone.js). 글은 도구가 지은 한국어 그대로다.
 * more: 종류의 글에 없는 것(하지 못한 것·건너뛴 것·날짜·목록)이 글에 더 있다 — 화면이 원문을 펼쳐 볼 수 있게 둔다.
 */
export const sayDone = (text, key, params = {}, more = false) => sayParts(text, [[key, params], more ? null : undefined]);

/**
 * 계획의 요약 글(카드)에서 동사만 바꿔 지은 결과 글: 요약 조각(say.summary.X)을 한 일의 짝(say.done.X)으로 바꿔 싣는다.
 * 짝이 없는 요약 조각은 옮기지 못한 조각이다(more). 덧붙은 사실 조각(say.note.*)은 글에 그대로 있으므로 그대로 싣는다.
 */
export const sayDoneFrom = (text, planned) =>
  sayParts(text, saidPieces(planned).map((piece) => {
    if (!piece || !piece[0].startsWith("say.summary.")) return piece;
    const twin = piece[0].replace("say.summary.", "say.done.");
    return typeof SAYINGS[twin] === "string" ? [twin, piece[1]] : null;
  }));

/** 값이 빈 자리는 낱말 열쇠로 바꾼 값 묶음(「비어 있음」·「없음」처럼 빈 값을 말하는 낱말). `{ start: "" }` → `{ startSay: key }`. */
export const wordIfEmpty = (params, key) => Object.fromEntries(Object.entries(params).map(([name, value]) => (value || value === 0 ? [name, value] : [`${name}Say`, key])));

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

/**
 * 시스템이 만든 값(날짜 글·「(없음)」)이 오는 항목: 값·바꾸기 전 값이 say로 만든 글이면 그 종류를 붙인다.
 * 조각이 다 옮겨지지 않는 글(more)은 붙이지 않는다 — 값은 일부만 그리면 뜻이 달라진다. 조각을 다 옮긴 목록(일시 + 반복)은 붙인다.
 */
export const saidField = (field) => {
  const known = (text) => {
    const one = saidOf(text);
    return one && one.more !== true ? one : undefined;
  };
  const i18n = { ...(known(field?.value) ? { value: known(field.value) } : {}), ...(known(field?.before) ? { before: known(field.before) } : {}), ...(field?.i18n || {}) };
  return Object.keys(i18n).length ? { ...field, i18n } : field;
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

/** say·sayParts로 만든 글의 조각 목록([열쇠, 값] — sayParts에 다시 넘길 수 있는 꼴). 종류를 모르는 글이면 [null](옮기지 못한 조각). */
export const saidPieces = (text) => {
  const known = saidOf(text);
  if (!known) return [null];
  return [...(known.parts || [known]).map((part) => [part.key, part.params]), ...(known.more === true ? [null] : [])];
};
