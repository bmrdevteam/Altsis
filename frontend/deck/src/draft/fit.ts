import { layoutText, makeViewport, type FontMetricsProvider } from "@genoffice/pptx-render";
import type { SpecParagraph } from "ieum/packages/pipelines/src/slides/page-spec.ts";
import { canvasMetrics } from "../metrics";

/** 학교 컴퓨터의 파워포인트에 늘 있는 글꼴 */
export const FONT = "맑은 고딕";
export const PAGE = { width: 1280, height: 720 };
const SIZE = { cx: 12192000, cy: 6858000 };
/** 글꼴이 다른 컴퓨터에서 열어도 넘치지 않게 두는 너비의 여유 */
const ROOM = 1.05;
const STEP_PT = 2;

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
