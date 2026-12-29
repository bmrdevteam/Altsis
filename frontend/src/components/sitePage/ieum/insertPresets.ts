/** From ieumoffice (apps/html/src/renderer/document/insert-presets.ts), changed for Altsis. See NOTICE. */
import type { HtmlOp } from "./ops";
import type { ElementEntry, ParseMap } from "./parseMap";

const STRUCTURAL = new Set(["html", "head", "body"]);
/** head content that can sit at the top level of a document without an explicit <head> */
const HEAD_ONLY = new Set(["title", "meta", "link", "style", "script", "base", "noscript"]);
/** parts that only make sense inside their list / table: never inserted between, never moved out */
export const TABLE_LIST_PARTS = new Set([
  "li",
  "dt",
  "dd",
  "tr",
  "td",
  "th",
  "thead",
  "tbody",
  "tfoot",
  "caption",
  "colgroup",
  "col",
  "option",
  "optgroup",
]);

const insideHead = (map: ParseMap, e: ElementEntry): boolean => {
  for (let cur: ElementEntry | undefined = e; cur;) {
    if (cur.tag === "head") return true;
    cur = cur.parentSid === null ? undefined : map.bySid.get(cur.parentSid);
  }
  return false;
};

/**
 * Where a new element goes: right after the selected element; else at the end
 * of <main> / <body>; else — documents with an implied body — after the last
 * top-level content element, or after <head>. `null` only when the document has
 * no element to anchor to.
 */
export function insertOp(map: ParseMap, selected: ElementEntry | undefined, html: string): HtmlOp | null {
  if (selected && !STRUCTURAL.has(selected.tag)) {
    // a block between two <li>s or <td>s is parsed out of its list / table: land after the whole thing
    let anchor = selected;
    while (TABLE_LIST_PARTS.has(anchor.tag) && anchor.parentSid !== null) {
      const parent = map.bySid.get(anchor.parentSid);
      if (!parent || STRUCTURAL.has(parent.tag)) break;
      anchor = parent;
    }
    return { op: "insert_html", sid: anchor.sid, position: "after", html: `\n${html}` };
  }
  const container = map.elements.find((e) => e.tag === "main") ?? map.elements.find((e) => e.tag === "body");
  if (container) return { op: "insert_html", sid: container.sid, position: "append", html: `${html}\n` };
  const content = map.elements.filter((e) => !STRUCTURAL.has(e.tag) && !HEAD_ONLY.has(e.tag) && !insideHead(map, e));
  if (content.length > 0) {
    const depth = Math.min(...content.map((e) => e.depth));
    const last = content.filter((e) => e.depth === depth).at(-1)!;
    return { op: "insert_html", sid: last.sid, position: "after", html: `\n${html}` };
  }
  const head = map.elements.find((e) => e.tag === "head");
  if (head) return { op: "insert_html", sid: head.sid, position: "after", html: `\n${html}` };
  return null;
}
