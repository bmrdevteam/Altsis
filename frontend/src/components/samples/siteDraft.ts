/**
 * Alter의 홈페이지 초안(서버 aiDrafts/skills/site)을 문서로. 새 홈페이지는 견본과 같은 그림틀로 그리고,
 * 고치는 초안은 적힌 구역만 바꾼다. 적히지 않은 구역은 넣은 사진까지 그대로 남고, 새로 쓴 구역도 사진은 이어 놓는다.
 */
import { dressSite } from "components/sitePage/siteLook";
import { linesOf, parseSite, sectionsOf } from "components/sitePage/readSite";
import { drawBlock, drawSite, siteLook, siteLines, TSiteStyleId } from "./render/site";
import { keepLinks, linkButtons } from "./siteButtons";
import { keepPhotos, TSitePhotos } from "./sitePhotos";
import type { TSiteBlock, TSiteContent } from "./types";

export type TSiteOp =
  | { op: "set"; n: number; block: TSiteBlock }
  | { op: "insert"; after: number; block: TSiteBlock; menu?: string }
  | { op: "remove"; n: number }
  | { op: "move"; n: number; after: number }
  | { op: "text"; n: number; from: string; to: string }
  | { op: "name"; text: string }
  | { op: "foot"; text: string };

/** look이 ""이면 스타일은 그대로다. site는 새 홈페이지, ops는 열린 홈페이지에 할 일(번호는 고치기 전의 번호) */
export type TSiteDraft = { title: string; look: TSiteStyleId | ""; site?: TSiteContent; ops?: TSiteOp[] };
/** 넣은 결과. missed는 하지 못한 일의 수, undo는 그 뒤로 고쳤으면 false */
export type TSitePlaced = { count: number; missed: number; undo: () => boolean };

/** 줄에서 from을 찾아 to로. 빈칸은 화면에 보이는 대로 하나로 센다. */
const swap = (line: Text[], from: string, to: string): boolean => {
  const at: [Text, number][] = [];
  let seen = "";
  for (const node of line) {
    Array.from({ length: node.data.length }, (_, i) => i).forEach((i) => {
      const char = /\s/.test(node.data[i]) ? " " : node.data[i];
      if (char === " " && (!seen || seen.endsWith(" "))) return;
      seen += char;
      at.push([node, i]);
    });
  }
  const start = seen.indexOf(from);
  if (start < 0) return false;
  const [first, begin] = at[start];
  const [last, end] = at[start + from.length - 1];
  const middle = line.slice(line.indexOf(first) + 1, line.indexOf(last));
  middle.forEach((node) => (node.data = ""));
  if (first === last) first.replaceData(begin, end - begin + 1, to);
  else {
    last.deleteData(0, end + 1);
    first.replaceData(begin, first.length - begin, to);
  }
  return true;
};

const drawn = (block: TSiteBlock, look: TSiteStyleId | "", id: string, photos?: TSitePhotos) =>
  parseSite(drawBlock(block, look ? siteLook(look).art : "", id, undefined, photos)).body.firstElementChild as HTMLElement;

const edit = (doc: Document, ops: TSiteOp[], look: TSiteStyleId | "", photos?: TSitePhotos) => {
  const sections = sectionsOf(doc);
  const nav = doc.querySelector("header nav");
  /** 이 구역 뒤에 넣은 것들의 마지막. 같은 자리에 여럿을 넣어도 적은 차례로 선다. */
  const tails = new Map<number, Element>();
  const place = (element: Element, after: number) => {
    const anchor = tails.get(after) ?? sections[after - 1];
    if (anchor) anchor.after(element);
    else sections.find((section) => section !== element && section.isConnected)?.before(element);
    tails.set(after, element);
  };
  const freshId = () => {
    let n = sections.length;
    while (doc.getElementById(`part-${n}`)) n += 1;
    return `part-${n}`;
  };
  const run = (one: TSiteOp): boolean => {
    if ("n" in one && !sections[one.n - 1]) return false;
    switch (one.op) {
      case "set": {
        const old = sections[one.n - 1];
        const next = doc.adoptNode(drawn(one.block, look, old.id || freshId(), photos));
        keepLinks(old, next);
        keepPhotos(old, next);
        old.replaceWith(next);
        sections[one.n - 1] = next;
        return true;
      }
      case "insert": {
        const next = doc.adoptNode(drawn(one.block, look, freshId(), photos));
        place(next, one.after);
        if (one.menu && nav) {
          const link = doc.createElement("a");
          link.setAttribute("href", `#${next.id}`);
          link.textContent = one.menu;
          nav.append(link);
        }
        return true;
      }
      case "move":
        place(sections[one.n - 1], one.after);
        return true;
      case "text":
        return linesOf(sections[one.n - 1]).some((line) => swap(line, one.from, one.to));
      case "name": {
        const name = doc.querySelector("header strong");
        if (!name) return false;
        name.textContent = one.text;
        doc.title = one.text;
        return true;
      }
      case "foot": {
        const foot = doc.querySelector("footer");
        if (!foot) return false;
        foot.innerHTML = siteLines(one.text);
        return true;
      }
      default: {
        const gone = sections[one.n - 1];
        doc.querySelectorAll("header nav a").forEach((link) => gone.id && link.getAttribute("href") === `#${gone.id}` && link.remove());
        gone.remove();
        return true;
      }
    }
  };
  // 빼는 일은 맨 뒤에 한다. 앞에서 빼면 그 구역 뒤에 넣을 자리가 없어진다. 글자는 구역을 새로 쓰기 전에 고친다.
  const RANK = { text: 0, set: 1, remove: 3 } as Partial<Record<TSiteOp["op"], number>>;
  const rank = ({ op }: TSiteOp) => RANK[op] ?? 2;
  const count = [...ops].sort((a, b) => rank(a) - rank(b)).filter(run).length;
  if (count) linkButtons(doc);
  return count;
};

/** 초안을 넣은 글. 할 수 있는 일이 하나도 없으면 null. photos는 받아 둔 그림(sitePhotos.ts) */
export const drawDraft = (html: string, { look, site, ops = [] }: TSiteDraft, photos?: TSitePhotos): { html: string; count: number; missed: number } | null => {
  if (site) return look ? { html: drawSite(site, look, photos), count: site.blocks.length, missed: 0 } : null;
  const doc = parseSite(html);
  const worn = (doc.head.querySelector("style[data-look]")?.getAttribute("data-look") ?? "") as TSiteStyleId | "";
  const count = edit(doc, ops, look || worn, photos);
  if (!count && !look) return null;
  const edited = `<!DOCTYPE html>\n${doc.documentElement.outerHTML}`;
  return { html: look ? dressSite(edited, siteLook(look)) : edited, count, missed: ops.length - count };
};
