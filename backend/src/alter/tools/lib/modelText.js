/**
 * 모델이 도구 인자의 긴 글에 줄바꿈을 실제 줄바꿈 대신 글자 그대로의 「\n」으로 넣는 일이 있다(#1270).
 * 그대로 저장하면 글 본문·댓글·설명이 한 줄로 「1. 명단\n2. 물」처럼 보인다.
 * 도구마다 고치지 않고, 인자를 읽는 세 곳(바로 실행·카드 만들기·카드 누른 뒤 저장)이 같은 함수로 고친다.
 *
 * 고치는 때: 문자열에 진짜 줄바꿈이 하나도 없고, 글자 「\n」이 줄을 나누는 자리에 있을 때만.
 * 「\n」 하나라도 뒤가 숫자·공백·목록 기호(- * # >)·또 다른 「\」·영문 아닌 글자이거나 문자열 끝이면 줄을 나누는 글로 보고,
 * 그 문자열의 「\n」을 모두 줄바꿈으로 바꾼다. 코드 설명처럼 뒤가 따옴표인 「print('\n')」은 그대로 둔다.
 */

const LINE_BREAK_SIGN = /(?:\\r)?\\n(?=[0-9\s\-*#>\\]|[^\x00-\x7f]|$)/;

/** @param {string} text */
export const unescapeModelText = (text) => {
  if (typeof text !== "string" || text.includes("\n") || !text.includes("\\n")) return text;
  if (!LINE_BREAK_SIGN.test(text)) return text;
  return text.replace(/(?:\\r)?\\n(?!['"`])/g, "\n");
};

/** 빈 칸을 글자 「null」로 보낸 것(2026-12-28 forms: 결재자 칸의 "null"을 사람 이름으로 읽어 되돌아왔다). */
export const isNullText = (value) => value === "null" || value === "undefined";

/**
 * 인자 객체 안의 모든 문자열에 unescapeModelText를 적용한 새 객체(배열·중첩 객체 포함).
 * 값이 null·undefined인 칸은 뺀다: 도구 스키마는 빈 칸을 optional(없음)로 받는데, 모델이 빈 칸을 null로 보내거나
 * 카드 입력이 DB에 저장되며 undefined가 null로 바뀌면 카드를 눌러도 「값의 종류가 올바르지 않습니다」로 막혔다(#1520).
 */
export const normalizeModelArgs = (value, depth = 0) => {
  if (depth > 6) return value;
  if (typeof value === "string") return unescapeModelText(value);
  if (Array.isArray(value)) return value.filter((item) => !isNullText(item)).map((item) => normalizeModelArgs(item, depth + 1));
  if (value && typeof value === "object" && Object.getPrototypeOf(value) === Object.prototype) {
    const out = {};
    for (const [key, item] of Object.entries(value)) {
      if (item !== null && item !== undefined && !(depth === 0 && isNullText(item))) out[key] = normalizeModelArgs(item, depth + 1);
    }
    return out;
  }
  return value;
};
