/**
 * 쪽이 여럿인 홈페이지. 파일은 그대로 하나다: 쪽마다 <main data-page="이름" id="…">에 담고, 머리의 메뉴가 그 id로 간다.
 * 보이는 쪽은 data-here가 정한다. 앱의 화면(고치는 칸·읽는 칸)에서만 붙이고 글에는 적지 않는다.
 * 내려받은 파일에는 그것이 없으므로 주소의 #(:target)가 정한다. 그래서 스크립트 없이도 쪽이 넘어간다.
 */
export type TSitePage = { id: string; name: string };

export const PAGE = "main[data-page]";
const NODES = `body > ${PAGE}`;
/** 쪽에 담지 않고 모든 쪽에 보이는 것 */
const SHARED = "header, footer, nav, script, style, link";

/**
 * 쪽을 가리고 보이는 규칙. display: contents라 쪽 안의 칸이 body 바로 밑에 있는 것처럼 놓인다(body가 flex·grid인 스타일도 그대로).
 * :has를 모르는 브라우저와 인쇄에서는 모든 쪽이 차례로 보인다. 메뉴의 모양은 스타일이 없을 때만 쓰이게 :where에 둔다.
 */
const PAGES_CSS = `
main[data-page] { display: contents; }
@media screen {
  body:has(> main[data-here]) > main[data-page]:not([data-here]) { display: none; }
  body:not(:has(> main[data-here])):has(> main:target, > main :target) > main[data-page]:not(:target):not(:has(:target)) { display: none; }
  body:not(:has(> main[data-here], > main:target, > main :target)) > main[data-page] ~ main[data-page] { display: none; }
}
:where(.bar) { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px 32px; padding: 16px max(24px, calc((100% - 960px) / 2)); }
:where(.bar nav) { display: flex; flex-wrap: wrap; gap: 6px 22px; }
:where(.bar nav a) { font-weight: 600; text-decoration: none; }
`;

const nodesOf = (doc: Document) => Array.from(doc.querySelectorAll<HTMLElement>(NODES));
const menuOf = (doc: Document) => Array.from(doc.querySelectorAll<HTMLAnchorElement>("body > header nav a"));
const linksTo = (doc: Document, id: string) => menuOf(doc).filter((link) => link.getAttribute("href") === `#${id}`);
const textOf = (node: Element | null | undefined) => node?.textContent?.replace(/\s+/g, " ").trim() ?? "";
const nameOf = (doc: Document, node: HTMLElement) => textOf(linksTo(doc, node.id)[0]) || node.dataset.page || "";

/** 요소가 든 쪽 */
export const pageOf = (element: Element | null | undefined): HTMLElement | null => element?.closest<HTMLElement>(NODES) ?? null;

/** 쪽들. 한 쪽뿐인 홈페이지면 빈 배열 */
export const pagesOf = (doc: Document): TSitePage[] => nodesOf(doc).map((node) => ({ id: node.id, name: nameOf(doc, node) }));

