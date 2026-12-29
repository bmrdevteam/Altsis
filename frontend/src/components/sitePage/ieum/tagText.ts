/** From ieumoffice (apps/html/src/renderer/document/ops.ts), changed for Altsis. See NOTICE. */

export function escapeText(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

export function escapeAttr(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/"/g, "&quot;");
}

/** locate `name="…"` / `name='…'` / bare `name` inside a start tag. `from` includes the
 * whitespace before the attribute so removing it leaves no gap. */
export function findAttribute(
  startTag: string,
  name: string,
): {
  from: number;
  to: number;
  valueFrom: number;
  valueTo: number;
  quote: string;
  lead: string;
} | null {
  const tagName = /^<[^\s/>]+/.exec(startTag);
  if (!tagName) return null;
  const attrs = /(\s+)([^\s"'<>/=]+)(?:\s*=\s*("([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/gy;
  attrs.lastIndex = tagName[0].length;
  let m: RegExpExecArray | null;
  while ((m = attrs.exec(startTag))) {
    if (m[2]!.toLowerCase() !== name.toLowerCase()) continue;
    const from = m.index;
    const to = m.index + m[0].length;
    const lead = m[1]!;
    if (m[3] === undefined) return { from, to, valueFrom: to, valueTo: to, quote: "", lead };
    const raw = m[3];
    const quote = raw.startsWith('"') ? '"' : raw.startsWith("'") ? "'" : "";
    const valueTo = to - (quote ? 1 : 0);
    const valueFrom = valueTo - (m[4] ?? m[5] ?? m[6] ?? "").length;
    return { from, to, valueFrom, valueTo, quote, lead };
  }
  return null;
}

const ENTITY_RE = /&(?:#(\d+)|#x([0-9a-fA-F]+)|[a-zA-Z][a-zA-Z0-9]*);/y;

/** UTF-16 units the entity decodes to: an astral numeric reference is a surrogate pair */
function entityUnits(entity: RegExpExecArray): number {
  const code = entity[1] ? parseInt(entity[1], 10) : entity[2] ? parseInt(entity[2], 16) : 0;
  return code > 0xffff ? 2 : 1;
}

/** raw index of the character at `decoded` in a text node, counting entities by their decoded width */
export function decodedToRaw(raw: string, decoded: number): number {
  const target = Math.max(0, Math.floor(Number.isFinite(decoded) ? decoded : 0));
  let i = 0;
  let seen = 0;
  while (i < raw.length && seen < target) {
    ENTITY_RE.lastIndex = i;
    const entity = ENTITY_RE.exec(raw);
    if (entity) {
      i += entity[0].length;
      seen += entityUnits(entity);
      continue;
    }
    const astral = raw.codePointAt(i)! > 0xffff;
    i += astral ? 2 : 1;
    seen += astral ? 2 : 1;
  }
  return Math.min(i, raw.length);
}

/** the element's source, widened to its whole line when nothing but indentation shares that line */
export function lineChunk(text: string, range: [number, number]): { from: number; to: number; text: string; fullLine: boolean } {
  const lineStart = text.lastIndexOf("\n", range[0] - 1) + 1;
  const onlyIndentBefore = /^[ \t]*$/.test(text.slice(lineStart, range[0]));
  const newlineAfter = text[range[1]] === "\n";
  if (onlyIndentBefore && newlineAfter) {
    return {
      from: lineStart,
      to: range[1] + 1,
      text: text.slice(lineStart, range[1] + 1),
      fullLine: true,
    };
  }
  return { from: range[0], to: range[1], text: text.slice(range[0], range[1]), fullLine: false };
}

export function parseStyle(value: string): Array<[string, string]> {
  return value
    .split(";")
    .map((d) => d.trim())
    .filter(Boolean)
    .map((d) => {
      const i = d.indexOf(":");
      return i < 0 ? [d, ""] : [d.slice(0, i).trim(), d.slice(i + 1).trim()];
    }) as Array<[string, string]>;
}

export function serializeStyle(decls: Array<[string, string]>): string {
  return decls.map(([k, v]) => `${k}: ${v}`).join("; ");
}

export function startTagInsertPoint(startTag: string): number {
  // before the closing `>` or `/>`
  const m = /\s*\/?>$/.exec(startTag);
  return m ? m.index : startTag.length;
}
