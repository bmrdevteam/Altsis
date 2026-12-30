/**
 * 이미 만든 발표의 스타일을 갈아입힌다.
 * 견본이 그린 그대로인 쪽은 내용을 읽어 다음 스타일의 짜임으로 다시 그리고, 사용자가 자리를 옮기거나 더 꾸민 쪽은 색과 글꼴만 바꾼다.
 * 사용자가 고른 색·크기·굵기처럼 앞 스타일의 값과 다른 것은 그대로 옮긴다.
 */
import type { TDress, TRepaint, TWornDeck, TWornLine, TWornPage, TWornPart, TWornRun } from "components/deck/deckBundle";
import { contrastRatio } from "utils/themeGenerator";
import type { TDeckLook } from "../deckLooks";
import { drawPage } from "./deck";
import { SANS, SERIF } from "./deckKit";
import { drawShell, placed, readDeckPage, tokenIn, TPlaced, TReadPage, TSpecLine, TSpecRun, TSpecTable, TSpecWords } from "./deckRead";

type TChange = { from: TDeckLook; to: TDeckLook };
type TColors = Record<string, string>;

/** 이보다 흐리면 글이 읽히지 않는다 */
const READABLE = 3;
/** 이 크기(pt)부터는 제목으로 보고 명조를 입힌다 */
const TITLE_SIZE = 24;
const WHITE = "#ffffff";
/** 어두운 스타일의 글자색은 모두 밝아서, 밝은 면에 놓인 글에 쓴다 */
const BLACK = "#1a1a1a";

/** 앞의 것이 먼저다(한 색이 여러 뜻으로 쓰인 스타일이 있다) */
const pair = (...pairs: [string, string][]): TColors => Object.fromEntries([...pairs].reverse().filter(([a]) => a !== WHITE));
const artOf = ({ from, to }: TChange): [string, string][] => from.art.map((color, i) => [color, to.art[i]]);
const inkOf = (change: TChange): TColors => {
  const { from, to } = change;
  return {
    ...pair(
      [from.ink, to.ink],
      [from.dim, to.dim],
      [from.main, to.main],
      [from.deep, to.deep],
      [from.spark, to.spark],
      [from.onDim, to.onDim],
      ...artOf(change),
    ),
    [from.on]: from.on === from.ink ? to.ink : to.on,
  };
};
const fillOf = (change: TChange): TColors => {
  const { from, to } = change;
  return pair(
    [from.deep, to.deep],
    [from.main, to.main],
    [from.spark, to.spark],
    [from.soft, to.soft],
    [from.line, to.line],
    [from.cover, to.cover],
    ...artOf(change),
    [from.ink, to.ink],
    [from.paper, to.paper],
  );
};

/* ── 색만 바꾸기 ── */

/** 바탕을 칠한 면. 아래에 깔린 것부터 */
type TLayer = Pick<TWornPart, "x" | "y" | "w" | "h"> & { fill?: unknown };
const backOf = (part: TWornPart, layers: TLayer[], bg: string): string => {
  const [cx, cy] = [part.x + part.w / 2, part.y + part.h / 2];
  const under = layers.filter(({ x, y, w, h, fill }) => typeof fill === "string" && cx >= x && cx <= x + w && cy >= y && cy <= y + h);
  return under.length ? (under[under.length - 1].fill as string) : bg;
};
const runsOf = ({ lines = [], rows = [] }: TWornPart): TWornRun[] =>
  [...lines, ...rows.flat().flatMap((cell) => cell.lines)].flatMap(({ runs }) => runs);

/** 놓인 바탕에서 읽히는 색으로 */
const legible = (ink: string, back: string, { to }: TChange) => {
  if (contrastRatio(ink, back) >= READABLE) return ink;
  const best = [to.ink, to.on, WHITE].reduce((one, color) => (contrastRatio(color, back) > contrastRatio(one, back) ? color : one));
  return contrastRatio(best, back) >= READABLE ? best : BLACK;
};

const repaintOf = (part: TWornPart, back: string, change: TChange): TRepaint => {
  const { from, to } = change;
  const [inks, fill] = [inkOf(change), fillOf(change)];
  // 표는 칸마다 바탕이 달라 색만 옮긴다
  const ink =
    part.kind === "table" ? inks : Object.fromEntries(Object.entries(inks).map(([color, next]) => [color, legible(next, back, change)]));
  const isTitle = runsOf(part).some(({ size = 0 }) => size >= TITLE_SIZE);
  const font: TColors = from.serif === to.serif ? {} : from.serif ? { [SERIF]: SANS } : isTitle ? { [SANS]: SERIF } : {};
  return { id: part.id, ink, fill, font };
};

/* ── 다시 그리기 ── */

