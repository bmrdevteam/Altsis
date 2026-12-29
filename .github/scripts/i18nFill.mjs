/**
 * 영어 사전 채우기(#2687). 노드 기본 모듈만 쓴다.
 * 개발자는 문구를 한국어 사전에만 쓰고, 빠진 영어는 i18n-fill.mjs가 찾아 주고 넣어 준다.
 * 사전을 읽고 견주는 일(readLocales·dictionaryErrors)은 check-i18n.mjs도 여기 것을 부른다 — 검사가 둘로 갈리지 않게.
 */
import fs from "node:fs";
import path from "node:path";
import { compareLocales, flattenKeys } from "./i18n.mjs";
import { widerInEnglish } from "./i18nWidth.mjs";

export const BASE_LOCALE = "ko";
// frontend/src/i18n/enNoHangul.test.ts와 같은 범위(낱자 포함).
const HANGUL = /[\u3131-\u318E\uAC00-\uD7A3]/;
const placeholdersOf = (text) => [...new Set([...String(text).matchAll(/\{\{\s*([\w.]+)\s*\}\}/g)].map((m) => m[1]))].sort();

/**
 * 사전 폴더(locales/<언어>/<영역>.json)를 읽는다.
 * @returns {Record<string, Record<string, object>>} { 언어: { 영역: 사전 } } — 언어와 영역은 이름순
 */
export const readLocales = (dir) => {
  const out = {};
  const locales = fs.readdirSync(dir, { withFileTypes: true }).filter((entry) => entry.isDirectory()).map((entry) => entry.name).sort();
  for (const locale of locales) {
    out[locale] = {};
    const names = fs.readdirSync(path.join(dir, locale)).filter((name) => name.endsWith(".json")).sort();
    for (const name of names) out[locale][name.replace(/\.json$/, "")] = JSON.parse(fs.readFileSync(path.join(dir, locale, name), "utf8"));
  }
  return out;
};

/**
 * 사전 일치 검사: 한국어 사전의 키와 변수가 다른 언어 사전과 같은가. check-i18n.mjs와 i18n-fill.mjs --check가 함께 쓴다.
 * @param {ReturnType<typeof readLocales>} byLocale
 * @param {string} [dir] 문제 글에 파일 경로를 적을 때 쓰는 사전 폴더
 * @returns {string[]} 문제 목록(없으면 빈 배열)
 */
export const dictionaryErrors = (byLocale, dir = "") => {
  const errors = [];
  const base = byLocale[BASE_LOCALE] || {};
  const others = Object.keys(byLocale).filter((name) => name !== BASE_LOCALE);
  for (const namespace of Object.keys(base)) {
    for (const locale of others) {
      if (!byLocale[locale][namespace]) {
        errors.push(`${namespace}: ${locale} 사전 파일이 없습니다(${path.join(dir, locale, `${namespace}.json`)}).`);
        continue;
      }
      errors.push(...compareLocales(base[namespace], byLocale[locale][namespace], { otherName: locale, scope: namespace }));
    }
  }
  for (const locale of others) {
    for (const namespace of Object.keys(byLocale[locale])) {
      if (!base[namespace]) errors.push(`${namespace}: ${BASE_LOCALE} 사전 파일이 없습니다(${locale}에만 있음).`);
    }
  }
  return errors;
};

/**
 * 한국어 사전에만 있는 키(채울 것)와 영어 사전에만 있는 키(지우거나 한국어를 더할 것).
 * @returns {{ missing: { id: string, namespace: string, key: string, ko: string }[], extra: { id: string, namespace: string, key: string, en: string }[] }}
 */
export const missingKeys = (byLocale, locale = "en") => {
  const missing = [];
  const extra = [];
  const base = byLocale[BASE_LOCALE] || {};
  const other = byLocale[locale] || {};
  for (const namespace of Object.keys(base)) {
    const ko = flattenKeys(base[namespace]);
    const en = flattenKeys(other[namespace] || {});
    for (const key of Object.keys(ko)) if (!(key in en)) missing.push({ id: `${namespace}:${key}`, namespace, key, ko: ko[key] });
    for (const key of Object.keys(en)) if (!(key in ko)) extra.push({ id: `${namespace}:${key}`, namespace, key, en: en[key] });
  }
  for (const namespace of Object.keys(other)) {
    if (base[namespace]) continue;
    const en = flattenKeys(other[namespace]);
    for (const key of Object.keys(en)) extra.push({ id: `${namespace}:${key}`, namespace, key, en: en[key] });
  }
  return { missing, extra };
};