/** 링크로 갈 수 있는 자리: 쪽과, 메뉴에 있는 칸 */
export const placesOf = (doc: Document): TSitePage[] => {
  const pages = pagesOf(doc);
  const parts = menuOf(doc)
    .map((link) => ({ id: link.getAttribute("href")?.replace(/^#/, "") ?? "", name: textOf(link) }))
    .filter(({ id, name }) => id && name && doc.getElementById(id) && !pages.some((page) => page.id === id));
  return [...pages, ...parts];
};

/** 그 쪽만 보인다. 없는 쪽이면 첫 쪽. 보이는 쪽의 id를 준다. */
export const turnPage = (doc: Document, id: string | null): string | null => {
  const nodes = nodesOf(doc);
  const here = nodes.find((node) => node.id === id) ?? nodes[0];
  nodes.forEach((node) => node.toggleAttribute("data-here", node === here));
  return here?.id ?? null;
};

/* ── 글을 고치기 ── */

/** 문서를 고치고 볼 쪽의 id를 준다. 그대로 두면 null */
export type TPageWork = (doc: Document) => string | null;
export const workPages = (html: string, work: TPageWork) => {
  const doc = new DOMParser().parseFromString(html, "text/html");
  const id = work(doc);
  return { html: `<!DOCTYPE html>\n${doc.documentElement.outerHTML}`, id };
};

const freshId = (doc: Document) => {
  let n = 1;
  while (doc.getElementById(`page-${n}`)) n += 1;
  return `page-${n}`;
};

const makeMain = (doc: Document, name: string) => {
  const main = doc.createElement("main");
  main.id = freshId(doc);
  main.dataset.page = name;
  return main;
};

const makeLink = (doc: Document, main: HTMLElement) => {
  const link = doc.createElement("a");
  link.setAttribute("href", `#${main.id}`);
  link.textContent = main.dataset.page ?? "";
  return link;
};

/** 머리의 메뉴. 없으면 만든다. */
const navOf = (doc: Document): Element => {
  let header = doc.querySelector("body > header");
  if (!header) {
    header = doc.createElement("header");
    header.className = "bar";
    const name = doc.createElement("strong");
    name.textContent = textOf(doc.querySelector("h1")) || doc.title.trim();
    header.append(name);
    doc.body.prepend(header);
  }
  return header.querySelector("nav") ?? header.appendChild(doc.createElement("nav"));
};

/** 새 쪽을 맨 뒤에. 처음이면 지금까지의 내용이 첫 쪽(home)이 된다. */
export const addPage = (doc: Document, words: { home: string; page: string; text: string }): string => {
  const nav = navOf(doc);
  if (!nodesOf(doc).length) {
    const first = makeMain(doc, words.home);
    const held = Array.from(doc.body.children).filter((child) => !child.matches(SHARED));
    if (held.length) held[0].before(first);
    else doc.querySelector("body > header")?.after(first);
    first.append(...held);
    nav.prepend(makeLink(doc, first));
  }
  const nodes = nodesOf(doc);
  const last = nodes[nodes.length - 1];
  const main = makeMain(doc, words.page);
  const section = doc.createElement("section");
  const [title, text] = [doc.createElement("h1"), doc.createElement("p")];
  title.textContent = words.page;
  text.textContent = words.text;
  section.append(title, text);
  main.append(section);
  last.after(main);
  nav.append(makeLink(doc, main));
  if (!doc.querySelector("style[data-pages]")) {
    // 머리에 넣으면 스타일을 갈아입힐 때 섞인다(siteLook.ts)
    const sheet = doc.createElement("style");
    sheet.setAttribute("data-pages", "");
    sheet.textContent = PAGES_CSS;
    doc.body.append(sheet);
  }
  return main.id;
};

const nodeOf = (doc: Document, id: string) => nodesOf(doc).find((node) => node.id === id);

/** 쪽의 이름. 메뉴와, 이름을 그대로 쓰던 큰 제목이 함께 바뀐다. */
export const renamePage = (doc: Document, id: string, name: string): string | null => {
  const node = nodeOf(doc, id);
  if (!node) return null;
  const title = node.querySelector("h1");
  if (title && textOf(title) === nameOf(doc, node)) title.textContent = name;
  node.dataset.page = name;
  linksTo(doc, id).forEach((link) => (link.textContent = name));
  return id;
};

/** 앞이나 뒤의 쪽과 자리를 바꾼다. 메뉴의 차례도 따라간다. */
export const movePage = (doc: Document, id: string, step: -1 | 1): string | null => {
  const nodes = nodesOf(doc);
  const at = nodes.findIndex((node) => node.id === id);
  const other = at < 0 ? undefined : nodes[at + step];
  if (!other) return null;
  const pass = (one: Element | undefined, over: Element | undefined) => one && over && (step < 0 ? over.before(one) : over.after(one));
  pass(nodes[at], other);
  pass(linksTo(doc, id)[0], linksTo(doc, other.id)[0]);
  return id;
};

/** 쪽과, 그 안으로 가던 메뉴를 뺀다. 하나만 남으면 다시 한 쪽짜리 홈페이지가 된다. */
export const removePage = (doc: Document, id: string): string | null => {
  const nodes = nodesOf(doc);
  const at = nodes.findIndex((node) => node.id === id);
  if (at < 0 || nodes.length < 2) return null;
  const gone = nodes[at];
  menuOf(doc).forEach((link) => {
    const to = doc.getElementById(link.getAttribute("href")?.replace(/^#/, "") || " ");
    if (to && gone.contains(to)) link.remove();
  });
  gone.remove();
  const left = nodes.filter((node) => node !== gone);
  if (left.length > 1) return (left[at] ?? left[at - 1]).id;
  linksTo(doc, left[0].id).forEach((link) => link.remove());
  left[0].replaceWith(...Array.from(left[0].childNodes));
  // 메뉴 모양이 이 안에 있어, 남은 메뉴가 있으면 둔다. 쪽이 없으면 나머지 규칙은 쉰다.
  if (!menuOf(doc).length) doc.querySelector("style[data-pages]")?.remove();
  return null;
};
