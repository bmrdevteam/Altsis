/** From ieumoffice (apps/html/src/renderer/document/element-clipboard.ts), changed for Altsis. See NOTICE. */
import { parse, parseFragment, type DefaultTreeAdapterTypes as T } from "parse5";
import { insertOp } from "./insertPresets";
import type { HtmlOp } from "./ops";
import type { ElementEntry, ParseMap } from "./parseMap";
import { escapeText } from "./tagText";

// Paired comments around our own elements' source. They sit inside the
// CF_HTML fragment Windows wraps html in, so they survive a clipboard round trip.
export const ELEMENT_CLIP_MARK = "<!--ieumoffice-element-clip-->";
const ELEMENT_CLIP_END = "<!--/ieumoffice-element-clip-->";
const CF_START = "<!--StartFragment-->";
const CF_END = "<!--EndFragment-->";

const SKIP_TEXT = new Set(["script", "style", "template", "noscript", "title"]);
const BLOCK_TEXT = new Set([
  "address",
  "article",
  "aside",
  "blockquote",
  "dd",
  "div",
  "dl",
  "dt",
  "fieldset",
  "figcaption",
  "figure",
  "footer",
  "form",
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
  "header",
  "hr",
  "li",
  "main",
  "nav",
  "ol",
  "p",
  "pre",
  "section",
  "table",
  "tbody",
  "td",
  "tfoot",
  "th",
  "thead",
  "tr",
  "ul",
]);

const ID_REF_ATTRS = new Set([
  "aria-activedescendant",
  "aria-controls",
  "aria-describedby",
  "aria-details",
  "aria-errormessage",
  "aria-flowto",
  "aria-labelledby",
  "aria-owns",
  "for",
  "form",
  "headers",
  "list",
  "popovertarget",
]);
const FRAGMENT_REF_ATTRS = new Set(["href", "usemap", "xlink:href"]);
const URL_FN_ATTRS = new Set([
  "clip-path",
  "cursor",
  "fill",
  "filter",
  "marker-end",
  "marker-mid",
  "marker-start",
  "mask",
  "stroke",
  "style",
]);

const LIST_PART_KIND: Record<string, string> = {
  dd: "li",
  dt: "li",
  li: "li",
  td: "cell",
  th: "cell",
  tr: "row",
};

function isElement(node: T.Node): node is T.Element {
  return "tagName" in node && typeof (node as T.Element).tagName === "string";
}

function walkNodes(root: T.Node, visit: (node: T.Node) => void): void {
  visit(root);
  if (isElement(root) && root.tagName === "template") {
    const content = (root as T.Template).content;
    if (content) for (const child of content.childNodes) walkNodes(child, visit);
  }
  if ("childNodes" in root) for (const child of root.childNodes) walkNodes(child, visit);
}

function unwrapClipHtml(html: string): string {
  const start = html.indexOf(CF_START);
  if (start >= 0) {
    const from = start + CF_START.length;
    const end = html.lastIndexOf(CF_END);
    return end > start ? html.slice(from, end) : html.slice(from);
  }
  if (/^\s*Version:\s*\d/.test(html)) {
    const tagAt = html.search(/<[a-zA-Z!]/);
    if (tagAt > 0) return html.slice(tagAt);
  }
  return html;
}

function extractOwnHtml(unwrapped: string): string | null {
  const start = unwrapped.indexOf(ELEMENT_CLIP_MARK);
  if (start < 0) return null;
  const from = start + ELEMENT_CLIP_MARK.length;
  const end = unwrapped.indexOf(ELEMENT_CLIP_END, from);
  if (end < 0) return null;
  return unwrapped.slice(from, end);
}

