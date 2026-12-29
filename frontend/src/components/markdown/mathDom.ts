/**
 * 불러온 HTML에서 달러 기호를 정리한다(불러오기 단계, ProseMirror가 읽기 전).
 *
 * 마크다운 글 자리의 수식은 markdown-it 규칙(extensions/mathMarkdownIt.ts)이 먼저 떼어 낸다.
 * 여기서는 그 규칙이 닿지 않는 두 가지를 맡는다.
 * - HTML로 쓴 블록(정렬 문단, 스타일 표) 안에 글자로 적힌 예전 수식 `$...$`, `$$...$$`를 수식으로 바꾼다.
 * - 수식이 아닌 달러 글자(`\$`, `&#36;`)에 붙여 둔 표시를 떼고 보통 글자로 돌린다.
 *
 * 예전에는 문서를 연 뒤 글자에서 수식을 찾았다(transformSpecialNodes). 그러면 글자로 쓴 달러와
 * 수식을 가릴 수 없어 `입장료 $5, 점심 $6`이 수식이 됐다. 가릴 수 있는 정보(이스케이프)가 남아 있는
 * 이 단계에서 정한다.
 */
export const LITERAL_DOLLAR_ATTR = "data-literal-dollar";

/** markdown-it이 글자 달러를 내보낼 때 쓰는 표시 */
export const LITERAL_DOLLAR_HTML = `<span ${LITERAL_DOLLAR_ATTR}="">$</span>`;

const TAG = /(<[^>]+>)/;
const OPENS_SKIP = /^<(code|pre)\b|^<(span|div)\b[^>]*\bdata-math-(inline|block)\b/i;
const CLOSES = /^<\/(code|pre|span|div)\s*>/i;

/**
 * HTML로 저장하는 자리(정렬 문단, 스타일 표)의 글자 달러에 표시를 붙인다.
 * 표시가 없으면 다시 열 때 예전 글의 수식 글자(`$...$`)와 가릴 수 없다.
 * 수식 요소와 코드 안의 달러는 그대로 둔다. 문자열만 다뤄 나머지 HTML은 한 글자도 바꾸지 않는다.
 */
export const markLiteralDollarsInHtml = (html: string): string => {
  if (!html.includes("$")) return html;
  const skipStack: string[] = [];
  return html
    .split(TAG)
    .map((part) => {
      if (!part.startsWith("<")) {
        return skipStack.length > 0 ? part : part.replace(/\$/g, LITERAL_DOLLAR_HTML);
      }
      const opens = part.match(OPENS_SKIP);
      if (opens) {
        skipStack.push((opens[1] || opens[2]).toLowerCase());
        return part;
      }
      const closes = part.match(CLOSES);
      if (closes && skipStack[skipStack.length - 1] === closes[1].toLowerCase()) {
        skipStack.pop();
      } else if (skipStack.length > 0 && /^<(span|div|code|pre)\b/i.test(part) && !part.endsWith("/>")) {
        // 건너뛰는 요소 안에 같은 이름의 요소가 또 열리면 짝을 맞춘다.
        skipStack.push(part.match(/^<(\w+)/)![1].toLowerCase());
      }
      return part;
    })
    .join("");
};

/** 이 안의 달러는 건드리지 않는다: 코드, 이미 수식인 것, 글자 달러 표시 */
const SKIP_SELECTOR = `code, pre, [data-math-inline], [data-math-block], [${LITERAL_DOLLAR_ATTR}]`;

const INLINE_MATH = /\$([^$\n]+?)\$/g;

const mathSpan = (doc: Document, latex: string): HTMLElement => {
  const span = doc.createElement("span");
  span.setAttribute("data-math-inline", "");
  span.setAttribute("data-latex", latex);
  span.textContent = `$${latex}$`;
  return span;
};

/** 글자 노드 하나에서 `$...$`를 수식 요소로 바꾼다. 바꿀 것이 없으면 그대로 둔다. */
const convertTextNode = (node: Text): void => {
  const text = node.data;
  if (!text.includes("$")) return;
  const doc = node.ownerDocument;
  const pieces: Node[] = [];
  let last = 0;
  INLINE_MATH.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = INLINE_MATH.exec(text)) !== null) {
    const start = match.index;
    const end = start + match[0].length;
    // `$$` 블록 표시와 겹치면 수식이 아니다.
    if (text[start - 1] === "$" || text[end] === "$") continue;
    const latex = match[1].trim();
    if (!latex) continue;
    if (start > last) pieces.push(doc.createTextNode(text.slice(last, start)));
    pieces.push(mathSpan(doc, latex));
    last = end;
  }
  if (pieces.length === 0) return;
  if (last < text.length) pieces.push(doc.createTextNode(text.slice(last)));
  node.replaceWith(...pieces);
};

/** 문단 전체가 `$$...$$`이면 블록 수식으로 바꾼다. 글자 달러가 섞여 있으면 글이다. */
const convertBlockParagraph = (paragraph: HTMLElement): void => {
  if (paragraph.querySelector(SKIP_SELECTOR)) return;
  const text = (paragraph.textContent || "").trim();
  if (text.length < 5 || !text.startsWith("$$") || !text.endsWith("$$")) return;
  const inner = text.slice(2, -2);
  const latex = inner.trim();
  if (!latex || inner.includes("$$")) return;
  const block = paragraph.ownerDocument.createElement("div");
  block.setAttribute("data-math-block", "");
  block.setAttribute("data-latex", latex);
  paragraph.replaceWith(block);
};

export const resolveDollarsInDom = (root: HTMLElement): void => {
  if (!(root.textContent || "").includes("$")) return;

  root.querySelectorAll<HTMLElement>("p").forEach(convertBlockParagraph);

  const walker = root.ownerDocument.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const texts: Text[] = [];
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (!(node.parentElement?.closest(SKIP_SELECTOR))) texts.push(node as Text);
  }
  texts.forEach(convertTextNode);

  root.querySelectorAll(`[${LITERAL_DOLLAR_ATTR}]`).forEach((el) => {
    el.replaceWith(root.ownerDocument.createTextNode("$"));
  });
  root.normalize();
};