/**
 * 말투를 볼 이웃: 한국어 사전의 순서에서 이 키와 가장 가까운, 영어가 이미 있는 키들.
 * @param {Record<string,string>} ko flattenKeys로 편 한국어 사전
 * @param {Record<string,string>} en 같은 모양의 영어 사전
 * @returns {{ key: string, ko: string, en: string }[]} 가까운 순
 */
export const neighbours = (ko, en, key, count = 3) => {
  const keys = Object.keys(ko);
  const at = keys.indexOf(key);
  if (at < 0) return [];
  const found = [];
  for (let step = 1; found.length < count && (at - step >= 0 || at + step < keys.length); step += 1) {
    for (const index of [at - step, at + step]) {
      const near = keys[index];
      if (near !== undefined && near in en && found.length < count) found.push({ key: near, ko: ko[near], en: en[near] });
    }
  }
  return found;
};

/**
 * 용어집(TERMS.md)의 표를 읽는다. 줄 모양: `| 한국어 | 영어 | 쓰임 |`. 한국어 칸에 「·」로 여러 꼴을 적을 수 있다.
 * @returns {{ ko: string, en: string, note: string }[]}
 */
export const parseGlossary = (markdown) => {
  const terms = [];
  for (const line of String(markdown || "").split(/\r?\n/)) {
    if (!/^\s*\|/.test(line)) continue;
    const cells = line.trim().replace(/^\||\|$/g, "").split("|").map((cell) => cell.trim());
    if (cells.length < 2 || !HANGUL.test(cells[0]) || cells[0] === "한국어" || !cells[1]) continue;
    for (const ko of cells[0].split("·").map((value) => value.trim()).filter(Boolean)) terms.push({ ko, en: cells[1], note: cells[2] || "" });
  }
  return terms;
};

/**
 * 한국어 문구에 걸리는 용어. 긴 용어부터 찾고, 찾은 자리는 가려 짧은 용어가 그 안에서 다시 걸리지 않게 한다
 * (「비공개」 안의 「공개」). 한 글자 용어(글·표)는 앞 글자가 한글이 아닐 때만 건다(「댓글」의 「글」은 아니다).
 */
export const glossaryHits = (text, glossary) => {
  let rest = String(text);
  const hits = [];
  for (const term of [...glossary].sort((a, b) => b.ko.length - a.ko.length)) {
    const pattern = new RegExp((term.ko.length === 1 ? "(?<![\\uAC00-\\uD7A3])" : "") + term.ko.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "g");
    if (!pattern.test(rest)) continue;
    hits.push(term);
    rest = rest.replace(pattern, (found) => "\u0000".repeat(found.length));
  }
  return hits;
};

/** `…One`/`…Many` 키의 짝. 짝 키가 아니면 null. */
export const pluralPartner = (key) => (key.endsWith("One") ? `${key.slice(0, -3)}Many` : key.endsWith("Many") ? `${key.slice(0, -4)}One` : null);

/**
 * 넣을 영어 문구를 검사한다. 하나라도 어긋나면 아무것도 넣지 않는다.
 * @param {Record<string, unknown>} fill { "영역:키": "영어 글" }
 * @returns {{ errors: string[], entries: { id: string, namespace: string, key: string, ko: string, en: string }[] }}
 */