function visibleText(html: string): string {
  const fragment = parseFragment(html);
  const pieces: string[] = [];
  const walk = (node: T.Node) => {
    if (isElement(node)) {
      const tag = node.tagName.toLowerCase();
      if (SKIP_TEXT.has(tag)) return;
      if (tag === "br") {
        pieces.push("\n");
        return;
      }
      const block = BLOCK_TEXT.has(tag);
      if (block) pieces.push("\n");
      for (const child of node.childNodes) walk(child);
      if (tag === "td" || tag === "th") pieces.push("\t");
      if (block) pieces.push("\n");
      return;
    }
    if (node.nodeName === "#text") pieces.push((node as T.TextNode).value);
  };
  for (const child of fragment.childNodes) walk(child);
  return pieces
    .join("")
    .split(/\r\n|\r|\n/)
    .map((line) => line.replace(/[ \t\u00a0]+/g, " ").trim())
    .filter((line) => line.length > 0)
    .join("\n");
}

/** what copy writes: html carries the mark and the exact source of the elements, in document order; text is their visible text */
export function elementClip(source: string, map: ParseMap, sids: readonly number[]): { html: string; text: string } | null {
  const seen = new Set<number>();
  const entries: ElementEntry[] = [];
  for (const sid of sids) {
    if (seen.has(sid)) continue;
    seen.add(sid);
    const entry = map.bySid.get(sid);
    if (entry) entries.push(entry);
  }
  if (entries.length === 0) return null;
  entries.sort((a, b) => a.range[0] - b.range[0] || a.range[1] - b.range[1]);
  const parts: ElementEntry[] = [];
  for (const entry of entries) {
    const prev = parts.at(-1);
    if (prev && entry.range[0] >= prev.range[0] && entry.range[1] <= prev.range[1]) continue;
    parts.push(entry);
  }
  const html = parts.map((entry) => source.slice(entry.range[0], entry.range[1])).join("\n");
  if (!html) return null;
  return {
    html: `${ELEMENT_CLIP_MARK}${html}${ELEMENT_CLIP_END}`,
    text: visibleText(html),
  };
}

function collectIdsIn(root: T.Node): Set<string> {
  const ids = new Set<string>();
  walkNodes(root, (node) => {
    if (!isElement(node)) return;
    for (const attr of node.attrs) {
      if (attr.name.toLowerCase() === "id" && attr.value !== "") ids.add(attr.value);
    }
  });
  return ids;
}

