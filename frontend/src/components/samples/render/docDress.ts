/**
 * 이미 쓴 문서의 스타일을 갈아입힌다. 글은 그대로 두고, 앞 스타일이 정한 색·줄·글꼴만 다음 스타일의 것으로 바꾼다.
 * 사용자가 따로 고른 색처럼 앞 스타일의 값과 다른 것은 건드리지 않고, 알아보지 못한 덩어리도 그대로 둔다.
 */
import { hexOf } from "../docWorn";
import type { TLook } from "../looks";
import { drawHead, headShapes } from "./docHead";
import { run, SERIF, TRun } from "./docHtml";
import { cellSpec, headingMark, headingWords, signWords, TCellSpec, TTableKind } from "./docSpecs";

type TChange = { from: TLook; to: TLook };
const KINDS: readonly TTableKind[] = ["facts", "table", "note", "cards", "slip"];
const FONT = SERIF.split(",")[0].replace(/['"]/g, "");
const isSerif = (span: HTMLElement) => span.style.fontFamily.includes(FONT);

const holder = (html: string): HTMLElement => {
  const box = new DOMParser().parseFromString("", "text/html").createElement("div");
  box.innerHTML = html;
  return box;
};
const spansIn = (box: Element) => Array.from(box.querySelectorAll<HTMLElement>("span[style]"));
const tidy = (span: HTMLElement) => {
  if (span.getAttribute("style")) return;
  if (span.attributes.length > 1) span.removeAttribute("style");
  else span.replaceWith(...Array.from(span.childNodes));
};
const paint = (span: HTMLElement, color: string | undefined) => {
  span.style.color = color ?? "";
  tidy(span);
};

/** 줄마다 명조를 입히거나 벗긴다 */
const changeFont = (box: Element, { from, to }: TChange) => {
  if (from.serif === to.serif) return;
  if (from.serif) {
    spansIn(box)
      .filter(isSerif)
      .forEach((span) => {
        span.style.fontFamily = "";
        tidy(span);
      });
    return;
  }
  box.querySelectorAll("p").forEach((line) => {
    if (!line.textContent?.trim()) return;
    const wrap = line.ownerDocument.createElement("span");
    wrap.setAttribute("style", `font-family: ${SERIF}`);
    wrap.append(...Array.from(line.childNodes));
    line.append(wrap);
  });
};

/* ── 표 ── */

type TSpot = { cell: HTMLTableCellElement; row: number; col: number; rows: number };
const spotsOf = (table: HTMLTableElement): TSpot[] =>
  Array.from(table.rows).flatMap((line, row, all) => Array.from(line.cells, (cell, col) => ({ cell, row, col, rows: all.length })));

const backOf = ({ style }: HTMLElement) => hexOf(style.backgroundColor);
const isEdge = ({ style }: HTMLElement, [width, color, kind = "solid"]: NonNullable<TCellSpec["edge"]>) =>
  style.borderWidth === `${width}px` && style.borderStyle === kind && hexOf(style.borderColor) === color;
const edgeOf = ({ edge }: TCellSpec): NonNullable<TCellSpec["edge"]> | [number, string, string] => edge ?? [1, "transparent", "none"];
const fits = (cell: HTMLElement, spec: TCellSpec) =>
  backOf(cell) === spec.back && isEdge(cell, edgeOf(spec) as never) && cell.style.padding === `${spec.pad}px`;

/** 앞 스타일의 어떤 표인가. 절반 넘게 맞아야 우리 표로 본다 */
const kindOf = (spots: TSpot[], look: TLook): TTableKind | null => {
  const [best] = KINDS.map((kind) => ({
    kind,
    hits: spots.filter(({ cell, ...place }) => fits(cell, cellSpec(look, kind, place))).length,
  })).sort((a, b) => b.hits - a.hits);
  return best.hits * 2 > spots.length ? best.kind : null;
};

const dressTable = (html: string, change: TChange): string => {
  const { from, to } = change;
  const box = holder(html);
  const table = box.querySelector("table");
  const spots = table ? spotsOf(table) : [];
  const kind = kindOf(spots, from);
  if (!kind) return html;
  // 줄을 끼워 넣어 번갈아 칠한 차례가 어긋난 칸도 그 표의 색이면 바꾼다
  const known = new Set(spots.filter(({ row }) => row).map(({ cell, ...place }) => cellSpec(from, kind, place).back));
  spots.forEach(({ cell, ...place }) => {
    const [before, after] = [from, to].map((look) => cellSpec(look, kind, place));
    if (backOf(cell) === before.back || (place.row && known.has(backOf(cell)))) cell.style.backgroundColor = after.back;
    if (isEdge(cell, edgeOf(before) as never)) {
      const [width, color, line = "solid"] = edgeOf(after);
      Object.assign(cell.style, { borderWidth: `${width}px`, borderStyle: line, borderColor: color });
    }
    if (before.color)
      spansIn(cell)
        .filter((span) => hexOf(span.style.color) === before.color)
        .forEach((span) => paint(span, after.color));
    changeFont(cell, change);
  });
  return box.innerHTML;
};

/* ── 글 ── */

const sameRun = (span: HTMLElement, { color, size }: TRun) => hexOf(span.style.color) === color && span.style.fontSize === `${size}px`;

/** 정렬한 문단: 회신서의 제목·자르는 선·보내는 곳 */
const dressLine = (html: string, change: TChange): string => {
  const box = holder(html);
  const cut = (look: TLook) => ({ color: look.dim, size: 12 });
  const spans = spansIn(box);
  const isCut = spans.some((span) => sameRun(span, cut(change.from)));
  const [before, after] = [change.from, change.to].map(isCut ? cut : signWords);
  spans.filter((span) => sameRun(span, before)).forEach((span) => paint(span, after.color));
  if (!isCut) changeFont(box, change);
  return box.innerHTML;
};

const OPEN_SERIF = /^<span style="font-family: 'Noto Serif KR', serif;?">([\s\S]*)<\/span>$/;
const takeSerif = (text: string) => {
  const inner = OPEN_SERIF.exec(text)?.[1];
  // 글 가운데에서 끝나고 다시 열린 것이면 한 겹이 아니다
  if (inner !== undefined && !inner.includes("</span>")) return inner;
  return text.replace(/font-family: 'Noto Serif KR', serif;?/g, "").replace(/<span style="\s*">((?:(?!<\/?span)[\s\S])*)<\/span>/g, "$1");
};
const changeText = (text: string, { from, to }: TChange) =>
  from.serif === to.serif || !text.trim() ? text : from.serif ? takeSerif(text) : run("\0", { serif: true }).replace("\0", () => text);

const LIST = /^(\s*(?:[-*+]|\d+[.)])\s+(?:\[[ xX]\]\s+)?)(.*)$/;
const dressList = (block: string, change: TChange) =>
  block.replace(/^.*$/gm, (line) => {
    const [, mark, text] = LIST.exec(line) ?? [];
    return mark ? `${mark}${changeText(text, change)}` : line;
  });

/* ── 제목 ── */

const SPAN = /<span style="([^"]*)">([\s\S]*?)<\/span>/g;
const cssRun = (css: string, { color, size }: TRun) => hexOf(css).includes(`color: ${color}`) && css.includes(`font-size: ${size}px`);

