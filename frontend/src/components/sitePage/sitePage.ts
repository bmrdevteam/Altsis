import DOMPurify from "dompurify";
import i18n from "i18n";
import { applyCanvasTitle } from "components/markdown/canvas/canvasModel";
import { siteDocCsp, withCsp } from "components/markdown/canvas/sandboxCsp";
import { SITE_CSS } from "./siteStyle";

/**
 * 홈페이지 문서 한 장(HTML 문서 전체를 담은 글).
 * 스크립트는 담지 않는다: 올린 그림이 보이려면 앱과 같은 출처에서 그려야 하고(세션 쿠키), 그 자리에서 남이 쓴 스크립트가
 * 돌면 읽는 사람의 권한으로 움직인다. 그래서 그릴 때(frameSite)와 파일로 만들 때(siteFile) 모두 cleanSite를 거치고,
 * 그릴 때는 규칙(CSP)으로 한 번 더 막는다. 그 사이에 들고 있는 글은 거르지 않은 것일 수 있다.
 * 움직이는 것이 필요하면 문서에 캔버스를 넣는다.
 */
const PURIFY = {
  WHOLE_DOCUMENT: true,
  USE_PROFILES: { html: true, svg: true },
  ADD_TAGS: ["title", "meta", "link"],
  ADD_ATTR: ["charset", "content", "target"],
  FORBID_TAGS: ["form", "base"],
};

export const isSiteName = (name: string): boolean => /\.html?$/i.test(name);

/** 그리거나 저장해도 되는 문서로. 뼈대가 없는 조각이면 우리 스타일을 입힌다. */
export const cleanSite = (html: string): string => {
  const source = /<(?:html|head|body|style|link)[\s>]/i.test(html) ? html : sitePage(html);
  return `<!DOCTYPE html>\n${DOMPurify.sanitize(source, PURIFY)}`;
};

/** 밖에서 붙여 넣은 조각에서 넣어도 되는 것만. 문서 전체의 모양을 바꾸는 태그는 뺀다. */
export const cleanPart = (html: string): string =>
  DOMPurify.sanitize(html, {
    USE_PROFILES: PURIFY.USE_PROFILES,
    ADD_ATTR: PURIFY.ADD_ATTR,
    FORBID_TAGS: [...PURIFY.FORBID_TAGS, "style", "link", "meta", "title"],
  });

/** iframe에 그릴 문서 */
export const frameSite = (html: string): string => withCsp(cleanSite(html), siteDocCsp());

/** 우리 스타일을 입힌 문서 */
export const sitePage = (body: string): string =>
  `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title></title>
<style>${SITE_CSS}</style>
</head>
<body>
${body}
</body>
</html>`;

const escapeHtml = (text: string) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** 칸(section) 하나를 만드는 데 쓰는 글자 */
const SITE_WORDS = ["title", "intro", "heading", "text", "item", "photo", "button"] as const;
export type TSiteWords = Record<(typeof SITE_WORDS)[number], string>;
export const siteWords = (): TSiteWords =>
  Object.fromEntries(SITE_WORDS.map((key) => [key, i18n.t(`editor:site.words.${key}`)])) as TSiteWords;

export const SITE_BLOCKS = ["cover", "text", "cards", "photo", "table", "button"] as const;
export type TSiteBlock = (typeof SITE_BLOCKS)[number];

const card = (words: TSiteWords) => `<div><h3>${escapeHtml(words.item)}</h3><p>${escapeHtml(words.text)}</p></div>`;

export const siteBlock = (kind: TSiteBlock, raw: TSiteWords): string => {
  const words = Object.fromEntries(Object.entries(raw).map(([key, value]) => [key, escapeHtml(value)])) as TSiteWords;
  const heading = `<h2>${words.heading}</h2>`;
  switch (kind) {
    case "cover":
      return `<section class="cover"><h1>${words.title}</h1><p>${words.intro}</p></section>`;
    case "cards":
      return `<section>${heading}<div class="cards">${card(raw).repeat(3)}</div></section>`;
    case "photo":
      return `<section><div class="photo">${words.photo}</div></section>`;
    case "table":
      return `<section>${heading}<table><tbody><tr><th>${words.item}</th><th>${words.text}</th></tr>${`<tr><td>${words.item}</td><td>${words.text}</td></tr>`.repeat(2)}</tbody></table></section>`;
    case "button":
      return `<section><p><a class="go" href="#">${words.button}</a></p></section>`;
    default:
      return `<section>${heading}<p>${words.text}</p></section>`;
  }
};

/** 칸 안에 넣는 요소 */
export const SITE_ELEMENTS = ["heading", "paragraph", "list", "line"] as const;
export type TSiteElement = (typeof SITE_ELEMENTS)[number];

export const siteElement = (kind: TSiteElement, words: TSiteWords): string => {
  switch (kind) {
    case "heading":
      return `<h2>${escapeHtml(words.heading)}</h2>`;
    case "list":
      return `<ul>${`<li>${escapeHtml(words.item)}</li>`.repeat(3)}</ul>`;
    case "line":
      return "<hr>";
    default:
      return `<p>${escapeHtml(words.text)}</p>`;
  }
};

