/**
 * 문서를 덩어리(제목·문단·표·목록·그 밖)로 나눈다(services/docDesign). 편집기가 저장한 원문과 모델이 쓴 마크다운을 같은 규칙으로 읽는다. No DB.
 */

/** 모델이 덩어리 앞에 적는 번호: 「[[3]]」 */
export const MARK = /^\s*\[\[(\d{1,4})\]\]\s*/;
export const MARKS = /\[\[\d{1,4}\]\][ \t]*\n?/g;

const FENCE = /^\s*(```+|~~~+|\$\$)/;
const LIST = /^\s*(?:[-*+]|\d+[.)])\s+\S/;
const RULE = /^\s*(?:-{3,}|\*{3,}|_{3,})\s*$/;
const HTML = /^<(table|p|h[1-6]|div|figure|iframe|details|blockquote|ul|ol)\b/i;
const IMAGE = /^\s*(?:!\[[^\]]*\]\([^)]*\)|<img\b[^>]*>)\s*$/i;

const kindOf = (line) => {
  if (RULE.test(line)) return "rule";
  if (/^\s*#{1,6}\s/.test(line)) return "heading";
  if (/^\s*\|/.test(line)) return "grid";
  if (LIST.test(line)) return "list";
  if (/^\s*>/.test(line)) return "quote";
  if (IMAGE.test(line)) return "image";
  return "text";
};
const SINGLE = new Set(["rule", "heading", "image"]);

const count = (text, re) => text.match(re)?.length ?? 0;
/** 태그 하나가 차지할 수 있는 줄 수. 편집기는 표를 한 줄로 적는다 */
const MAX_HTML_LINES = 200;
/** 여는 태그의 짝이 닫히는 줄까지. 닫히지 않으면 첫 줄만 */
const htmlEnd = (lines, from, tag) => {
  const [open, close] = [new RegExp(`<${tag}\\b`, "gi"), new RegExp(`</${tag}\\s*>`, "gi")];
  let depth = 0;
  for (let i = from; i < Math.min(lines.length, from + MAX_HTML_LINES); i += 1) {
    depth += count(lines[i], open) - count(lines[i], close);
    if (depth <= 0) return i;
  }
  return from;
};
/** 펜스를 닫는 줄. 없으면 여는 줄 */
const fenceEnd = (lines, from, line, fence) => {
  if (fence === "$$" && line.trim().length > 2 && line.trim().endsWith("$$")) return from;
  for (let i = from + 1; i < lines.length; i += 1) if (lines[i].trim().startsWith(fence)) return i;
  return from;
};
const HTML_KINDS = { table: "table", p: "aligned" };
const htmlKind = (tag) => HTML_KINDS[tag] ?? (/^h[1-6]$/.test(tag) ? "aligned" : "other");

/**
 * @typedef {{ kind: "heading"|"text"|"aligned"|"list"|"quote"|"grid"|"table"|"image"|"rule"|"other", raw: string, id?: number }} Block
 * @param {string} text
 * @returns {Block[]}
 */
export const splitBlocks = (text) => {
  const lines = String(text || "").replace(/\r\n?/g, "\n").split("\n");
  const blocks = [];
  let open = null;
  let id;
  const add = (kind, raw) => {
    open = { kind, raw, ...(id !== undefined && { id }) };
    id = undefined;
    blocks.push(open);
  };
  for (let i = 0; i < lines.length; i += 1) {
    const mark = MARK.exec(lines[i]);
    if (mark) {
      open = null;
      id = Number(mark[1]);
    }
    const line = mark ? lines[i].slice(mark[0].length) : lines[i];
    const fence = FENCE.exec(line)?.[1];
    const tag = HTML.exec(line)?.[1].toLowerCase();
    if (!line.trim()) open = null;
    else if (fence) {
      const end = fenceEnd(lines, i, line, fence);
      add("other", [line, ...lines.slice(i + 1, end + 1)].join("\n"));
      open = null;
      i = end;
    } else if (tag) {
      const end = htmlEnd(lines, i, tag);
      add(htmlKind(tag), [line, ...lines.slice(i + 1, end + 1)].join("\n"));
      open = null;
      i = end;
    } else {
      const kind = kindOf(line);
      // 목록·인용의 이어 쓴 줄은 앞 덩어리에 붙는다
      const goesOn = open && (open.kind === kind || (kind === "text" && ["list", "quote"].includes(open.kind)));
      if (goesOn && !SINGLE.has(kind)) open.raw += `\n${line}`;
      else add(kind, line);
    }
  }
  return blocks;
};
