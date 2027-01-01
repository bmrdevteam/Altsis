/**
 * Alter가 HTML 문서 꼴로 쓴 답(가정통신문·안내문 등)을 마크다운 줄로 바꾼다. 그다음은 마크다운과 같은 길로 블록이 된다.
 * 화면(frontend draftPreview.looksLikeDocumentHtml)과 같은 기준으로 HTML 문서인지 본다.
 * 스타일·스크립트는 버리고 제목·문단·목록·표·줄바꿈만 남긴다.
 */

import { replaceTagPairs, withoutSpans } from "../../utils/htmlPairs.js";

const DOC_HTML = /<\s*(html|body|table|h[1-6]|section|article)\b/i;
const STYLED_BLOCK = /<\s*(div|p|span)\b[^<>]*\bstyle\s*=/i;

export const looksLikeHtmlDocument = (text) => {
  const t = String(text || "");
  if (!t.includes("<")) return false;
  if (DOC_HTML.test(t) || STYLED_BLOCK.test(t)) return true;
  return (t.match(/<(div|p|h[1-6]|ul|ol|li|br)\b/gi) || []).length >= 3;
};

const cellText = (html) =>
  inline(html)
    .replace(/\n+/g, " <br> ")
    .replace(/\|/g, "\\|")
    .trim();

/** 꾸밈 태그는 마크다운으로, 나머지 태그는 걷는다(글자 엔티티는 블록 읽기가 푼다). */
const inline = (html) => {
  let text = String(html || "").replace(/<br\s*\/?>/gi, "\n");
  text = replaceTagPairs(text, "strong|b", ({ inner }) => `**${inner}**`);
  text = replaceTagPairs(text, "em|i", ({ inner }) => `*${inner}*`);
  text = replaceTagPairs(text, "code", ({ inner }) => `\`${inner}\``);
  text = replaceTagPairs(text, "a", ({ attrs, inner }) => {
    const href = /\bhref\s*=\s*"([^"]+)"/i.exec(attrs)?.[1];
    return href && `[${inner}](${href})`;
  });
  return text.replace(/<\/?(?!br\b)[a-z][^<>]*>/gi, "").replace(/[ \t]+/g, " ");
};

const tableToMarkdown = (tableHtml) => {
  const rows = [];
  replaceTagPairs(tableHtml, "tr", (row) => {
    const cells = [];
    replaceTagPairs(row.inner, "td|th", ({ attrs, inner }) => {
      const span = Number((attrs.match(/colspan\s*=\s*"?(\d+)/i) || [])[1] || 1);
      cells.push(cellText(inner));
      for (let k = 1; k < Math.min(span, 20); k += 1) cells.push("");
      return "";
    });
    if (cells.length) rows.push(cells);
    return "";
  });
  if (!rows.length) return "";
  const width = Math.max(...rows.map((r) => r.length));
  const line = (cells) => `| ${Array.from({ length: width }, (_, k) => cells[k] || " ").join(" | ")} |`;
  return `\n\n${line(rows[0])}\n|${" --- |".repeat(width)}\n${rows.slice(1).map(line).join("\n")}\n\n`;
};

export const htmlToMarkdown = (html) => {
  let text = withoutSpans(String(html || ""), "<!--", "-->");
  text = replaceTagPairs(text, "script|style|head|title", () => "");
  text = replaceTagPairs(text, "table", ({ inner }) => tableToMarkdown(inner));
  text = replaceTagPairs(text, "h[1-6]", ({ name, inner }) => `\n\n${"#".repeat(Number(name[1]))} ${inline(inner).replace(/\n+/g, " ").trim()}\n\n`);
  text = replaceTagPairs(text, "li", ({ inner }) => `\n- ${inline(inner).replace(/\n+/g, " ").trim()}\n`);
  text = text
    .replace(/<\/?(ul|ol)\b[^<>]*>/gi, "\n\n")
    .replace(/<hr\b[^<>]*>/gi, "\n\n---\n\n")
    .replace(/<\/(p|div|section|article|header|footer|blockquote)>/gi, "\n\n")
    .replace(/<(p|div|section|article|header|footer|blockquote)\b[^<>]*>/gi, "\n\n");
  // 표 줄(| … |)은 그대로 두고 나머지 줄만 꾸밈을 바꾼다.
  return text
    .split("\n")
    .map((line) => (/^\s*\|/.test(line) ? line : inline(line).trim()))
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
};