/** 새 홈페이지: 첫머리와 글 한 칸 */
export const newSite = (words: TSiteWords): string => sitePage([siteBlock("cover", words), siteBlock("text", words)].join("\n"));

const parse = (html: string) => new DOMParser().parseFromString(html, "text/html");

/** 손대지 않은 새 홈페이지이거나 글도 그림도 없는가 */
export const isBlankSite = (html: string, words: TSiteWords): boolean => {
  if (parse(html).querySelector("img, video, svg")) return false;
  const text = siteText(html);
  return !text || text === siteText(newSite(words));
};

export const siteFile = (html: string, title: string, name: string): File =>
  // 글 첨부는 HTML 형식을 받지 않는다(올린 주소로 바로 열리지 않게). 내용은 서버를 거쳐 글로 읽는다.
  new File([applyCanvasTitle(cleanSite(html), title)], name, { type: "application/octet-stream" });

/* ── 글로 ── */

/** 본문 칸에 둘 글의 상한. 검색과 Alter가 읽는 사본이라 원본보다 짧아도 된다. */
const MAX_TEXT = 200000;
const BLOCKS =
  /^(?:ADDRESS|ARTICLE|ASIDE|BLOCKQUOTE|DD|DIV|DL|DT|FIGCAPTION|FIGURE|FOOTER|H[1-6]|HEADER|HR|LI|MAIN|NAV|OL|P|PRE|SECTION|TABLE|UL)$/;

/** 글 화면이 태그·활동 토큰·서식으로 읽는 글자를 풀어 둔다 */
const plain = (text: string) =>
  text
    .replace(/\s+/g, " ")
    .replace(/([\\*_`~[\]|])/g, "\\$1")
    .replace(/</g, "&lt;")
    .replace(/\{\{/g, "{ {");

const inline = (node: Node, pictures: boolean): string => {
  if (node.nodeType === Node.TEXT_NODE) return plain(node.textContent || "");
  if (node.nodeType !== Node.ELEMENT_NODE) return "";
  const element = node as Element;
  if (/^(?:STYLE|SCRIPT|TITLE|SVG)$/i.test(element.tagName)) return "";
  if (element.tagName === "BR") return " ";
  if (element.tagName === "IMG") {
    const src = element.getAttribute("src") || "";
    return (pictures ? /^(?:https?:|data:image\/)/i : /^https?:/i).test(src)
      ? `![${plain(element.getAttribute("alt") || "")}](${linkUrl(src)})`
      : "";
  }
  const text = Array.from(element.childNodes, (child) => inline(child, pictures)).join("");
  if (/^(?:B|STRONG)$/.test(element.tagName) && text.trim()) return `**${text.trim()}**`;
  const href = element.tagName === "A" ? element.getAttribute("href") || "" : "";
  return /^https?:/i.test(href) && text.trim() ? `[${text.trim()}](${linkUrl(href)})` : text;
};

/** 마크다운 주소 칸에 넣을 수 있게 */
const linkUrl = (url: string) => url.replace(/\s/g, "%20").replace(/\(/g, "%28").replace(/\)/g, "%29");

const tableLines = (table: Element, pictures: boolean): string => {
  const rows = Array.from(table.querySelectorAll("tr")).map((row) =>
    Array.from(row.querySelectorAll("th,td")).map((cell) => inline(cell, pictures).replace(/\s+/g, " ").trim()),
  );
  const width = Math.max(0, ...rows.map((row) => row.length));
  if (!width) return "";
  const line = (row: string[]) => `| ${Array.from({ length: width }, (_, i) => row[i] ?? "").join(" | ")} |`;
  return [line(rows[0]), `|${" --- |".repeat(width)}`, ...rows.slice(1).map(line)].join("\n");
};

const blocksOf = (parent: Element, pictures = false): string[] => {
  const out: string[] = [];
  let loose = "";
  const flush = () => {
    if (loose.trim()) out.push(loose.trim());
    loose = "";
  };
  for (const node of Array.from(parent.childNodes)) {
    const tag = node.nodeType === Node.ELEMENT_NODE ? (node as Element).tagName : "";
    if (!BLOCKS.test(tag)) {
      loose += inline(node, pictures);
      continue;
    }
    flush();
    const element = node as Element;
    const heading = /^H([1-6])$/.exec(tag);
    if (heading) out.push(`${"#".repeat(Number(heading[1]))} ${inline(element, pictures).trim()}`);
    else if (tag === "TABLE") out.push(tableLines(element, pictures));
    else if (tag === "UL" || tag === "OL") {
      const items = Array.from(element.children).filter((item) => item.tagName === "LI");
      out.push(items.map((item, i) => `${tag === "OL" ? `${i + 1}.` : "-"} ${blocksOf(item, pictures).join(" ")}`).join("\n"));
    } else out.push(...blocksOf(element, pictures));
  }
  flush();
  return out.filter((block) => block.replace(/^#+\s*$/, "").trim());
};

/** 홈페이지를 글(마크다운)로. 예전 화면·검색·Alter가 이 글을 읽는다. */
export const siteText = (html: string): string => blocksOf(parse(html).body).join("\n\n").slice(0, MAX_TEXT);
/** 다른 모드로 옮길 글. 문서에 담긴 그림도 함께 간다. */
export const siteDraft = (html: string): string => blocksOf(parse(html).body, true).join("\n\n");