export const validateFill = (fill, byLocale, locale = "en") => {
  const errors = [];
  const entries = [];
  const base = byLocale[BASE_LOCALE] || {};
  const flat = (source, namespace) => (source[namespace] ? flattenKeys(source[namespace]) : null);
  if (!fill || typeof fill !== "object" || Array.isArray(fill)) return { errors: ['넣을 파일은 { "영역:키": "영어 글" } 모양이어야 합니다.'], entries };
  for (const [id, value] of Object.entries(fill)) {
    const cut = id.indexOf(":");
    const namespace = id.slice(0, cut);
    const key = id.slice(cut + 1);
    const ko = cut > 0 ? flat(base, namespace) : null;
    const en = (ko && flat(byLocale[locale] || {}, namespace)) || {};
    if (!ko) errors.push(`${id}: 한국어 사전에 없는 영역입니다(「영역:키」로 적습니다).`);
    else if (!(key in ko)) errors.push(`${id}: 한국어 사전에 없는 키입니다 — 문구는 한국어 사전에 먼저 씁니다.`);
    else if (key in en) errors.push(`${id}: 영어 사전에 이미 있습니다 — 있는 글은 이 명령으로 바꾸지 않습니다.`);
    else if (Object.keys(en).some((other) => other.startsWith(`${key}.`) || key.startsWith(`${other}.`))) errors.push(`${id}: 영어 사전의 묶음 모양이 한국어 사전과 다릅니다.`);
    else if (typeof value !== "string" || !value.trim()) errors.push(`${id}: 영어 글이 비었습니다.`);
    else if (HANGUL.test(value)) errors.push(`${id}: 영어 글에 한글이 섞였습니다 — 파일 머리글처럼 일부러 두는 값이면 사전에 손으로 넣고 i18n/enNoHangul.test.ts에 까닭을 적습니다.`);
    else if (placeholdersOf(value).join(",") !== placeholdersOf(ko[key]).join(",")) {
      errors.push(`${id}: 변수가 다릅니다(ko {{${placeholdersOf(ko[key]).join(",")}}} / ${locale} {{${placeholdersOf(value).join(",")}}}).`);
    } else if (/\w\(s\)/.test(value)) errors.push(`${id}: 「(s)」로 얼버무리지 않습니다 — …One/…Many 두 키로 가릅니다(i18n/countKey.ts).`);
    else entries.push({ id, namespace, key, ko: ko[key], en: value });
  }
  // 단수·복수 짝: 한국어 사전에 짝이 있으면 영어도 둘 다 있어야 한다(이미 있거나, 이번에 함께 넣거나).
  const filled = new Set(entries.map((entry) => entry.id));
  for (const entry of entries) {
    const partner = pluralPartner(entry.key);
    if (!partner || !(partner in flat(base, entry.namespace))) continue;
    const en = flat(byLocale[locale] || {}, entry.namespace) || {};
    if (!(partner in en) && !filled.has(`${entry.namespace}:${partner}`)) errors.push(`${entry.id}: 짝 키 ${entry.namespace}:${partner}의 영어가 없습니다 — 단수·복수를 함께 넣습니다.`);
  }
  return { errors, entries };
};

const nest = (flat) => {
  const tree = {};
  for (const [key, value] of Object.entries(flat)) {
    const parts = key.split(".");
    let node = tree;
    for (const part of parts.slice(0, -1)) node = node[part] = node[part] || {};
    node[parts[parts.length - 1]] = value;
  }
  return tree;
};

const mergeInOrder = (base, other, add) => {
  const order = Object.keys(base || {});
  const keys = Object.keys(other);
  const values = { ...other };
  for (const key of order) {
    if (!(key in add)) continue;
    const isGroup = add[key] && typeof add[key] === "object";
    if (key in values) {
      if (isGroup) values[key] = mergeInOrder(base[key], values[key], add[key]);
      continue;
    }
    values[key] = isGroup ? mergeInOrder(base[key], {}, add[key]) : add[key];
    // 한국어 사전에서 바로 앞에 있는 형제 뒤에 넣는다. 앞 형제가 영어에 하나도 없으면 뒤 형제 앞에.
    const at = order.indexOf(key);
    const before = order.slice(0, at).reverse().find((sibling) => keys.includes(sibling));
    const after = order.slice(at + 1).find((sibling) => keys.includes(sibling));
    if (before !== undefined) keys.splice(keys.indexOf(before) + 1, 0, key);
    else if (after !== undefined) keys.splice(keys.indexOf(after), 0, key);
    else keys.push(key);
  }
  return Object.fromEntries(keys.map((key) => [key, values[key]]));
};

/**
 * 영어 사전에 새 키를 한국어 사전의 키 순서와 같은 자리에 넣는다(있는 키의 순서와 글은 그대로).
 * @param {object} base 한국어 사전(한 영역)
 * @param {object} other 영어 사전(같은 영역)
 * @param {Record<string,string>} additions { "a.b": "영어 글" }
 * @returns {object} 새 영어 사전
 */
export const insertInOrder = (base, other, additions) => mergeInOrder(base, other, nest(additions));

