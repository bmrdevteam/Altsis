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
    if (ch === "/" && startsRegex(out)) {
      // 정규식 글자(/…/): 안의 따옴표·백틱을 문자열 시작으로 읽지 않게 통째로 넘긴다.
      const end = regexEnd(source, i);
      if (end > i) {
        out += source.slice(i, end);
        i = end;
        continue;
      }
    }
    if (ch === '"' || ch === "'" || ch === "`") quote = ch;
    out += ch;
    i += 1;
  }
  return out;
};

/** 여기서 시작하는 `/`가 나눗셈이 아니라 정규식의 시작인가: 앞이 비었거나 연산자·여는 괄호일 때. */
const startsRegex = (before) => {
  const prev = before.trimEnd().slice(-1);
  return prev === "" || "(,=:[!&|?{};+-*%<>~^".includes(prev) || /\breturn$/.test(before.trimEnd());
};

/** 정규식 글자가 끝나는 자리(닫는 `/`와 플래그 다음). 같은 줄에서 닫히지 않으면 -1. */
const regexEnd = (source, start) => {
  let inClass = false;
  for (let i = start + 1; i < source.length; i += 1) {
    const ch = source[i];
    if (ch === "\n") return -1;
    if (ch === "\\") {
      i += 1;
      continue;
    }
    if (ch === "[") inClass = true;
    else if (ch === "]") inClass = false;
    else if (ch === "/" && !inClass) {
      let end = i + 1;
      while (/[a-z]/.test(source[end] || "")) end += 1;
      return end;
    }
  }
  return -1;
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
  const known = new Set([...dictionaryValues.flatMap(dictionaryForms), ...allowRemoved.map(normalizeText)]);
  return removed.filter((value) => !known.has(value));
};

/**
 * 사전의 한 문구가 코드에서 가질 수 있던 모양들.
 * 사전은 꾸밈 태그와 변수를 한 문장에 담지만(「<b>{{title}}</b> 양식을 삭제할까요?」),
 * 코드에서는 태그 안팎이 따로 떨어진 글자였다(「양식을 삭제할까요?」). 태그를 떼고, 양 끝의 변수 자리도 뗀 모양까지 같은 문구로 본다.
 */
const dictionaryForms = (value) => {
  const whole = normalizeText(value);
  const tagless = normalizeText(String(value).replace(/<\/?[a-zA-Z][\w-]*\s*\/?>/g, " "));
  const trimmed = tagless.replace(/^(\{\{\}\}\s*)+|(\s*\{\{\}\})+$/g, "").trim();
  return [whole, tagless, trimmed];
};
