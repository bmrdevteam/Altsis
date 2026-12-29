import type { GroupElement, PictureElement, Slide, SlideElement, TableElement, TextElement } from "@genoffice/pptx-engine";
import type { GroupRenderNode, RenderNode, RenderSlide } from "@genoffice/pptx-render";
import { pickOf } from "../pick";
import type { TDeckViewItem, TDeckViewPage } from "./types";

type TParagraphs = NonNullable<TextElement["text"]>["paragraphs"];
type TRuns = TParagraphs[number]["runs"];

const clean = (value: string) => value.replace(/\s+/g, " ").trim();
export const plainOf = (runs: TRuns) => clean(runs.map(({ text }) => text ?? "").join(""));
/** 문단 하나를 한 줄로. 굵은 글이 섞여 있으면 그 자리를 **로 감싼다(고친 글도 같은 꼴로 돌아온다). */
export const lineOf = (runs: TRuns): string => {
  const said = runs.filter(({ text }) => text?.trim());
  if (said.every(({ bold }) => !!bold === !!said[0]!.bold)) return plainOf(runs);
  const marked = runs.map(({ text = "", bold }) => (bold && text.trim() ? text.replace(/^(\s*)([^]*?)(\s*)$/, "$1**$2**$3") : text));
  return clean(marked.join("").replace(/\*{4}/g, ""));
};
export const linesOf = (element: SlideElement): string[] => ((element as TextElement).text?.paragraphs ?? []).map(({ runs }) => lineOf(runs));
/** 표의 칸마다 쓰인 글 */
export const cellsOf = ({ rows }: TableElement): string[][] =>
  rows.map((row) => row.map(({ text }) => (text?.paragraphs ?? []).map(({ runs }) => plainOf(runs)).filter(Boolean).join(" ")));

const readItem = (element: SlideElement, node: RenderNode, scale: number, at: { x: number; y: number; group?: string }): TDeckViewItem => {
  const { x, y, w, h } = node.box;
  const base = { id: element.id, ...(at.group && { group: at.group }), box: [at.x + x, at.y + y, w, h].map(Math.round) as TDeckViewItem["box"] };
  if (element.type === "table") return { ...base, kind: "table", rows: cellsOf(element as TableElement) };
  if (element.type === "picture") return { ...base, kind: (element as PictureElement).media ? "other" : "picture" };
  if (element.type !== "text" && element.type !== "shape") return { ...base, kind: "other" };
  const look = pickOf([node], null, scale, false);
  const lines = linesOf(element);
  const said = lines.some(Boolean);
  return {
    ...base,
    kind: said || element.type === "text" || element.placeholder ? "text" : "shape",
    ...((said || element.placeholder) && { lines: said ? lines : [] }),
    ...(said && look?.size && { size: look.size }),
    ...(said && look?.color && { color: look.color.toLowerCase() }),
    ...(look?.fill && { fill: look.fill.toLowerCase() }),
  };
};

/** 쪽 하나를 Alter가 읽을 모습으로. 위에 있는 것부터 놓는다. 묶음은 풀어서 그 안의 것을 적는다. */
export const readPage = (slide: Slide, drawn: RenderSlide): TDeckViewPage => {
  const items = slide.elements.flatMap((element): TDeckViewItem[] => {
    const node = drawn.nodes.find(({ sourceId }) => sourceId === element.id);
    if (!node) return [];
    if (element.type !== "group") return [readItem(element, node, drawn.scale, { x: 0, y: 0 })];
    return (element as GroupElement).children.flatMap((child) => {
      const inner = (node as GroupRenderNode).children?.find(({ sourceId }) => sourceId === child.id);
      return inner ? [readItem(child, inner, drawn.scale, { x: node.box.x, y: node.box.y, group: element.id })] : [];
    });
  });
  const { background } = drawn;
  return {
    id: slide.path,
    ...(background?.kind === "solid" && { bg: background.color.toLowerCase() }),
    items: items.sort((a, b) => a.box[1] - b.box[1] || a.box[0] - b.box[0]),
  };
};

/** 글도 그림도 표도 없는가 */
export const isBlankPage = ({ items }: TDeckViewPage) => items.every(({ kind, lines }) => kind === "shape" || (kind === "text" && !lines?.some(Boolean)));
