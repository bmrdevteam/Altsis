/**
 * 마크다운을 불러올 때 수식($...$, $$...$$)을 markdown-it 규칙보다 먼저 떼어 낸다.
 *
 * 예전에는 수식을 평범한 글자로 읽은 뒤 transformSpecialNodes가 수식 노드로 바꿨다.
 * 그 사이 markdown-it이 `\,` `\\` `\{` 같은 역슬래시 표기를 이스케이프로 처리해
 * 다시 저장하면 LaTeX가 깨졌다. 여기서는 수식 안을 손대지 않고 그대로
 * data-math-inline / data-math-block 요소로 넘긴다(MathInline·MathBlock parseHTML).
 *
 * 판단 기준은 transformSpecialNodes와 같게 둔다.
 * - 블록: 줄이 `$$`로 시작해 어떤 줄이 `$$`로 끝날 때까지(빈 줄을 만나면 수식 아님)
 * - 인라인: 한 줄 안의 `$...$`, 앞뒤가 `$`이면 건너뜀
 */

import { LITERAL_DOLLAR_HTML } from "../mathDom";

type MarkdownIt = any;

const MARK = "__altsisMathRules";

export const escapeMathAttr = (value: string): string =>
  value
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");

const DOLLAR = 0x24;

const mathBlockRule = (
  state: any,
  startLine: number,
  endLine: number,
  silent: boolean
): boolean => {
  if (state.sCount[startLine] - state.blkIndent >= 4) return false;
  const start = state.bMarks[startLine] + state.tShift[startLine];
  const max = state.eMarks[startLine];
  if (start + 2 > max) return false;
  if (
    state.src.charCodeAt(start) !== DOLLAR ||
    state.src.charCodeAt(start + 1) !== DOLLAR
  ) {
    return false;
  }

  const firstRest = state.src.slice(start + 2, max).trim();
  let lastLine = startLine;
  if (!(firstRest.length >= 2 && firstRest.endsWith("$$"))) {
    let found = false;
    for (let line = startLine + 1; line < endLine; line += 1) {
      const s = state.bMarks[line] + state.tShift[line];
      const e = state.eMarks[line];
      if (s < e && state.sCount[line] < state.blkIndent) break;
      const text = state.src.slice(s, e).trim();
      if (!text) break;
      if (text.endsWith("$$")) {
        lastLine = line;
        found = true;
        break;
      }
    }
    if (!found) return false;
  }

  const raw = state
    .getLines(startLine, lastLine + 1, state.sCount[startLine], false)
    .trim();
  const inner = raw.slice(2, -2);
  if (inner.includes("$$")) return false;
  const latex = inner.trim();
  if (!latex) return false;
  if (silent) return true;

  const token = state.push("math_block", "div", 0);
  token.block = true;
  token.content = latex;
  token.map = [startLine, lastLine + 1];
  state.line = lastLine + 1;
  return true;
};

const mathInlineRule = (state: any, silent: boolean): boolean => {
  const { src, pos, posMax } = state;
  if (src.charCodeAt(pos) !== DOLLAR) return false;
  if (src.charCodeAt(pos + 1) === DOLLAR) return false;
  if (pos > 0 && src.charCodeAt(pos - 1) === DOLLAR) return false;

  let end = pos + 1;
  while (end < posMax) {
    const ch = src.charCodeAt(end);
    if (ch === 0x0a) return false;
    if (ch === DOLLAR) break;
    end += 1;
  }
  if (end >= posMax) return false;
  if (src.charCodeAt(end + 1) === DOLLAR) return false;

  const latex = src.slice(pos + 1, end).trim();
  if (!latex) return false;

  if (!silent) {
    const token = state.push("math_inline", "span", 0);
    token.content = latex;
  }
  state.pos = end + 1;
  return true;
};

/**
 * 이스케이프(`\$`)나 엔티티(`&#36;`)로 적은 달러는 글자다. markdown-it은 이것을 주변 글자와 합쳐
 * 버리므로, 합치기 전에 표시를 붙여 둔다. 불러오기 뒤 단계(mathDom.ts)가 예전 글의 `$...$`를
 * 수식으로 바꿀 때 이 표시가 붙은 달러는 건드리지 않고, 끝나면 표시를 뗀다.
 */
const markLiteralDollars = (state: any): void => {
  for (const block of state.tokens) {
    if (block.type !== "inline" || !block.children) continue;
    for (const token of block.children) {
      if (token.type === "text_special" && token.content === "$") {
        token.type = "html_inline";
        token.content = LITERAL_DOLLAR_HTML;
      }
    }
  }
};

/** tiptap-markdown은 parse마다 setup을 부르므로 한 번만 붙인다. */
export const setupMathMarkdownIt = (md: MarkdownIt): void => {
  if (!md || md[MARK]) return;
  md[MARK] = true;

  md.block.ruler.before("fence", "math_block", mathBlockRule, {
    alt: ["blockquote", "list"],
  });
  md.inline.ruler.after("escape", "math_inline", mathInlineRule);
  md.core.ruler.before("text_join", "literal_dollar", markLiteralDollars);

  md.renderer.rules.math_block = (tokens: any[], idx: number) =>
    `<div data-math-block="" data-latex="${escapeMathAttr(
      tokens[idx].content
    )}"></div>\n`;
  md.renderer.rules.math_inline = (tokens: any[], idx: number) =>
    `<span data-math-inline="" data-latex="${escapeMathAttr(
      tokens[idx].content
    )}"></span>`;
};
