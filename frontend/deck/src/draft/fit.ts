import { layoutText, makeViewport, type FontMetricsProvider } from "@genoffice/pptx-render";
import type { SpecParagraph } from "ieum/packages/pipelines/src/slides/page-spec.ts";
import { canvasMetrics } from "../metrics";

/** 학교 컴퓨터의 파워포인트에 늘 있는 글꼴 */
export const FONT = "맑은 고딕";
type TElement = Record<string, unknown>;
type TWords = TElement & { w: number; h: number; paragraphs: SpecParagraph[] };
type TGrid = TElement & {
  h: number;
  colWidths: number[];
  padX?: number;
  sizePt: number;
  header?: { sizePt?: number };
  rows: (string | { text: string })[][];
};
export const PAGE = { width: 1280, height: 720 };
const SIZE = { cx: 12192000, cy: 6858000 };
/** 글꼴이 다른 컴퓨터에서 열어도 넘치지 않게 두는 너비의 여유 */
const ROOM = 1.05;
const STEP_PT = 2;
/** 앱이 그린 쪽의 글을 줄이는 끝(pt). 멀리서도 읽히는 크기 */
const SMALLEST_PT = 15;
/** 표의 칸 위아래에 엔진이 두는 여백 */
const CELL_PAD = 12;

let shared: FontMetricsProvider | undefined;
/** 화면에서 재는 것보다 조금 넓게 잡은 글자 너비 */
export const roomyMetrics = (): FontMetricsProvider => {
  if (shared) return shared;
  const real = canvasMetrics();
  shared = { metrics: (style) => real.metrics(style), measure: (text, style) => real.measure(text, style) * ROOM };
  return shared;
};

type TBox = { w: number; h: number };
const heightOf = (paragraphs: SpecParagraph[], { w, h }: TBox) =>
  layoutText({
    body: {
      insets: { l: 0, t: 0, r: 0, b: 0 },
      wrap: true,
      paragraphs: paragraphs.map(({ runs, lineSpacingPct, spaceAfterPt, bullet }) => ({
        runs: runs.map(({ text, sizePt, bold }) => ({ text, fontSize: sizePt, bold, fontFamily: FONT, latinFont: FONT, eaFont: FONT })),
        ...(lineSpacingPct && { lineHeight: lineSpacingPct }),
        ...(spaceAfterPt && { spaceAfter: spaceAfterPt }),
        ...(bullet && { bullet: { type: "char" as const, char: "•" }, marL: 228600, indent: -228600 }),
      })),
    },
    boxWidthPx: w,
    boxHeightPx: h,
    metrics: roomyMetrics(),
    vp: makeViewport(SIZE, PAGE.width),
  }).contentHeight;

/** 칸에 들어가는 가장 큰 글자 크기로 쓴다. 가장 작은 크기로도 넘치면 그 크기로 둔다. */
export const fitParagraphs = (write: (sizePt: number) => SpecParagraph[], box: TBox, [max, min]: readonly [number, number]): SpecParagraph[] => {
  let size = max;
  while (size > min && heightOf(write(size), box) > box.h) size -= STEP_PT;
  return write(Math.max(size, min));
};

const isWords = (element: TElement): element is TWords => element.type === "text";
const isGrid = (element: TElement): element is TGrid => element.type === "table";
const smaller = (sizePt: number, by: number) => (sizePt - by < SMALLEST_PT ? Math.min(sizePt, SMALLEST_PT) : sizePt - by);
const shrunk = (paragraphs: SpecParagraph[], by: number): SpecParagraph[] =>
  paragraphs.map((line) => ({ ...line, runs: line.runs.map((run) => ({ ...run, sizePt: smaller(run.sizePt!, by) })) }));
const sizeOf = ({ paragraphs }: TWords) => paragraphs[0]!.runs[0]!.sizePt!;
/** 나란히 놓인 같은 구실의 글. 하나만 작아지면 들쭉날쭉해 함께 줄인다 */
const kindOf = (element: TWords) => [sizeOf(element), !!element.paragraphs[0]!.runs[0]!.bold, Math.round(element.w)].join();

const gridHeight = ({ rows, colWidths, padX = 0 }: TGrid, sizePt: number) =>
  rows.reduce(
    (sum, row) =>
      sum +
      CELL_PAD +
      Math.max(
        ...row.map((cell, c) =>
          heightOf([{ runs: [{ text: typeof cell === "string" ? cell : cell.text, sizePt }] }], { w: colWidths[c]! - padX * 2, h: 0 }),
        ),
      ),
    0,
  );
const fitGrid = (grid: TGrid): TGrid => {
  let by = 0;
  while (smaller(grid.sizePt, by) > SMALLEST_PT && gridHeight(grid, smaller(grid.sizePt, by)) > grid.h) by += 1;
  if (!by) return grid;
  return { ...grid, sizePt: smaller(grid.sizePt, by), ...(grid.header?.sizePt && { header: { ...grid.header, sizePt: smaller(grid.header.sizePt, by) } }) };
};

/** 앱이 그린 쪽의 글이 칸에 들어가게 글자를 줄인다. 가장 작은 크기로도 넘치면 그 크기로 둔다(build.ts가 쪽을 나눈다). */
export const fitElements = (elements: TElement[]): TElement[] => {
  const cuts = new Map<string, number>();
  elements.filter(isWords).forEach((element) => {
    let by = 0;
    while (smaller(sizeOf(element), by) > SMALLEST_PT && heightOf(shrunk(element.paragraphs, by), element) > element.h) by += STEP_PT;
    cuts.set(kindOf(element), Math.max(by, cuts.get(kindOf(element)) ?? 0));
  });
  return elements.map((element) => {
    if (isGrid(element)) return fitGrid(element);
    const by = isWords(element) ? cuts.get(kindOf(element))! : 0;
    return by ? { ...element, paragraphs: shrunk((element as TWords).paragraphs, by) } : element;
  });
};
