/**
 * 열린 홈페이지를 Alter가 읽을 차례와 글로. 구역은 1부터 센 번호로 가리킨다(서버 aiDrafts/skills/site/view.js).
 * 초안을 넣는 쪽(components/samples/siteDraft.ts)도 같은 구역·같은 줄을 쓴다.
 */
import { isBlankSite, TSiteWords } from "./sitePage";
import { wornLook } from "./siteLook";

export type TSiteView = {
  look: string | null;
  name: string;
  menu: string[];
  foot: string;
  sections: { kind: string; lines: string[] }[];
};
/** foreign: 우리 스타일의 홈페이지가 아니어서(붙여 넣은 HTML, 웹앱) 구역을 고칠 수 없다 */
export type TSiteScreen = { view: TSiteView | null; foreign: boolean };

const KIND_OF: Record<string, string> = {
  cover: "hero", numbers: "figures", group: "cards", story: "story", course: "steps",
  photos: "gallery", ask: "faq", info: "facts", quote: "quote", call: "call",
};
const INLINE = /^(?:A|B|STRONG|I|EM|U|S|SPAN|SMALL|MARK|CODE|SUB|SUP)$/;
const SKIPPED = /^(?:STYLE|SCRIPT|SVG)$/i;

/** 한 줄로 읽히는 글 조각들. 태그가 끼어도 한 문장이면 한 줄이고, 글 없이 나란한 요소(수와 이름표, 단추 둘)는 따로 센다. */
export const linesOf = (root: Element): Text[][] => {
  const lines: Text[][] = [];
  let line: Text[] = [];
  const flush = () => {
    if (line.some(({ data }) => data.trim())) lines.push(line);
    line = [];
  };
  const walk = (parent: Element) => {
    const nodes = Array.from(parent.childNodes);
    const apart = !nodes.some((node) => node.nodeType === Node.TEXT_NODE && node.textContent?.trim());
    for (const node of nodes) {
      if (node.nodeType === Node.TEXT_NODE) {
        line.push(node as Text);
        continue;
      }
      if (node.nodeType !== Node.ELEMENT_NODE) continue;
      const element = node as Element;
      if (SKIPPED.test(element.tagName)) continue;
      const own = apart || !INLINE.test(element.tagName);
      if (own) flush();
      walk(element);
      if (own) flush();
    }
  };
  walk(root);
  flush();
  return lines;
};

const words = (line: Text[]) => line.map(({ data }) => data).join("").replace(/\s+/g, " ").trim();
const said = (root: Element | null) => (root ? linesOf(root).map(words) : []);
export const parseSite = (html: string) => new DOMParser().parseFromString(html, "text/html");
export const sectionsOf = (doc: Document) => Array.from(doc.querySelectorAll("body section")).filter((section) => !section.parentElement?.closest("section"));

export const readSite = (html: string, blank: TSiteWords): TSiteScreen => {
  if (isBlankSite(html, blank)) return { view: null, foreign: false };
  const worn = wornLook(html);
  const doc = parseSite(html);
  const sections = sectionsOf(doc);
  if (worn?.kind !== "page" || !sections.length) return { view: null, foreign: true };
  return {
    foreign: false,
    view: {
      look: worn.id,
      name: said(doc.querySelector("header strong")).join(" ") || doc.title.trim(),
      menu: Array.from(doc.querySelectorAll("header nav a"), (link) => said(link).join(" ")),
      foot: said(doc.querySelector("footer")).join(" "),
      sections: sections.map((section) => ({
        kind: Array.from(section.classList, (name) => KIND_OF[name]).find(Boolean) ?? "",
        lines: said(section),
      })),
    },
  };
};
