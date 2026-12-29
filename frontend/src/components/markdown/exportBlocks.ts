/**
 * 편집기 문서를 파일로 내보낼 블록 목록으로 바꾼다(Word 저장).
 *
 * 저장 문자열(마크다운)을 서버에서 다시 읽지 않고 편집기가 가진 문서 구조에서 바로 만든다.
 * 정렬·글자색·표 병합은 편집기가 이미 구조로 알고 있어, 문자열을 거치면 잃기 때문이다.
 * 블록의 모양은 서버(backend services/markdownExport/documentBlocks.js)와 맞춘다.
 */
import type { Mark, Node as PMNode } from "@tiptap/pm/model";
import { normalizeCssColor } from "./cssColor";
import { tocItems } from "./extensions/tableOfContents";

export type ExportRun = {
  text: string;
  break?: true;
  bold?: true;
  italic?: true;
  code?: true;
  strike?: true;
  underline?: true;
  color?: string;
  highlight?: string;
  link?: string;
  script?: "super" | "sub";
  /** 여기에 다는 각주의 글 */
  footnote?: string;
};

type Align = "left" | "center" | "right" | "justify";
type Line = { runs: ExportRun[]; align?: Align };

export type ExportCell = {
  paragraphs: Line[];
  colspan: number;
  rowspan: number;
  header?: true;
  fill?: string;
};

export type ExportBlock =
  | ({ type: "heading"; level: number } & Line)
  | ({ type: "paragraph" } & Line)
  | ({ type: "quote" } & Line)
  | { type: "rule" }
  | { type: "code"; text: string }
  | { type: "image"; alt: string }
  | { type: "pageBreak" }
  | { type: "toc"; entries: { level: number; text: string }[] }
  | {
      type: "list";
      ordered: boolean;
      start: number;
      items: { level: number; runs: ExportRun[]; checked?: boolean }[];
    }
  | { type: "grid"; cols: number; rows: ExportCell[][] };

/** 색을 지정하지 않은 형광펜의 색 */
const DEFAULT_HIGHLIGHT = "#fff3bf";
const MAX_LIST_LEVEL = 4;

