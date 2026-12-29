/**
 * 화면 문구 사전 검사. 노드 기본 모듈만 쓴다.
 * 세 가지를 본다.
 *  1) 사전 일치: 한국어·영어 사전의 키와 변수({{이름}})가 같다.
 *  2) 전환 끝난 파일: .github/i18n-converted.json에 적힌 경로에는 한글 문구를 바로 쓰지 않는다(주석은 된다).
 *  3) 한국어 그대로: 전환하며 코드에서 뺀 한글 문구는 한국어 사전에 글자 그대로 있어야 한다 —
 *     문구를 사전으로 옮기다 한국어 화면이 조용히 바뀌는 일을 막는다.
 *  4) 전환 끝난 파일: 날짜·수를 적을 때 로캘을 "ko-KR"·"ko"로 바로 쓰지 않는다(i18n/format.ts를 거친다).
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

/**
 * JS/TS 글을 조각으로 나눈다: 코드, 주석, 정규식 글자, 문자열.
 * 문자열과 주석을 같은 걸음에서 읽어야 짝이 어긋나지 않는다 — 정규식 안의 백틱(/`/g)이나
 * 템플릿 안의 템플릿을 따로 읽으면 그 뒤의 코드 덩어리가 통째로 「문자열」이 된다.
 * @returns {{ type: "code"|"comment"|"regex"|"string", text: string, value?: string }[]}
 */
const lex = (text) => {
  const source = String(text || "");
  const tokens = [];
  let code = "";
  let seen = ""; // 주석을 뺀 지금까지의 글(정규식 시작인지 볼 때 쓴다)
  const flush = () => {
    if (code) tokens.push({ type: "code", text: code });
    code = "";
  };
  const push = (type, end, at, value) => {
    flush();
    const piece = source.slice(at, end);
    tokens.push(value === undefined ? { type, text: piece } : { type, text: piece, value });
    if (type !== "comment") seen += piece;
    return end;
  };
  for (let i = 0; i < source.length; ) {
    const ch = source[i];
    if (ch === "/" && source[i + 1] === "/" && source[i - 1] !== ":") {
      const end = source.indexOf("\n", i);
      i = push("comment", end < 0 ? source.length : end, i);
      continue;
    }
    if (ch === "/" && source[i + 1] === "*") {
      const end = source.indexOf("*/", i + 2);
      i = push("comment", end < 0 ? source.length : end + 2, i);
      continue;
    }
    if (ch === "/" && startsRegex(seen)) {
      const end = regexEnd(source, i);
      if (end > i) {
        i = push("regex", end, i);
        continue;
      }
    }
    if (ch === '"' || ch === "'" || ch === "`") {
      // 닫히지 않은 따옴표(JSX 본문의 Don't 등)는 문자열이 아니라 그냥 글자다.
      const end = ch === "`" ? templateEnd(source, i) : quoteEnd(source, i);
      if (end > i) {
        i = push("string", end, i, source.slice(i + 1, end - 1));
        continue;
      }
    }
    code += ch;
    seen += ch;
    i += 1;
  }
  flush();
  return tokens;
};

/** JS/TS 글에서 주석을 지운다. 문자열 안의 //, /* 는 건드리지 않는다. */
export const stripComments = (text) =>
  lex(text)
    .filter((token) => token.type !== "comment")
    .map((token) => token.text)
    .join("");

/** 따옴표 문자열이 끝나는 자리(닫는 따옴표 다음). 같은 줄에서 닫히지 않으면 -1. */
const quoteEnd = (source, start) => {
  const quote = source[start];
  for (let i = start + 1; i < source.length; i += 1) {
    const ch = source[i];
    if (ch === "\n") return -1;
    if (ch === "\\") i += 1;
    else if (ch === quote) return i + 1;
  }
  return -1;
};

/** 템플릿 글자가 끝나는 자리(닫는 백틱 다음). ${…} 안의 문자열·템플릿은 건너뛴다. 닫히지 않으면 -1. */
const templateEnd = (source, start) => {
  for (let i = start + 1; i < source.length; i += 1) {
    const ch = source[i];
    if (ch === "\\") i += 1;
    else if (ch === "`") return i + 1;
    else if (ch === "$" && source[i + 1] === "{") {
      const end = expressionEnd(source, i + 1);
      if (end < 0) return -1;
      i = end - 1;
    }
  }
  return -1;
};

/** 템플릿의 ${ … } 가 끝나는 자리(닫는 중괄호 다음). start는 여는 중괄호. */
const expressionEnd = (source, start) => {
  let depth = 0;
  for (let i = start; i < source.length; i += 1) {
    const ch = source[i];
    if (ch === "{") depth += 1;
    else if (ch === "}") {
      depth -= 1;
      if (depth === 0) return i + 1;
    } else if (ch === '"' || ch === "'" || ch === "`") {
      const end = ch === "`" ? templateEnd(source, i) : quoteEnd(source, i);
      if (end > i) i = end - 1;
    } else if (ch === "/" && startsRegex(source.slice(start + 1, i))) {
      const end = regexEnd(source, i);
      if (end > i) i = end - 1;
    }
  }
  return -1;
};

/**
 * 여기서 시작하는 `/`가 나눗셈이 아니라 정규식의 시작인가: 앞이 비었거나 연산자·여는 괄호일 때.
 * `<` 뒤는 JSX의 닫는 태그(</b>)이고, `>` 뒤는 화살표(=>)일 때만 정규식이다(<p>/ 는 본문 글자).
 */
