/** 홈페이지에서 찾아 바꾸기. 화면(iframe)에 보이는 글에서 찾고, 바꾸는 일은 그 글 조각만 고치는 작업(HtmlOp)으로 만든다. */
import { SID_ATTR } from "./ieum/instrument";
import { HtmlOp } from "./ieum/ops";
import { ParseMap } from "./ieum/parseMap";
import { linesOf } from "./readSite";
import { FIND_CSS } from "./siteStyle";

/** 찾은 글. 굵은 글자가 끼면 여러 조각에 걸친다. */
export type TSiteMatch = { node: Text; from: number; to: number }[];

const MAX = 1000;
/** 대소문자와 빈칸의 종류를 가리지 않는다. 길이가 달라지는 글은 그대로 둔다(자리 계산을 지킨다). */
const fold = (text: string) => {
  const lower = text.toLowerCase();
  return (lower.length === text.length ? lower : text).replace(/\s/g, " ");
};

export const isFindKey = (event: { ctrlKey: boolean; metaKey: boolean; altKey: boolean; shiftKey: boolean; code: string; key: string }): boolean =>
  (event.ctrlKey || event.metaKey) && !event.altKey && !event.shiftKey && (event.code === "KeyF" || event.key.toLowerCase() === "f");

/** 바꿀 글 안에 찾는 말이 다시 나오는 수. 하나씩 바꿀 때 바꾼 곳을 또 짚지 않게 한다. */
export const countIn = (text: string, query: string) => (query ? fold(text).split(fold(query)).length - 1 : 0);

export const siteMatches = (doc: Document, query: string): TSiteMatch[] => {
  const needle = fold(query);
  const found: TSiteMatch[] = [];
  if (!needle) return found;
  for (const line of linesOf(doc.body)) {
    const text = fold(line.map(({ data }) => data).join(""));
    for (let at = text.indexOf(needle); at >= 0 && found.length < MAX; at = text.indexOf(needle, at + needle.length)) {
      const parts: TSiteMatch = [];
      let start = 0;
      for (const node of line) {
        const from = Math.max(0, at - start);
        const to = Math.min(node.length, at + needle.length - start);
        if (from < to) parts.push({ node, from, to });
        start += node.length;
      }
      found.push(parts);
    }
  }
  return found;
};

/** 화면의 글 조각과 문서 글의 조각이 짝이 맞을 때만 그 번호를 준다. 스크립트가 빠지며 어긋난 자리는 고치지 않는다. */
const placeOf = (map: ParseMap, node: Text) => {
  const parent = node.parentElement;
  const sid = Number(parent?.getAttribute(SID_ATTR) ?? NaN);
  const texts = Array.from(parent?.childNodes ?? []).filter((child) => child.nodeType === Node.TEXT_NODE);
  return map.bySid.get(sid)?.textNodes.length === texts.length ? { sid, index: texts.indexOf(node) } : null;
};

/** 찾은 것들을 to로 바꾸는 작업. 첫 조각에 새 글이 들어가고 나머지 조각은 그만큼 빠진다. */
export const replaceOps = (map: ParseMap, matches: TSiteMatch[], to: string): HtmlOp[] => {
  const edits = new Map<Text, { from: number; to: number; text: string }[]>();
  matches
    .filter((parts) => parts.every(({ node }) => placeOf(map, node)))
    .forEach((parts) => parts.forEach((part, i) => edits.set(part.node, [...(edits.get(part.node) ?? []), { from: part.from, to: part.to, text: i ? "" : to }])));
  return Array.from(edits.entries()).map(([node, list]) => {
    const text = list.reduceRight((now, edit) => now.slice(0, edit.from) + edit.text + now.slice(edit.to), node.data);
    return { op: "set_text_node", ...placeOf(map, node)!, text };
  });
};

const NAMES = ["site-find", "site-find-now"];

/** 찾은 곳을 칠한다. 문서에 표시를 넣지 않고 브라우저의 강조(CSS Highlight)를 쓴다. 없는 브라우저에서는 찾아가기만 한다. */
export const siteMarks = (frame: Window) => {
  const { CSS, Highlight, CSSStyleSheet } = frame as any;
  const able = !!CSS?.highlights && !!Highlight;
  if (able) {
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(FIND_CSS);
    frame.document.adoptedStyleSheets = [...frame.document.adoptedStyleSheets, sheet];
  }
  const rangeOf = (match: TSiteMatch) => {
    const range = frame.document.createRange();
    const last = match[match.length - 1];
    range.setStart(match[0].node, match[0].from);
    range.setEnd(last.node, last.to);
    return range;
  };
  return {
    paint: (matches: TSiteMatch[], at: number) => {
      if (!able) return;
      [matches.filter((_, i) => i !== at), matches.slice(at, at + 1)].forEach((list, i) => CSS.highlights.set(NAMES[i], new Highlight(...list.map(rangeOf))));
    },
    reveal: (match: TSiteMatch) => {
      const element = match[0].node.parentElement;
      for (let box = element?.closest("details"); box; box = box.parentElement?.closest("details")) box.open = true;
      element?.scrollIntoView?.({ block: "center" });
    },
  };
};