/** 쓴 글을 새 자리의 모양으로 옮긴다. was는 앞 스타일이 그 자리에 정한 값들 */
const carryRun = (run: TWornRun, was: TSpecRun, sizes: number[], next: TSpecRun, inks: TColors) => ({
  ...next,
  text: run.text,
  sizePt:
    !run.size || sizes.some((size) => Math.abs(size - run.size!) < 0.1) ? next.sizePt : Math.round((run.size / was.sizePt) * next.sizePt),
  color: !run.color || run.color === was.color ? next.color : (inks[run.color] ?? run.color),
  bold: !!run.bold === !!was.bold ? !!next.bold : !!run.bold,
  ...(run.italic && { italic: true }),
  font: !run.font || run.font === was.font ? next.font : run.font,
});
const carryLines = (lines: TWornLine[], was: TSpecLine, sizes: number[], next: TSpecLine, inks: TColors) =>
  lines.map(({ align, bullet, runs }) => ({
    ...next,
    align: align === was.align ? next.align : align,
    ...(bullet !== !!was.bullet && { bullet }),
    runs: runs.length ? runs.map((run) => carryRun(run, was.runs[0], sizes, next.runs[0], inks)) : [{ ...next.runs[0], text: "" }],
  }));

const cellStyle = ({ rows, header, sizePt, font, color }: TSpecTable, r: number, c: number): TSpecLine => {
  const cell = rows[r][c];
  const base = {
    sizePt,
    font,
    color,
    ...(!r && {
      sizePt: header.sizePt,
      color: header.color,
      bold: header.bold,
    }),
  };
  return {
    align: "left",
    runs: [{ ...base, ...(typeof cell === "string" ? { text: cell } : cell) }],
  };
};
const carryTable = (part: TWornPart, was: TSpecTable, next: TSpecTable, inks: TColors) => {
  const total = part.columns!.reduce((sum, width) => sum + width, 0);
  const resized = part.columns!.some((width, i) => Math.abs(width / total - was.colWidths[i] / was.w) > 0.01);
  return {
    ...next,
    ...(resized && {
      colWidths: part.columns!.map((width) => (width / total) * next.w),
    }),
    rows: part.rows!.map((row, r) =>
      row.map(({ lines, fill }, c) => {
        const [old, fresh] = [cellStyle(was, r, c), cellStyle(next, r, c)];
        return {
          paragraphs: carryLines(lines, old, [old.runs[0].sizePt], fresh, inks),
          ...(fill && fill !== (r ? WHITE : was.header.fill) && { fill }),
        };
      }),
    ),
  };
};

const redraw = ({ content, shell, index, parts }: TReadPage, change: TChange) => {
  const { from, to } = change;
  const inks = inkOf(change);
  const [oldShell, newShell] = [drawShell(shell, from), drawShell(shell, to)].map(placed);
  const [old, next] = [drawPage(content, from, index), drawPage(content, to, index)].map(placed);
  const spots = new Map<string | null, number>(oldShell.map((spec, i) => [tokenIn(spec), i]));
  const elements = next.map((spec, i): TPlaced => {
    if (spec.type === "table") {
      const at = old.findIndex(({ type }) => type === "table");
      return carryTable(parts[at], old[at] as TSpecTable, spec as TSpecTable, inks) as unknown as TPlaced;
    }
    const at = spec.type === "text" ? spots.get(tokenIn(newShell[i]) ?? "") : undefined;
    if (at === undefined) return spec;
    const was = (old[at] as TSpecWords).paragraphs[0];
    const sizes = [was, (oldShell[at] as TSpecWords).paragraphs[0]].map(({ runs }) => runs[0].sizePt);
    return {
      ...spec,
      paragraphs: carryLines(parts[at].lines ?? [], was, sizes, (spec as TSpecWords).paragraphs[0], inks) as TSpecLine[],
    };
  });
  return {
    bg: drawPage(shell, to, index).background,
    drop: parts.map(({ id }) => id),
    elements,
  };
};

const dressPage = (page: TWornPage, at: number, redrawable: boolean, change: TChange): TDress => {
  const read = redrawable ? readDeckPage(page, change.from, at) : null;
  const drawn = read && redraw(read, change);
  const fills = fillOf(change);
  // 종이와, 옅은 면을 바탕에 깐 쪽(백자)은 다음 스타일의 종이 색으로
  const backs: TColors = { ...fills, [change.from.soft]: change.to.paper, [change.from.paper]: change.to.paper };
  const bg = drawn?.bg ?? (page.bg && (backs[page.bg] ?? page.bg)) ?? WHITE;
  const own = page.parts.filter((part) => !read?.parts.includes(part));
  const layers: TLayer[] = [
    ...(drawn?.elements ?? []),
    ...own.map((part) => ({
      ...part,
      fill: part.fill && (fills[part.fill] ?? part.fill),
    })),
  ];
  const upTo = (part: TWornPart) => layers.slice(0, layers.length - own.length + own.indexOf(part) + 1);
  return {
    page: at,
    ...((drawn || page.bg) && bg !== page.bg && { bg }),
    repaint: own.filter(({ kind }) => kind !== "other").map((part) => repaintOf(part, backOf(part, upTo(part), bg), change)),
    ...(drawn && { redraw: { drop: drawn.drop, elements: drawn.elements } }),
  };
};

export const dressDeck = ({ redrawable, pages }: TWornDeck, from: TDeckLook, to: TDeckLook): TDress[] =>
  pages.map((page, at) => dressPage(page, at, redrawable, { from, to }));