function escapeAttrValue(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/'/g, "&#39;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function rewriteUrlFns(value: string, renamed: ReadonlyMap<string, string>): string | null {
  let changed = false;
  const next = value.replace(/url\(\s*(['"]?)#([^'")\s]+)\1\s*\)/gi, (match, quote: string, id: string) => {
    const mapped = renamed.get(id);
    if (!mapped) return match;
    changed = true;
    return `url(${quote}#${mapped}${quote})`;
  });
  return changed ? next : null;
}

function rewriteAttrValue(name: string, value: string, renamed: ReadonlyMap<string, string>): string | null {
  if (name === "id") return renamed.get(value) ?? null;
  if (FRAGMENT_REF_ATTRS.has(name)) {
    if (!value.startsWith("#")) return null;
    const mapped = renamed.get(value.slice(1));
    return mapped ? `#${mapped}` : null;
  }
  if (ID_REF_ATTRS.has(name)) {
    let changed = false;
    const next = value.replace(/[^\s]+/g, (token) => {
      const mapped = renamed.get(token);
      if (!mapped) return token;
      changed = true;
      return mapped;
    });
    return changed ? next : null;
  }
  if (URL_FN_ATTRS.has(name)) return rewriteUrlFns(value, renamed);
  return null;
}

function findAttrValueRange(html: string, start: number, end: number): { from: number; to: number } | null {
  const eq = html.indexOf("=", start);
  if (eq < 0 || eq >= end) return null;
  let from = eq + 1;
  while (from < end && /\s/.test(html[from]!)) from++;
  if (from >= end) return null;
  const quote = html[from];
  if (quote === '"' || quote === "'") {
    if (end - 1 <= from) return null;
    return { from: from + 1, to: end - 1 };
  }
  return { from, to: end };
}

function rewriteClipIds(inner: string, existing: ReadonlySet<string>): string {
  const fragment = parseFragment(inner, { sourceCodeLocationInfo: true });
  const clipIds = collectIdsIn(fragment);
  const used = new Set<string>(Array.from(existing).concat(Array.from(clipIds)));
  const renamed = new Map<string, string>();
  for (const id of Array.from(clipIds)) {
    if (!existing.has(id)) continue;
    let suffix = 1;
    let candidate = `${id}-copy`;
    while (used.has(candidate)) {
      suffix++;
      candidate = `${id}-copy-${suffix}`;
    }
    used.add(candidate);
    renamed.set(id, candidate);
  }
  if (renamed.size === 0) return inner;
  const edits: Array<{ from: number; to: number; text: string }> = [];
  walkNodes(fragment, (node) => {
    if (!isElement(node)) return;
    const loc = node.sourceCodeLocation;
    if (!loc?.attrs) return;
    for (const attr of node.attrs) {
      const name = (attr.prefix ? `${attr.prefix}:${attr.name}` : attr.name).toLowerCase();
      const next = rewriteAttrValue(name, attr.value, renamed);
      if (next === null) continue;
      const key = attr.prefix ? `${attr.prefix}:${attr.name}` : attr.name;
      let attrLoc = loc.attrs[key];
      if (!attrLoc) {
        const lower = key.toLowerCase();
        const found = Object.keys(loc.attrs).find((k) => k.toLowerCase() === lower);
        if (found) attrLoc = loc.attrs[found];
      }
      if (!attrLoc) continue;
      const range = findAttrValueRange(inner, attrLoc.startOffset, attrLoc.endOffset);
      if (!range) continue;
      edits.push({ from: range.from, to: range.to, text: escapeAttrValue(next) });
    }
  });
  if (edits.length === 0) return inner;
  edits.sort((a, b) => a.from - b.from);
  let out = "";
  let last = 0;
  for (const edit of edits) {
    if (edit.from < last) continue;
    out += inner.slice(last, edit.from) + edit.text;
    last = edit.to;
  }
  return out + inner.slice(last);
}

function textToParagraphs(text: string): string | null {
  if (!text) return null;
  const lines = text
    .split(/\r\n|\r|\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
  if (lines.length === 0) return null;
  return lines.map((line) => `<p>${escapeText(line)}</p>`).join("\n");
}

/**
 * html to insert for a paste or a duplicate; null when there is nothing usable. `clean` drops what
 * may not go into a page. Ids that already exist in `source` are renamed to free ones, with the
 * references inside the clip rewritten. Text-only: one <p> per non-empty line, escaped.
 */
export function pasteHtml(source: string, clip: { html: string; text: string }, clean: (html: string) => string): string | null {
  const unwrapped = unwrapClipHtml(clip.html);
  const html = clean(extractOwnHtml(unwrapped) ?? unwrapped).trim();
  if (/<[a-z]/i.test(html)) return rewriteClipIds(html, collectIdsIn(parse(source)));
  return textToParagraphs(clip.text);
}

function htmlPartKind(html: string): string | null {
  let fragment: T.DocumentFragment;
  try {
    fragment = parseFragment(html);
  } catch {
    return null;
  }
  let kind: string | null = null;
  for (const node of fragment.childNodes) {
    if (isElement(node)) {
      const next = LIST_PART_KIND[node.tagName.toLowerCase()];
      if (!next) return null;
      if (kind !== null && kind !== next) return null;
      kind = next;
    } else if (node.nodeName === "#text") {
      if ((node as T.TextNode).value.trim() !== "") return null;
    } else if (node.nodeName !== "#comment") {
      return null;
    }
  }
  return kind;
}

/** the op for it: after the selection (same rule as insertOp) */
export function pasteOp(map: ParseMap, selected: ElementEntry | undefined, html: string): HtmlOp | null {
  if (!html.trim()) return null;
  if (selected) {
    const selectedKind = LIST_PART_KIND[selected.tag.toLowerCase()];
    if (selectedKind && selectedKind === htmlPartKind(html)) {
      return { op: "insert_html", sid: selected.sid, position: "after", html: `\n${html}` };
    }
  }
  return insertOp(map, selected, html);
}
