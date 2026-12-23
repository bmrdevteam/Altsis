/**
 * 화면 문구 사전 검사. 노드 기본 모듈만 쓴다.
 * 세 가지를 본다.
 *  1) 사전 일치: 한국어·영어 사전의 키와 변수({{이름}})가 같다.
 *  2) 전환 끝난 파일: .github/i18n-converted.json에 적힌 경로에는 한글 문구를 바로 쓰지 않는다(주석은 된다).
 *  3) 한국어 그대로: 전환하며 코드에서 뺀 한글 문구는 한국어 사전에 글자 그대로 있어야 한다 —
 *     문구를 사전으로 옮기다 한국어 화면이 조용히 바뀌는 일을 막는다.
 */

const HANGUL = /[\uAC00-\uD7A3]/;

/** 중첩된 사전을 「a.b.c → 문구」로 편다. */
export const flattenKeys = (value, prefix = "", out = {}) => {
  for (const [key, child] of Object.entries(value || {})) {
    const path = prefix ? `${prefix}.${key}` : key;
    if (child && typeof child === "object") flattenKeys(child, path, out);
    else out[path] = String(child);
  }
  return out;
};

const placeholders = (text) =>
  [...String(text).matchAll(/\{\{\s*([\w.]+)\s*\}\}/g)].map((m) => m[1]).sort().join(",");

/**
 * 기준 사전(한국어)과 다른 사전을 견준다.
 * @returns {string[]} 문제 목록(없으면 빈 배열)
 */
export const compareLocales = (base, other, { baseName = "ko", otherName = "en", scope = "" } = {}) => {
  const errors = [];
  const a = flattenKeys(base);
  const b = flattenKeys(other);
  const at = (key) => (scope ? `${scope}:${key}` : key);
  for (const key of Object.keys(a)) {
    if (!(key in b)) errors.push(`${at(key)}: ${otherName} 사전에 없습니다.`);
    else if (placeholders(a[key]) !== placeholders(b[key])) {
      errors.push(`${at(key)}: 변수가 다릅니다(${baseName} {{${placeholders(a[key])}}} / ${otherName} {{${placeholders(b[key])}}}).`);
    }
  }
  for (const key of Object.keys(b)) {
    if (!(key in a)) errors.push(`${at(key)}: ${baseName} 사전에 없습니다.`);
  }
  return errors;
};

/** JS/TS 글에서 주석을 지운다. 문자열 안의 //, /* 는 건드리지 않는다. */
export const stripComments = (text) => {
  const source = String(text || "");
  let out = "";
  let quote = null;
  for (let i = 0; i < source.length; ) {
    const ch = source[i];
    if (quote) {
      if (ch === "\\") {
        out += source.slice(i, i + 2);
        i += 2;
        continue;
      }
      if (ch === quote || (ch === "\n" && quote !== "`")) quote = null;
      out += ch;
      i += 1;
      continue;
    }
    if (ch === "/" && source[i + 1] === "/" && source[i - 1] !== ":") {
      const end = source.indexOf("\n", i);
      i = end < 0 ? source.length : end;
      continue;
    }
    if (ch === "/" && source[i + 1] === "*") {
      const end = source.indexOf("*/", i + 2);
      i = end < 0 ? source.length : end + 2;
      continue;
    }
    if (ch === '"' || ch === "'" || ch === "`") quote = ch;
    out += ch;
    i += 1;
  }
  return out;
};

const STRING = /"((?:[^"\\\n]|\\.)*)"|'((?:[^'\\\n]|\\.)*)'|`((?:[^`\\]|\\.)*)`/g;
// JSX 본문. 사이에 낀 {식}은 변수 자리로 본다: 「고정 · {count}」 ↔ 사전의 「고정 · {{count}}」.
const JSX_TEXT = />((?:[^<>{}`"']|\{[^{}]*\})*)</g;
const JSX_EXPRESSION = /\{[^{}]*\}/g;

/** 코드에 바로 쓴 한글 문구(문자열과 JSX 본문). 주석은 세지 않는다. */
export const koreanStrings = (text) => {
  const source = stripComments(text);
  const found = [];
  for (const match of source.matchAll(STRING)) {
    const value = match[1] ?? match[2] ?? match[3] ?? "";
    if (HANGUL.test(value)) found.push(value);
  }
  for (const match of source.matchAll(JSX_TEXT)) {
    const value = match[1].replace(JSX_EXPRESSION, "{{}}").trim();
    if (HANGUL.test(value.replace(/\{\{\}\}/g, ""))) found.push(value);
  }
  return found;
};

/** 견줄 때 쓰는 모양: 공백을 하나로, 변수 자리(${…}, {{…}})는 이름을 지운다. */
export const normalizeText = (text) =>
  String(text)
    .replace(/\$\{[^}]*\}/g, "{{}}")
    .replace(/\{\{[^}]*\}\}/g, "{{}}")
    .replace(/\s+/g, " ")
    .trim();

/** 옛 글에는 있고 새 글에는 없는 한글 문구(개수까지 따진다). */
export const removedKoreanStrings = (before, after) => {
  const remaining = new Map();
  for (const value of koreanStrings(after).map(normalizeText)) {
    remaining.set(value, (remaining.get(value) || 0) + 1);
  }
  const removed = [];
  for (const value of koreanStrings(before).map(normalizeText)) {
    const left = remaining.get(value) || 0;
    if (left > 0) remaining.set(value, left - 1);
    else removed.push(value);
  }
  return [...new Set(removed)];
};

/** 전환 대상 코드 파일인가(시험 파일과 사전 JSON은 뺀다). */
export const isConvertedSource = (file, paths) =>
  /\.(ts|tsx)$/.test(file) &&
  !/\.d\.ts$/.test(file) &&
  !/(\.test\.|\/__tests__\/|\/testing\/)/.test(file) &&
  (paths || []).some((path) => (path.endsWith("/") ? file.startsWith(path) : file === path));

/**
 * 뺀 문구가 한국어 사전에 그대로 있는지 본다.
 * @param {string[]} removed removedKoreanStrings의 결과
 * @param {string[]} dictionaryValues 한국어 사전의 모든 문구
 * @param {string[]} [allowRemoved] 일부러 없앤 문구
 */
export const missingFromDictionary = (removed, dictionaryValues, allowRemoved = []) => {
  const known = new Set([...dictionaryValues, ...allowRemoved].map(normalizeText));
  return removed.filter((value) => !known.has(value));
};
