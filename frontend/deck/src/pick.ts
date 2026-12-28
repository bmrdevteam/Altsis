import type { GroupRenderNode, RenderNode, RenderSlide, RenderTextLayout, ShapeRenderNode, TableRenderNode } from "@genoffice/pptx-render";
import { selectionRunFormat } from "ieum/apps/slides/src/renderer/TextEditOverlay.tsx";
import type { CellCoord } from "ieum/apps/slides/src/renderer/table-selection.ts";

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
  const runs = lines.flatMap((line) => line.runs).filter((run) => !run.isBullet && run.text.trim());
  const shapes = nodes as ShapeRenderNode[];
  const live = typing ? selectionRunFormat() : null;
  const state = (command: string) => typing && document.queryCommandState(command);
  return {
    kind: same(nodes.map(kindOf)) ?? "other",
    count: nodes.length,
    typing,
    bold: typing ? state("bold") : runs.length > 0 && runs.every((run) => run.bold),
    italic: typing ? state("italic") : runs.length > 0 && runs.every((run) => run.italic),
    underline: typing ? state("underline") : runs.length > 0 && runs.every((run) => run.underline),
    strike: typing ? state("strikeThrough") : runs.length > 0 && runs.every((run) => run.strike),
    font: live?.fontFamily ?? same(runs.map((run) => run.srcFontFamily ?? run.fontFamily)),
    size:
      live?.fontSizePt ??
      same(runs.map((run) => Math.round(((run.fontSizePx * 72) / 96 / scale / (layouts[0]?.fontScale ?? 1)) * 10) / 10)),
    color: live?.color ?? same(runs.map((run) => run.color)),
    align: typing
      ? (["left", "center", "right"] as const).find((_, index) => state(["justifyLeft", "justifyCenter", "justifyRight"][index]!))
      : (same(lines.map((line) => line.align)) as TAlign | undefined),
    bullet: lines.length > 0 && lines.some((line) => line.runs.some((run) => run.isBullet)),
    numbered: lines.some((line) => line.runs.some((run) => run.isBullet && /\d|\w[.)]$/.test(run.text.trim()))),
    merge: mergeOf(nodes[0], cells),
    fill: same(shapes.map((node) => (node.fill?.kind === "solid" ? node.fill.color : ""))) || undefined,
    stroke: same(shapes.map((node) => node.stroke?.color ?? "")) || undefined,
  };
};
