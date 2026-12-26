/**
 * 홈페이지의 스타일 갈아입히기. 글과 뼈대는 그대로 두고 머리의 <style data-look>·글꼴·첫머리의 그림만 바꾼다.
 * 웹앱은 제 짜임(style)은 두고 겉모습만 따로 담은 <style data-skin>을 바꾼다.
 * 무엇을 입힐지(색·짜임)는 components/samples가 만들고, 여기서는 그 묶음을 문서에 끼운다.
 */
export type TSiteLook = {
  id: string;
  css: string;
  /** 불러올 글꼴의 주소 */
  fonts: string;
  /** 첫머리의 그림(svg.art). 웹앱에는 없다 */
  art: string;
};

/** 문서가 입고 있는 스타일. id가 null이면 우리가 만든 기본 모양이다 */
export type TWornLook = { kind: "page" | "app"; id: string | null };

const KIND_OF = { look: "page", skin: "app" } as const;
const MARKED = /<style data-(look|skin)="([\w-]+)">/;
/** 표시가 없는 우리 기본 스타일(siteStyle.ts). 저장해 둔 홈페이지도 이렇게 시작한다 */
const PLAIN = /<style>\s*:root \{ --site:/;
const SHEET = "style[data-look], style[data-skin]";
const FONTS = 'link[rel="stylesheet"][href^="https://fonts.googleapis.com/css2"]';

const headIn = (html: string) => html.slice(0, Math.max(0, html.indexOf("</head>")));

/** 갈아입을 수 있는 문서면 지금 입은 것. 남이 만든 HTML처럼 우리 뼈대가 아니면 null */
export const wornLook = (html: string): TWornLook | null => {
  const head = headIn(html);
  const [, mark, id] = MARKED.exec(head) ?? [];
  if (id) return { kind: KIND_OF[mark as keyof typeof KIND_OF], id };
  return PLAIN.test(head) && head.split("<style").length === 2 ? { kind: "page", id: null } : null;
};

/** 스타일이 넣은 것을 뺀 머리. 이것이 같으면 스타일만 달라진 문서다 */
export const bareHead = (head: string): string =>
  head
    .replace(/<style data-(?:look|skin)="[\s\S]*?<\/style>/, "")
    .replace(/\s*<link rel="stylesheet" href="https:\/\/fonts\.googleapis\.com\/css2[^>]*>/, "");

const fontLink = (doc: Document, sheet: Element): HTMLLinkElement => {
  const found = doc.head.querySelector<HTMLLinkElement>(FONTS);
  if (found) return found;
  const link = doc.createElement("link");
  link.setAttribute("rel", "stylesheet");
  sheet.before(link);
  return link;
};

/** 문서에 스타일을 입힌다. 돌려주는 함수를 부르면 입기 전으로 돌아간다. */
export const wearLook = (doc: Document, { id, css, fonts, art }: TSiteLook): (() => void) => {
  const sheet = doc.head.querySelector(SHEET) ?? doc.head.querySelector("style");
  if (!sheet) return () => {};
  const before = {
    css: sheet.textContent,
    mark: sheet.getAttribute("data-look"),
    skin: sheet.getAttribute("data-skin"),
  };
  const hadFonts = doc.head.querySelector(FONTS)?.getAttribute("href");
  const link = fontLink(doc, sheet);
  const root = doc.documentElement;
  const color = root.style.getPropertyValue("--site");
  const cover = art ? doc.querySelector("section.cover") : null;
  const oldArt = cover?.querySelector(":scope > svg.art");
  // 그림을 지운 첫머리에 다시 넣지 않는다. 처음부터 그림이 없던 기본 모양에만 넣는다.
  const newArt =
    cover && (oldArt || !before.mark) ? doc.adoptNode(new DOMParser().parseFromString(art, "text/html").body.firstElementChild!) : null;

  sheet.textContent = css;
  sheet.setAttribute(before.skin === null ? "data-look" : "data-skin", id);
  link.setAttribute("href", fonts);
  // 따로 고른 대표 색은 앞 스타일에 맞춘 것이다
  root.style.removeProperty("--site");
  if (!root.getAttribute("style")) root.removeAttribute("style");
  if (oldArt && newArt) oldArt.replaceWith(newArt);
  else if (newArt) cover?.prepend(newArt);

  return () => {
    sheet.textContent = before.css;
    if (before.skin !== null) sheet.setAttribute("data-skin", before.skin);
    else if (before.mark !== null) sheet.setAttribute("data-look", before.mark);
    else sheet.removeAttribute("data-look");
    if (hadFonts) link.setAttribute("href", hadFonts);
    else link.remove();
    if (color) root.style.setProperty("--site", color);
    if (oldArt && newArt) newArt.replaceWith(oldArt);
    else newArt?.remove();
  };
};

/** 스타일을 갈아입힌 글 */
export const dressSite = (html: string, look: TSiteLook): string => {
  const doc = new DOMParser().parseFromString(html, "text/html");
  wearLook(doc, look);
  return `<!DOCTYPE html>\n${doc.documentElement.outerHTML}`;
};

/** 다시 그린 문서의 스타일을 이미 떠 있는 문서로 옮긴다 */
export const copyLook = (from: Document, to: Document): void => {
  const [next, now] = [from, to].map((doc) => doc.head.querySelector(SHEET));
  if (!next || !now) return;
  now.textContent = next.textContent;
  Array.from(next.attributes).forEach(({ name, value }) => /^data-(?:look|skin)$/.test(name) && now.setAttribute(name, value));
  fontLink(to, now).setAttribute("href", from.head.querySelector(FONTS)?.getAttribute("href") ?? "");
};