/** 원래 파일과 같은 들여쓰기·줄 끝·마지막 줄바꿈으로 사전을 글로 적는다. */
export const formatLike = (originalText, data) => {
  const indent = (/^\{\r?\n([ \t]+)"/.exec(originalText) || [])[1] || "  ";
  const eol = originalText.includes("\r\n") ? "\r\n" : "\n";
  return JSON.stringify(data, null, indent).replace(/\n/g, eol) + (originalText === "" || /\n$/.test(originalText) ? eol : "");
};

/**
 * 검사를 통과한 문구를 영어 사전 파일에 넣는다. 어긋난 것이 있으면 아무 파일도 쓰지 않는다.
 * @returns {{ errors: string[], written: { file: string, ids: string[] }[], entries: ReturnType<typeof validateFill>["entries"] }}
 */
export const applyFill = (dir, fill, locale = "en") => {
  const byLocale = readLocales(dir);
  const { errors, entries } = validateFill(fill, byLocale, locale);
  const plans = [];
  for (const namespace of [...new Set(entries.map((entry) => entry.namespace))]) {
    const file = path.join(dir, locale, `${namespace}.json`);
    const original = fs.existsSync(file) ? fs.readFileSync(file, "utf8") : "";
    const current = original ? JSON.parse(original) : {};
    // 다시 적었을 때 글자가 달라지는 파일(손으로 맞춘 줄, 수로 된 키의 순서)은 건드리지 않는다 — 있는 글을 바꾸지 않기 위해서다.
    if (original && formatLike(original, current) !== original) {
      errors.push(`${file}: 그대로 다시 적을 수 없는 모양이라 넣지 않았습니다(들여쓰기나 키 순서를 확인하세요).`);
      continue;
    }
    const mine = entries.filter((entry) => entry.namespace === namespace);
    const next = insertInOrder(byLocale[BASE_LOCALE][namespace], current, Object.fromEntries(mine.map((entry) => [entry.key, entry.en])));
    plans.push({ file, text: formatLike(original, next), ids: mine.map((entry) => entry.id) });
  }
  if (errors.length) return { errors, written: [], entries };
  for (const plan of plans) fs.writeFileSync(plan.file, plan.text);
  return { errors, written: plans.map(({ file, ids }) => ({ file, ids })), entries };
};

// 좁은 자리에 쓰일 법한 키 이름: 단추·탭·이름표·표 머리·칩·메뉴.
const NARROW_KEY = /(^|[.:_-])(btn|button|tab|tabs|label|col|cols|column|head|header|th|chip|badge|menu|nav|action|actions)([A-Z0-9_.-]|$)|(Btn|Button|Tab|Label|Col|Column|Header|Chip|Badge|Menu)([A-Z0-9_.-]|$)/;
/** 키 이름으로 어림한 좁은 자리(단추·탭·이름표·표 머리 등). */
export const isNarrowKey = (key) => NARROW_KEY.test(key);

/**
 * 길이 경고: 한국어가 짧은(7자 너비까지) 문구 가운데 영어가 1.6배 넘게, 두 글자 너비 넘게 더 넓은 것(i18nWidth.mjs의 문턱).
 * 한글 한 자를 1, 라틴 글자를 약 0.55로 어림한다(영문 두 자쯤이 한글 한 자). 막지 않는 경고다.
 * @returns {{ id: string, ko: string, en: string, koEm: number, enEm: number, word: number, narrow: boolean }[]} 더 넓은 순
 */
export const longInEnglish = (byLocale, locale = "en") => {
  const rows = [];
  for (const [namespace, base] of Object.entries(byLocale[BASE_LOCALE] || {})) {
    if (!byLocale[locale]?.[namespace]) continue;
    for (const row of widerInEnglish(flattenKeys(base), flattenKeys(byLocale[locale][namespace]))) {
      rows.push({ ...row, id: `${namespace}:${row.key}`, narrow: isNarrowKey(row.key) });
    }
  }
  return rows.sort((a, b) => b.enEm - b.koEm - (a.enEm - a.koEm));
};

/**
 * 같은 한국어 문구가 여러 영어로 옮겨진 것(용어가 갈린 자리를 찾을 때 쓴다). 대소문자만 다른 것은 같은 것으로 본다.
 * @returns {{ ko: string, en: { text: string, ids: string[] }[] }[]} 키가 많은 순
 */
export const variedEnglish = (byLocale, locale = "en") => {
  const byKo = new Map();
  for (const [namespace, base] of Object.entries(byLocale[BASE_LOCALE] || {})) {
    const ko = flattenKeys(base);
    const en = flattenKeys(byLocale[locale]?.[namespace] || {});
    for (const key of Object.keys(ko)) {
      if (!(key in en)) continue;
      const forms = byKo.get(ko[key]) || byKo.set(ko[key], new Map()).get(ko[key]);
      const same = en[key].trim().toLowerCase();
      const form = forms.get(same) || forms.set(same, { text: en[key].trim(), ids: [] }).get(same);
      form.ids.push(`${namespace}:${key}`);
    }
  }
  const total = (row) => row.en.reduce((sum, form) => sum + form.ids.length, 0);
  return [...byKo]
    .filter(([, forms]) => forms.size > 1)
    .map(([ko, forms]) => ({ ko, en: [...forms.values()].sort((a, b) => b.ids.length - a.ids.length) }))
    .sort((a, b) => total(b) - total(a));
};