const hexColor = (value: unknown): string | undefined => {
  if (typeof value !== "string") return undefined;
  const normalized = normalizeCssColor(value) ?? "";
  if (/^#[0-9a-f]{6}$/i.test(normalized)) return normalized;
  const short = normalized.match(/^#([0-9a-f])([0-9a-f])([0-9a-f])$/i);
  return short
    ? `#${short[1]}${short[1]}${short[2]}${short[2]}${short[3]}${short[3]}`
    : undefined;
};

const alignOf = (node: PMNode, fallback?: Align): Align | undefined => {
  const value = node.attrs.textAlign;
  if (value === "center" || value === "right" || value === "justify") {
    return value;
  }
  return value === "left" ? undefined : fallback;
};

const styleOf = (marks: readonly Mark[]): Omit<ExportRun, "text"> => {
  const style: Omit<ExportRun, "text"> = {};
  marks.forEach((mark) => {
    const name = mark.type.name;
    if (name === "bold") style.bold = true;
    else if (name === "italic") style.italic = true;
    else if (name === "code") style.code = true;
    else if (name === "strike") style.strike = true;
    else if (name === "superscript") style.script = "super";
    else if (name === "subscript") style.script = "sub";
    else if (name === "underline") style.underline = true;
    else if (name === "link" && mark.attrs.href) style.link = mark.attrs.href;
    else if (name === "textStyle") {
      const color = hexColor(mark.attrs.color);
      if (color) style.color = color;
    } else if (name === "highlight") {
      style.highlight = hexColor(mark.attrs.color) ?? DEFAULT_HIGHLIGHT;
    }
  });
  return style;
};

/** 문단·제목 안의 글을 runs로 */
export const inlineRuns = (node: PMNode): ExportRun[] => {
  const runs: ExportRun[] = [];
  node.forEach((child) => {
    const name = child.type.name;
    if (child.isText) {
      runs.push({ text: child.text ?? "", ...styleOf(child.marks) });
    } else if (name === "hardBreak") {
      runs.push({ text: "", break: true });
    } else if (name === "mathInline") {
      runs.push({ text: String(child.attrs.latex ?? ""), code: true });
    } else if (name === "footnote") {
      runs.push({ text: "", footnote: String(child.attrs.text ?? "") });
    } else if (name === "inlineCheckbox") {
      runs.push({ text: child.attrs.checked ? "☑" : "☐" });
    } else if (child.textContent) {
      runs.push({ text: child.textContent });
    }
  });
  return runs;
};

const line = (node: PMNode, fallback?: Align): Line => {
  const align = alignOf(node, fallback);
  return align ? { runs: inlineRuns(node), align } : { runs: inlineRuns(node) };
};

const LISTS = new Set(["bulletList", "orderedList", "taskList"]);

type ListItems = Extract<ExportBlock, { type: "list" }>["items"];

/** 목록을 단계가 붙은 한 줄짜리 항목들로 편다. 항목 안의 여러 문단은 줄바꿈으로 잇는다. */
const collectItems = (list: PMNode, level: number, into: ListItems) => {
  list.forEach((item) => {
    const runs: ExportRun[] = [];
    const nested: PMNode[] = [];
    item.forEach((child) => {
      if (LISTS.has(child.type.name)) {
        nested.push(child);
        return;
      }
      if (runs.length) runs.push({ text: "", break: true });
      runs.push(
        ...(child.isTextblock
          ? inlineRuns(child)
          : [{ text: child.textContent }])
      );
    });
    const entry: ListItems[number] = { level, runs };
    if (item.type.name === "taskItem") entry.checked = !!item.attrs.checked;
    into.push(entry);
    nested.forEach((child) =>
      collectItems(child, Math.min(MAX_LIST_LEVEL, level + 1), into)
    );
  });
};

const CELL_ALIGN: Record<string, Align> = {
  center: "center",
  right: "right",
  justify: "justify",
};

/** 표 칸 안의 블록을 문단들로. 칸 안의 목록은 글머리를 글자로 붙인다. */
const cellLines = (cell: PMNode): Line[] => {
  const fallback = CELL_ALIGN[String(cell.attrs.cellAlign ?? "")];
  const lines: Line[] = [];
  cell.forEach((child) => {
    if (child.isTextblock) {
      lines.push(line(child, fallback));
    } else if (LISTS.has(child.type.name)) {
      const items: ListItems = [];
      collectItems(child, 0, items);
      const ordered = child.type.name === "orderedList";
      items.forEach((item, index) => {
        const box = item.checked ? "☑ " : "☐ ";
        const bullet = ordered ? `${index + 1}. ` : "• ";
        const marker = typeof item.checked === "boolean" ? box : bullet;
        lines.push({
          runs: [{ text: `${"  ".repeat(item.level)}${marker}` }, ...item.runs],
        });
      });
    } else if (child.textContent) {
      lines.push({ runs: [{ text: child.textContent }] });
    }
  });
  return lines.length ? lines : [{ runs: [] }];
};

const span = (value: unknown): number => {
  const n = Math.floor(Number(value));
  return Number.isFinite(n) && n > 1 ? n : 1;
};

const gridOf = (table: PMNode): ExportBlock => {
  const rows: ExportCell[][] = [];
  table.forEach((row) => {
    const cells: ExportCell[] = [];
    row.forEach((cell) => {
      const entry: ExportCell = {
        paragraphs: cellLines(cell),
        colspan: span(cell.attrs.colspan),
        rowspan: span(cell.attrs.rowspan),
      };
      if (cell.type.name === "tableHeader") entry.header = true;
      const fill = hexColor(cell.attrs.backgroundColor);
      if (fill) entry.fill = fill;
      cells.push(entry);
    });
    rows.push(cells);
  });
  // 첫 줄에는 위에서 내려온 병합이 없으므로 가로 너비의 합이 곧 열 수다.
  const cols = (rows[0] ?? []).reduce((sum, cell) => sum + cell.colspan, 0);
  return { type: "grid", cols: Math.max(1, cols), rows };
};

const pushBlocks = (node: PMNode, into: ExportBlock[], quoted: boolean, doc: PMNode) => {
  const name = node.type.name;
  if (name === "paragraph") {
    into.push({ type: quoted ? "quote" : "paragraph", ...line(node) });
  } else if (name === "heading") {
    into.push({
      type: "heading",
      level: Number(node.attrs.level) || 1,
      ...line(node),
    });
  } else if (name === "blockquote") {
    node.forEach((child) => pushBlocks(child, into, true, doc));
  } else if (LISTS.has(name)) {
    const items: ListItems = [];
    collectItems(node, 0, items);
    into.push({
      type: "list",
      ordered: name === "orderedList",
      start: Number(node.attrs.start) || 1,
      items,
    });
  } else if (name === "table") {
    into.push(gridOf(node));
  } else if (name === "codeBlock") {
    into.push({ type: "code", text: node.textContent });
  } else if (name === "horizontalRule") {
    into.push({ type: "rule" });
  } else if (name === "pageBreak") {
    into.push({ type: "pageBreak" });
  } else if (name === "tableOfContents") {
    into.push({ type: "toc", entries: tocItems(doc).map(({ level, text }) => ({ level, text })) });
  } else if (name === "image") {
    const { alt, caption, title } = node.attrs;
    into.push({ type: "image", alt: String(alt || caption || title || "") });
  } else if (name === "mathBlock") {
    into.push({
      type: "paragraph",
      align: "center",
      runs: [{ text: String(node.attrs.latex ?? ""), code: true }],
    });
  } else if (name === "youtube") {
    const src = String(node.attrs.src ?? "");
    into.push({ type: "paragraph", runs: [{ text: src, link: src }] });
  } else if (name === "htmlEmbed") {
    into.push({
      type: "paragraph",
      runs: [{ text: `[${node.attrs.title || "삽입물"}]`, italic: true }],
    });
  } else if (node.isTextblock) {
    into.push({ type: "paragraph", runs: inlineRuns(node) });
  } else if (node.textContent) {
    into.push({ type: "paragraph", runs: [{ text: node.textContent }] });
  }
};

/** 문서 → 블록 목록 */
export const documentToBlocks = (doc: PMNode): ExportBlock[] => {
  const blocks: ExportBlock[] = [];
  doc.forEach((node) => pushBlocks(node, blocks, false, doc));
  return blocks;
};
