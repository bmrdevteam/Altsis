/** 글의 같고 다름 보기(services/docDesign). 표의 선·칸 나누기, 제목 기호, 빈칸처럼 적는 법만 다른 것은 같은 글로 본다. */

const FORM = /^\s*\|(?:\s*:?-{2,}:?\s*\|)+\s*$|<br\s*\/?>|\*\*|[|#>\s\u00a0\\]/gim;
export const formOf = (text) => String(text || "").replace(FORM, "");
export const sameForm = (a, b) => formOf(a) === formOf(b);

/** 앞의 글들 가운데 뒤에도 그대로 있는 것의 수 */
export const sharedForms = (before, after) => {
  const kept = new Set(after.map(formOf));
  return before.filter((text) => kept.has(formOf(text))).length;
};

const LINK = /\[([^\]\n]*)\]\([^)\s]*\)/g;
const wordsOf = (text) => String(text || "").replace(LINK, "$1").replace(/<[^<>]*>|&\w+;/g, " ").match(/\p{L}{2,}/gu) ?? [];

const ENOUGH = 0.8;
/** 쓴 글(said)의 낱말이 결과(whole)에 다 있는가. 한두 낱말은 머리 줄을 빼며 줄 수 있다 */
export const keepsWords = (said, whole) => {
  const words = wordsOf(said);
  const all = new Set(wordsOf(whole));
  return words.filter((word) => all.has(word)).length >= words.length * ENOUGH;
};