const dressHeading = (block: string, { from, to }: TChange, order: number): string => {
  let rest = block.replace(/^### /, "");
  const marks = headingMark(from, order);
  marks.forEach((mark) => {
    const [whole, css] = /^<span style="([^"]*)">[^<]*<\/span>\s*/.exec(rest) ?? [];
    if (whole && cssRun(css, mark)) rest = rest.slice(whole.length);
  });
  const words = headingWords(from);
  let hit = false;
  const next = headingWords(to);
  const text = rest.replace(SPAN, (all, css: string, inner: string) => {
    if (!cssRun(css, words)) return all;
    hit = true;
    const bare = inner.replace(/^\*\*([\s\S]*)\*\*$/, "$1");
    return run("\0", { ...next, bold: false }).replace("\0", () => (next.bold ? `**${bare}**` : bare));
  });
  if (!hit) return block;
  // 표시도 편집기가 저장한 모양(마크다운)으로 적는다
  const mark = headingMark(to, order)
    .map(({ text: sign, bold, ...css }) => run(bold ? `\0` : sign, css).replace("\0", `**${sign}**`))
    .join("");
  return `### ${mark && `${mark} `}${text}`;
};

/* ── 머리 ── */

const PLAIN_HEAD = "table, colgroup, col, tbody, tr, td, p, span, strong";

