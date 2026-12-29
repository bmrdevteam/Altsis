import { copyElementData, openPptx } from "@genoffice/pptx-engine";
import { buildPagePptx } from "ieum/packages/pipelines/src/slides/page-spec.ts";
import { specOf } from "../draft/build";
import type { TClip } from "../session";
import type { TDress, TRepaint } from "./types";

/** 놓을 준비가 된 쪽 */
export type TReadyDress = Omit<TDress, "redraw"> & { redraw?: { drop: string[]; items: TClip } };

/** 다시 그린 쪽들을 발표에 붙일 수 있게 만든다. 하나라도 만들지 못하면 멈춘다(반만 바뀐 발표를 남기지 않는다). */
export const readyDress = (pages: readonly TDress[]): Promise<TReadyDress[]> =>
  Promise.all(
    pages.map(async ({ redraw, ...page }) => {
      if (!redraw) return page;
      const spec = specOf({ elements: redraw.elements });
      if (!spec || spec.elements.length !== redraw.elements.length) throw new Error("DECK_DRESS");
      const { bytes } = await buildPagePptx(spec, { fetchImage: async () => null });
      const opened = await openPptx(bytes);
      const [slide] = opened.deck.slides;
      return { ...page, redraw: { drop: redraw.drop, items: slide!.elements.map((element) => copyElementData(opened, slide!, element)) } };
    }),
  );

const RUN_STYLE = /<a:(rPr|endParaRPr|defRPr)\b[^>]*?(?:\/>|>[^]*?<\/a:\1>)|<a:buClr>[^]*?<\/a:buClr>/g;
const recolor = (xml: string, colors: Record<string, string>) =>
  xml.replace(/(<a:srgbClr val=")([0-9a-f]{6})(")/gi, (whole, open: string, color: string, close: string) => {
    const next = colors[`#${color.toLowerCase()}`];
    return next ? `${open}${next.slice(1).toUpperCase()}${close}` : whole;
  });

/** 요소에 적힌 색과 글꼴을 바꾼다. 글자의 색과 바탕·줄의 색은 따로 본다. */
export const repaintXml = (xml: string, { ink, fill, font }: TRepaint): string => {
  let from = 0;
  let painted = "";
  for (const found of xml.matchAll(RUN_STYLE)) {
    const words = recolor(found[0], ink).replace(/( typeface=")([^"]*)(")/g, (whole, open: string, name: string, close: string) =>
      font[name] ? `${open}${font[name]}${close}` : whole,
    );
    painted += recolor(xml.slice(from, found.index), fill) + words;
    from = found.index + found[0].length;
  }
  return painted + recolor(xml.slice(from), fill);
};