const startsRegex = (before) => {
  const head = before.trimEnd();
  const prev = head.slice(-1);
  if (prev === ">") return head.endsWith("=>");
  return prev === "" || "(,=:[!&|?{};+-*%~^".includes(prev) || /\breturn$/.test(head);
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

// JSX 본문. 사이에 낀 {식}은 변수 자리로 본다: 「고정 · {count}」 ↔ 사전의 「고정 · {{count}}」.
const JSX_TEXT = />((?:[^<>{}`"']|\{[^{}]*\})*)</g;
const JSX_EXPRESSION = /\{[^{}]*\}/g;

/** 코드에 바로 쓴 한글 문구(문자열과 JSX 본문). 주석은 세지 않는다. */
export const koreanStrings = (text) => {
  const tokens = lex(text).filter((token) => token.type !== "comment");
  const found = [];
  for (const token of tokens) {
    if (token.type === "string" && HANGUL.test(token.value)) found.push(token.value);
  }
  const source = tokens.map((token) => token.text).join("");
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

/**
 * 전환 목록(paths)에 없는 파일에 남겨도 되는 한글 문자열 표를 읽는다.
 * @param {Record<string, Record<string, string[] | "*">>} groups { 까닭: { 경로: [문구…] | "*" } }.
 *   "*"는 파일째(경로가 /로 끝나면 폴더째) 봐준다 — 화면 문구가 없는 파일(Alter 문맥·파일 형식·개발 화면)에만 쓴다.
 * @returns {{ files: Map<string, Set<string> | "*">, folders: string[] }}
 */
export const leftKoreanRules = (groups) => {
  const files = new Map();
  const folders = [];
  for (const group of Object.values(groups || {})) {
    for (const [target, strings] of Object.entries(group)) {
      if (target.endsWith("/")) folders.push(target);
      else files.set(target, strings === "*" ? "*" : new Set(strings.map(normalizeText)));
    }
  }
  return { files, folders };
};

/**
 * 전환 목록에 없는 파일의 한글 문자열 가운데 까닭이 적히지 않은 것.
 * 화면 문구를 사전으로 옮긴 파일에 값(저장 값·판별 낱말)이 남아 목록에 못 들어가면, 그 틈으로 새 한글 문구가 검사 없이 들어온다
 * (pages/docs/Index.tsx의 「${student.grade}학년」). 그래서 남은 문자열을 하나하나 적어 두고, 적히지 않은 것은 막는다.
 * @param {string} file
 * @param {string[]} strings koreanStrings의 결과
 * @param {ReturnType<typeof leftKoreanRules>} rules
 * @returns {{ listed: boolean, extra: string[] }} listed: 표에 있는 파일인가, extra: 적히지 않은 문구
 */
export const unexplainedKorean = (file, strings, rules) => {
  const own = rules.files.get(file);
  if (own === "*" || (!own && rules.folders.some((folder) => file.startsWith(folder)))) return { listed: true, extra: [] };
  if (!own) return { listed: false, extra: [...new Set(strings.map(normalizeText))] };
  return { listed: true, extra: [...new Set(strings.map(normalizeText).filter((value) => !own.has(value)))] };
};

// 날짜·수 표기에 한국어 로캘을 바로 쓴 호출. 정렬(Intl.Collator, localeCompare)은 표기가 아니라 보지 않는다.
const KO_LOCALE_CALL = /(?:\.toLocale(?:Date|Time)?String|\bIntl\.(?!Collator\b)[A-Za-z]+)\(\s*(["'`])ko(?:-KR)?\1/g;
/** 그 줄(호출이 시작하는 줄이나 로캘을 적은 줄)의 주석에 이 표시와 까닭이 있으면 허용한다: `// i18n-allow: ko-KR — 까닭` */
const KO_LOCALE_ALLOW = /i18n-allow:\s*ko-KR\s*\S/;

/**
 * 날짜·수 표기 로캘을 "ko-KR"·"ko"로 고정한 자리. 화면 언어를 따르지 않아 영어 화면에 한국어 날짜가 섞인다(#2701).
 * 저장 값·파일 내용·Alter에 가는 글처럼 일부러 한국어로 두는 자리는 그 줄 주석에 허용 표시와 까닭을 적는다.
 * @returns {{ line: number, code: string }[]} 줄 번호(1부터)와 그 줄의 코드
 */
export const koLocaleUses = (text) => {
  let code = "";
  let line = 1;
  const lineAt = []; // code의 글자 자리 → 원래 줄 번호
  const allowed = new Set();
  for (const token of lex(text)) {
    const lines = token.text.split("\n");
    if (token.type === "comment") {
      if (KO_LOCALE_ALLOW.test(token.text)) allowed.add(line);
    } else {
      let at = line;
      for (const ch of token.text) {
        lineAt.push(at);
        if (ch === "\n") at += 1;
      }
      code += token.text;
    }
    line += lines.length - 1;
  }
  const sourceLines = text.split("\n");
  const found = [];
  for (const match of code.matchAll(KO_LOCALE_CALL)) {
    const start = lineAt[match.index];
    const end = lineAt[match.index + match[0].length - 1];
    if (allowed.has(start) || allowed.has(end)) continue;
    found.push({ line: end, code: stripComments(sourceLines[end - 1] || "").trim() });
  }
  return found;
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
