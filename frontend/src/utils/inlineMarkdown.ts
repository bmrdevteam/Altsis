/**
 * 마크다운 한 줄을 읽는 글자로 바꾼다(제목·파일 이름·복사할 글).
 * 풀어 쓴 글자(「\[」)와 코드 안의 글자는 꾸밈이 아니므로 먼저 빼 두었다가 끝에 되돌린다.
 * 서버의 짝은 services/markdownExport/blocks.js의 parseInline이다.
 */
const CODE_OR_ESCAPED = /(`+)([\s\S]*?[^`])\1(?!`)|\\([!-/:-@[-`{-~])/g;
const HELD = /\uE000(\d+)\uE001/g;
const HTML_TAG = /<!--[\s\S]*?-->|<\/?[a-z][^>]*>/gi;
const AUTO_LINK = /<((?:https?:\/\/|mailto:)[^\s>]+)>/gi;
const LINK = /!?\[([^\]]*)\]\([^)]*\)/g;
const BLOCK_MARK = /^\s*(?:>\s*)*(?:#{1,6}(?=\s|$)|[-*+](?=\s)|\d{1,3}[.)](?=\s))?/;
/** 가로줄과 코드 울타리는 글자가 없는 줄이다 */
const NO_TEXT_LINE = /^\s*(?:([-*_])(?:\s*\1){2,}\s*|(?:`{3,}[^`]*|~{3,}.*))$/;
/** 낱말 안의 밑줄(「a_b」)과 홀로 선 별표·물결표(「2 * 3」「1~3」)는 꾸밈이 아니다. 굵게를 먼저 풀어야 겹친 기울임이 남는다. */
const EMPHASIS = [
  /()\*\*(?=\S)([\s\S]*?\S)\*\*/g,
  /()\*(?=\S)([\s\S]*?\S)\*/g,
  /(^|[^\p{L}\p{N}_])__(?=\S)([\s\S]*?\S)__(?![\p{L}\p{N}_])/gu,
  /(^|[^\p{L}\p{N}_])_(?=\S)([\s\S]*?\S)_(?![\p{L}\p{N}_])/gu,
  /()~~(?=\S)([\s\S]*?\S)~~/g,
];

const decodeEntities = (text: string): string => {
  if (!text.includes("&")) return text;
  const area = document.createElement("textarea");
  area.innerHTML = text;
  return area.value;
};

export const inlineMarkdownText = (line: string): string => {
  if (NO_TEXT_LINE.test(line)) return "";
  const held: string[] = [];
  const hold = (text: string) => `\uE000${held.push(text) - 1}\uE001`;
  const marked = line
    .replace(CODE_OR_ESCAPED, (_all, _ticks, code, escaped) => hold(escaped ?? code))
    .replace(AUTO_LINK, (_all, address) => hold(address))
    .replace(HTML_TAG, "")
    .replace(LINK, "$1")
    .replace(BLOCK_MARK, "")
    .replace(/\s#+\s*$/, "");
  const plain = EMPHASIS.reduce((text, mark) => text.replace(mark, "$1$2"), marked).replace(/\|/g, " ");
  return decodeEntities(plain)
    .replace(HELD, (_all, at) => held[Number(at)])
    .replace(/\s+/g, " ")
    .trim();
};