/** 머리의 한 덩어리를 HTML로. 표가 없는 머리의 글 줄은 마크다운으로 저장된다. 머리에 있을 것이 아니면 null */
const headHtml = (block: string): string | null => {
  if (block === "---") return "";
  if (/^<(?:table|p)[ >]/.test(block)) return block;
  const text = block.replace(/\\([^\w\s])/g, (_all, char: string) => `&#${char.charCodeAt(0)};`);
  return /^<span[\s\S]*<\/span>$/.test(text) && !/\*\*|`|\]\(/.test(text) ? `<p>${text}</p>` : null;
};

/** 머리의 글(말머리·제목·사실들). 짜임이 달라졌거나 그림·링크를 넣은 머리면 null */
const readHead = (blocks: string[], look: TLook, { order, cells }: ReturnType<typeof headShapes>[number]) => {
  const parts = blocks.map(headHtml);
  if (parts.includes(null)) return null;
  const box = holder(parts.join(""));
  if (box.querySelectorAll("td").length !== cells || Array.from(box.querySelectorAll("*")).some((one) => !one.matches(PLAIN_HEAD)))
    return null;
  const lines = Array.from(box.querySelectorAll("p")).filter((line) => line.textContent?.trim());
  if (lines.length !== order.length) return null;
  const said = Object.fromEntries(order.map((name, i) => [name, lines[i].textContent as string])) as Partial<Record<(typeof order)[number], string>>;
  const inked = spansIn(lines[order.indexOf("title")]).some((span) => [look.on, look.deep, look.ink].includes(hexOf(span.style.color)));
  return inked ? { kicker: said.kicker ?? "", title: said.title ?? "", meta: said.meta ? [said.meta] : [] } : null;
};

/** 문서 맨 위의 몇 덩어리 안에서 머리를 찾는다. 로고를 머리 위에 붙인 문서도 있다 */
const HEAD_WITHIN = 4;

/** 앞 스타일(from)로 쓴 문서를 다음 스타일(to)로 */
export const dressDoc = (markdown: string, from: TLook, to: TLook): string => {
  const change = { from, to };
  const blocks = markdown.replace(/\s+$/, "").split(/\n{2,}/);
  const found = headShapes(from.frame)
    .flatMap((shape) => Array.from({ length: HEAD_WITHIN }, (_, at) => ({ at, shape })))
    .filter(({ at, shape }) => at + shape.size <= blocks.length)
    .map(({ at, shape }) => ({ at, size: shape.size, head: readHead(blocks.slice(at, at + shape.size), from, shape) }))
    .find(({ head }) => head);
  let order = 0;
  let fenced = false;
  return blocks
    .flatMap((block, i) => {
      if (found?.head && i >= found.at && i < found.at + found.size) return i === found.at ? drawHead(to, found.head) : [];
      const fences = block.match(/^\s*(?:```|~~~|\$\$)/gm)?.length ?? 0;
      const inside = fenced || fences > 0;
      if (fences % 2) fenced = !fenced;
      if (inside) return [block];
      if (block.startsWith("### ")) {
        order += 1;
        return [dressHeading(block, change, order)];
      }
      if (/^<table[\s\S]*<\/table>$/.test(block)) return [dressTable(block, change)];
      if (/^<p[ >][\s\S]*<\/p>$/.test(block)) return [dressLine(block, change)];
      if (LIST.test(block.split("\n")[0])) return [dressList(block, change)];
      // 표·인용·큰 제목·선·그림·끼워 넣은 것은 그대로 둔다
      if (/^(?:#|>|\||!\[|---|<(?!span|strong|em|u>|mark))/.test(block)) return [block];
      return [changeText(block, change)];
    })
    .join("\n\n");
};
