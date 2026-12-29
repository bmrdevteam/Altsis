import { Inspector } from "./ieum/inspectorProtocol";
import { instrumentForPreview, SID_ATTR } from "./ieum/instrument";
import { bareHead, copyLook } from "./siteLook";
import { cleanSite } from "./sitePage";
import { TSiteSource } from "./siteSource";

/** 글(siteSource)이 바뀐 만큼 iframe의 화면을 맞춘다 */
export const siteDraw = (frame: Window, site: TSiteSource, inspector: Inspector) => {
  const doc = frame.document;
  const headOf = () => {
    const { elements } = site.map();
    const from = elements.find((entry) => entry.tag === "html")?.startTag[1] ?? 0;
    return site.text().slice(from, elements.find((entry) => entry.tag === "body")?.startTag[0] ?? from);
  };
  let drawnHead = headOf();

  return {
    /** 본문만 갈아 끼운다. iframe을 다시 열지 않아 깜박이지 않고 보던 자리도 그대로다. 스타일을 갈아입었으면 머리의 그것만 옮긴다. 머리의 다른 것까지 달라졌으면 false */
    draw: (): boolean => {
      const head = headOf();
      if (head !== drawnHead && bareHead(head) !== bareHead(drawnHead)) return false;
      inspector.select(null);
      const next = new DOMParser().parseFromString(cleanSite(instrumentForPreview(site.text(), site.map())), "text/html");
      if (head !== drawnHead) copyLook(next, doc);
      drawnHead = head;
      const root = doc.documentElement;
      Array.from(root.attributes).forEach(({ name }) => root.removeAttribute(name));
      Array.from(next.documentElement.attributes).forEach(({ name, value }) => root.setAttribute(name, value));
      const { scrollX, scrollY } = frame;
      doc.body.replaceWith(doc.adoptNode(next.body));
      frame.scrollTo(scrollX, scrollY);
      return true;
    },
    /** 글을 치며 바뀐 요소 안쪽에 번호를 다시 붙인다. 화면과 글의 짝이 맞지 않으면 false */
    renumber: (sid: number): boolean => {
      const element = inspector.elementOf(sid);
      const entry = site.map().bySid.get(sid);
      if (!element || !entry) return false;
      const live = Array.from(element.querySelectorAll("*"));
      const inside = site.map().elements.filter(({ range }) => range[0] >= entry.inner[0] && range[1] <= entry.inner[1]);
      if (live.length !== inside.length || live.some((node, i) => node.tagName.toLowerCase() !== inside[i].tag)) return false;
      live.forEach((node, i) => node.setAttribute(SID_ATTR, String(inside[i].sid)));
      return true;
    },
  };
};
