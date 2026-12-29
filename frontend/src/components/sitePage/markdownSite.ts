import { withoutDocumentParts } from "utils/documentParts";
import { newSite, sitePage, TSiteWords } from "./sitePage";

/**
 * 문서의 글(마크다운)로 홈페이지를 만든다. 첫 큰 제목은 첫머리가 되고, 큰 제목·중간 제목마다 칸을 나눈다.
 * 글 안의 HTML(에디터가 만든 표·색)은 그대로 두고, 그릴 때와 저장할 때 cleanSite가 거른다.
 */
const linkOf = (url: string) => url.trim().replace(/"/g, "%22");

/** 글 한 줄의 꾸밈(굵게·링크·코드)을 HTML로 */
export const inlineHtml = (text: string): string =>
  text
    .replace(/\\([\\*_`~[\]|#<>])/g, (_all, char: string) => `&#${char.charCodeAt(0)};`)
    .replace(
      /!\[([^\]]*)\]\(([^)\s]+)[^)]*\)/g,
      (_all, alt: string, url: string) => `<img src="${linkOf(url)}" alt="${alt.replace(/"/g, "&quot;")}">`,
    )
    .replace(/\[([^\]]+)\]\(([^)\s]+)[^)]*\)/g, (_all, label: string, url: string) => `<a href="${linkOf(url)}">${label}</a>`)
    .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
    .replace(/~~(.+?)~~/g, "<s>$1</s>")
    .replace(/`([^`]+)`/g, "<code>$1</code>")
    .replace(/\*([^*\s][^*]*)\*/g, "<em>$1</em>");

const cellsOf = (line: string) =>
  line
    .trim()
    .replace(/\\\|/g, "&#124;")
    .replace(/^\||\|$/g, "")
    .split("|")
    .map((cell) => inlineHtml(cell.trim()));

const table = (lines: string[]): string => {
  const rows = lines.filter((line, i) => i !== 1 || !/^\s*\|(\s*:?-+:?\s*\|)+\s*$/.test(line)).map(cellsOf);
  const row = (cells: string[], tag: string) => `<tr>${cells.map((cell) => `<${tag}>${cell}</${tag}>`).join("")}</tr>`;
  return `<table><tbody>${rows.map((cells, i) => row(cells, i ? "td" : "th")).join("")}</tbody></table>`;
};

export const LIST_MARK = /^\s*(?:[-*+]|(\d+)\.)\s+(?:\[[ x]\]\s*)?/i;

const block = (text: string): string => {
  const lines = text.split("\n");
  if (/^\s*</.test(text)) return text;
  if (lines.every((line) => /^\s*\|.*\|\s*$/.test(line))) return table(lines);
  if (lines.every((line) => LIST_MARK.test(line))) {
    const tag = LIST_MARK.exec(lines[0])?.[1] ? "ol" : "ul";
    return `<${tag}>${lines.map((line) => `<li>${inlineHtml(line.replace(LIST_MARK, ""))}</li>`).join("")}</${tag}>`;
  }
  return `<p>${lines.map((line) => inlineHtml(line.replace(/^>\s?/, "").trim())).join("<br>")}</p>`;
};

/** 제목·표·목록이 앞뒤 글과 붙어 있어도 덩이로 나눈다 */
const kindOf = (line: string) => (/^\s*\|.*\|\s*$/.test(line) ? "table" : LIST_MARK.test(line) ? "list" : "text");
export const markdownBlocks = (markdown: string): string[] => {
  const out: string[] = [];
  let open: string[] = [];
  const flush = () => {
    if (open.length) out.push(open.join("\n"));
    open = [];
  };
  const source = withoutDocumentParts(markdown)
    .replace(/```[^\n]*\n[\s\S]*?```/g, "") // 코드·캔버스는 옮기지 않는다
    .replace(/<table[\s\S]*?<\/table>/gi, (html) => `\n\n${html.replace(/\s*\n\s*/g, " ")}\n\n`);
  for (const line of source.split("\n")) {
    if (!line.trim() || /^\s{0,3}(?:#{1,6}\s|(?:-{3,}|\*{3,})\s*$)/.test(line)) {
      flush();
      if (/^\s{0,3}#/.test(line)) out.push(line.trim());
      continue;
    }
    if (open.length && kindOf(open[0]) !== kindOf(line)) flush();
    open.push(line);
  }
  flush();
  return out;
};

/** 칸을 나누지 않고 위에서부터 이어 적은 HTML */
export const flatHtml = (markdown: string): string =>
  markdownBlocks(markdown)
    .map((text) => {
      const heading = /^(#{1,6})\s+(.*)$/.exec(text);
      return heading ? `<h${heading[1].length}>${inlineHtml(heading[2])}</h${heading[1].length}>` : block(text);
    })
    .join("\n");

export const siteOfMarkdown = (markdown: string, words: TSiteWords): string => {
  if (!markdown.trim()) return newSite(words);
  const sections: { cover: boolean; parts: string[] }[] = [];
  const last = () => sections[sections.length - 1];
  for (const text of markdownBlocks(markdown)) {
    const heading = /^(#{1,6})\s+(.*)$/.exec(text);
    if (!heading) {
      if (!last()) sections.push({ cover: false, parts: [] });
      last().parts.push(block(text));
      // 첫머리에는 제목과 바로 아래 한 덩이만 둔다
      if (last().cover) sections.push({ cover: false, parts: [] });
      continue;
    }
    const cover = heading[1].length === 1 && !sections.length;
    if (heading[1].length <= 2 || !last()) sections.push({ cover, parts: [] });
    const tag = cover ? "h1" : heading[1].length <= 2 ? "h2" : "h3";
    last().parts.push(`<${tag}>${inlineHtml(heading[2])}</${tag}>`);
  }
  const body = sections
    .filter(({ parts }) => parts.length)
    .map(({ cover, parts }) => `<section${cover ? ' class="cover"' : ""}>${parts.join("")}</section>`)
    .join("\n");
  return sitePage(body);
};
