import { HeuristicMetrics, type FontMetricsProvider, type RunStyle } from "@genoffice/pptx-render";
import { displayFontFamily } from "ieum/apps/slides/src/renderer/konva-adapter.ts";

const MEASURE_PX = 100;
const MAX_WIDTHS = 20000;

/**
 * 글자 너비와 줄 높이. 그리는 글꼴과 똑같은 글꼴로 캔버스에 재므로 줄바꿈과 그림이 어긋나지 않는다.
 * 캔버스가 없는 곳(시험)에서는 어림값을 쓴다.
 */
export const canvasMetrics = (): FontMetricsProvider => {
  const context = typeof document === "undefined" ? null : document.createElement("canvas").getContext("2d");
  if (!context?.measureText) return new HeuristicMetrics();
  if ("fontKerning" in context) context.fontKerning = "normal";
  const widths = new Map<string, number>();
  const lines = new Map<string, { ascent: number; descent: number }>();
  const fontOf = (style: RunStyle) =>
    `${style.italic ? "italic " : ""}${style.bold ? "bold " : ""}${MEASURE_PX}px ${displayFontFamily(style.fontFamily)}`;
  document.fonts?.addEventListener?.("loadingdone", () => {
    widths.clear();
    lines.clear();
  });

  return {
    metrics: (style) => {
      const font = fontOf(style);
      let line = lines.get(font);
      if (!line) {
        context.font = font;
        const box = context.measureText("가Ag");
        line = { ascent: box.fontBoundingBoxAscent / MEASURE_PX, descent: box.fontBoundingBoxDescent / MEASURE_PX };
        lines.set(font, line);
      }
      const ascent = line.ascent * style.fontSizePx;
      const descent = line.descent * style.fontSizePx;
      return { ascent, descent, lineHeight: ascent + descent };
    },
    measure: (text, style) => {
      const font = fontOf(style);
      const key = `${font}|${text}`;
      let width = widths.get(key);
      if (width === undefined) {
        context.font = font;
        width = context.measureText(text).width / MEASURE_PX;
        if (widths.size > MAX_WIDTHS) widths.clear();
        widths.set(key, width);
      }
      return width * style.fontSizePx;
    },
  };
};
