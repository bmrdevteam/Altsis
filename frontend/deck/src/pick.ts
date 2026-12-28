import type { GroupRenderNode, RenderNode, RenderSlide, RenderTextLayout, ShapeRenderNode, TableRenderNode } from "@genoffice/pptx-render";
import type { CellCoord } from "ieum/apps/slides/src/renderer/table-selection.ts";
import { readTyping } from "./typing";

export type TAlign = "left" | "center" | "right" | "justify";
export type TKind = "text" | "shape" | "line" | "picture" | "table" | "chart" | "group" | "other";
/** 도구 줄에 보일 고른 것의 모습. 값이 섞여 있으면 비운다. */
export type TPick = {
  kind: TKind;
  count: number;
  /** 글을 치고 있는가 */
  typing: boolean;
  bold: boolean;
  italic: boolean;
  underline: boolean;
  strike: boolean;
  font?: string;
  size?: number;
  color?: string;
  align?: TAlign;
  bullet: boolean;
  /** 글머리가 번호인가 */
  numbered: boolean;
  /** 고른 칸들을 합칠 수 있으면 merge, 합친 칸 하나면 split */
  merge?: "merge" | "split";
  fill?: string;
  stroke?: string;
};

const kindOf = (node: RenderNode): TKind => {
  if (node.type === "shape" || node.type === "text") return (node as { line?: unknown }).line ? "line" : node.type;
  return node.type === "picture" || node.type === "table" || node.type === "chart" || node.type === "group" ? node.type : "other";
};

/** 묶음 안에 들어가 있으면 그 안의 것까지 찾는다 */
export const findNode = (slide: RenderSlide | undefined, id: string, group: string | null = null): RenderNode | undefined => {
  const inside = group && (slide?.nodes.find(({ sourceId }) => sourceId === group) as GroupRenderNode | undefined);
  return (
    (inside ? inside.children.find(({ sourceId }) => sourceId === id) : undefined) ?? slide?.nodes.find(({ sourceId }) => sourceId === id)
  );
};

const layoutsOf = (node: RenderNode, cells: readonly CellCoord[] | null): RenderTextLayout[] => {
  if (node.type === "table") {
    return (node as TableRenderNode).cells
      .filter((cell) => !cells || cells.some(({ row, col }) => row === cell.row && col === cell.col))
      .flatMap(({ text }) => text ?? []);
  }
  return (node as ShapeRenderNode).text ? [(node as ShapeRenderNode).text!] : [];
};

const mergeOf = (node: RenderNode | undefined, cells: readonly CellCoord[] | null): TPick["merge"] => {
  if (node?.type !== "table" || !cells?.length) return undefined;
  const picked = (node as TableRenderNode).cells.filter(({ row, col }) => cells.some((cell) => cell.row === row && cell.col === col));
  const merged = picked.filter(({ gridSpan = 1, rowSpan = 1 }) => gridSpan > 1 || rowSpan > 1);
  if (picked.length === 1) return merged.length ? "split" : undefined;
  const isLine = picked.every(({ row }) => row === picked[0]!.row) || picked.every(({ col }) => col === picked[0]!.col);
  return isLine && !merged.length ? "merge" : undefined;
};

const same = <T>(values: T[]): T | undefined => (values.length && values.every((value) => value === values[0]) ? values[0] : undefined);

export const pickOf = (nodes: RenderNode[], cells: readonly CellCoord[] | null, scale: number, typing: boolean): TPick | null => {
  if (!nodes.length) return null;
  const layouts = nodes.flatMap((node) => layoutsOf(node, cells));
  const lines = layouts.flatMap((layout) => layout.lines);
  const letters = lines.flatMap((line) => line.runs).filter((run) => !run.isBullet);
  const written = letters.filter((run) => run.text.trim());
  // 빈 자리는 글 없이 모양만 있다(fillPrompts). 쓰면 나올 모양을 보인다.
  const runs = written.length ? written : letters;
  const shapes = nodes as ShapeRenderNode[];
  const every = (name: "bold" | "italic" | "underline" | "strike") => runs.length > 0 && runs.every((run) => run[name]);
  const bullets = lines.flatMap((line) => line.runs).filter((run) => run.isBullet);
  return {
    kind: same(nodes.map(kindOf)) ?? "other",
    count: nodes.length,
    typing,
    bold: every("bold"),
    italic: every("italic"),
    underline: every("underline"),
    strike: every("strike"),
    font: same(runs.map((run) => run.srcFontFamily ?? run.fontFamily)),
    size: same(runs.map((run) => Math.round(((run.fontSizePx * 72) / 96 / scale / (layouts[0]?.fontScale ?? 1)) * 10) / 10)),
    color: same(runs.map((run) => run.color)),
    align: same(lines.map((line) => line.align)) as TAlign | undefined,
    bullet: bullets.length > 0,
    numbered: bullets.some((run) => !!run.numType),
    // 치는 동안에는 아직 파일에 넣지 않은 글 칸이 맞다
    ...(typing && readTyping()),
    merge: mergeOf(nodes[0], cells),
    fill: same(shapes.map((node) => (node.fill?.kind === "solid" ? node.fill.color : ""))) || undefined,
    stroke: same(shapes.map((node) => node.stroke?.color ?? "")) || undefined,
  };
};
