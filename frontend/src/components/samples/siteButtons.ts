/** 고친 홈페이지의 단추를 알맞은 구역에 잇는다. 선생님이 건 주소는 그대로 둔다. */
import { buttonTarget, likeness, TSiteLink } from "./render/site";

const NOWHERE = "#";
const buttonsOf = (root: ParentNode) => Array.from(root.querySelectorAll<HTMLAnchorElement>(".buttons a"));
const hrefOf = (link: Element) => link.getAttribute("href") || NOWHERE;
const nameOf = (link: Element) => (link.textContent ?? "").replace(/\s+/g, " ").trim();

/** 새로 쓴 구역의 단추에, 같은 일을 하던 옛 단추의 주소를 물려준다(신청하기 → 지금 신청) */
export const keepLinks = (old: Element, next: Element) => {
  const links = buttonsOf(old).filter((link) => hrefOf(link) !== NOWHERE);
  buttonsOf(next).forEach((button) => {
    const text = nameOf(button);
    const same = links.find((link) => nameOf(link) === text) ?? links.find((link) => Math.max(likeness(text, nameOf(link)), likeness(nameOf(link), text)) >= 1);
    if (same) button.setAttribute("href", hrefOf(same));
  });
};

/** 갈 곳이 없는 단추(맨 위로 가거나, 가리키던 구역이 빠진 것)를 낱말이 닮은 메뉴의 구역으로 보낸다 */
export const linkButtons = (doc: Document) => {
  const menu = Array.from(doc.querySelectorAll("header nav a"), (link): TSiteLink => [nameOf(link), hrefOf(link)]);
  const isLost = (href: string) => href === NOWHERE || (href.startsWith("#") && !doc.getElementById(href.slice(1)));
  buttonsOf(doc)
    .filter((button) => isLost(hrefOf(button)))
    .forEach((button) => {
      const own = `#${button.closest("section")?.id}`;
      button.setAttribute("href", buttonTarget(menu.filter(([, href]) => href !== own && !isLost(href)))(nameOf(button)));
    });
};
