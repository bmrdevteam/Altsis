import type { Slide, SlideElement, TableElement, TextElement } from "@genoffice/pptx-engine";
import type { TWornCell, TWornLine, TWornPage, TWornPart, TWornRun } from "./types";

type TBody = NonNullable<TextElement["text"]>;
type TRun = TBody["paragraphs"][number]["runs"][number];
type TFill = TextElement["fill"];

const hex = (color?: string) => /^#[0-9a-f]{6}$/i.exec(color ?? "")?.[0].toLowerCase();
const solid = (fill: TFill) => (fill?.type === "solid" ? hex(fill.color) : undefined);

const isSpecial = (run: TRun) =>
  !!(
    run.rawXml ||
    run.underline ||
    run.strike ||
    run.hyperlink ||
    run.highlight ||
    run.field ||
    run.baseline ||
    run.gradient ||
    run.outline ||
    run.shadow ||
    run.glow
  );

const runOf = ({ text, fontSize, color, bold, italic, eaFont, latinFont, fontFamily }: TRun): TWornRun => ({
  text,
  size: fontSize,
  color: hex(color),
  bold: !!bold,
  italic: !!italic,
  font: eaFont ?? latinFont ?? fontFamily,
});
const linesOf = (body?: TBody): TWornLine[] =>
  (body?.paragraphs ?? []).map(({ runs, align = "left", bullet }) => ({
    align,
    bullet: !!bullet && bullet.type !== "none",
    runs: runs.filter(({ paraMark }) => !paraMark).map(runOf),
  }));
const bodySpecial = (body?: TBody) => (body?.paragraphs ?? []).some(({ runs }) => runs.some(isSpecial));

const readPart = (element: SlideElement, px: (emu: number) => number): TWornPart => {
  const { offset, rot, flipH, flipV } = element.transform;
  const base = { id: element.id, x: px(offset.x), y: px(offset.y), w: px(offset.cx), h: px(offset.cy) };
  const turned = !!(rot || flipH || flipV);
  if (element.type === "table") {
    const { rows, colWidths } = element as TableElement;
    const cells = rows.map((row) => row.map(({ text, fill }): TWornCell => ({ lines: linesOf(text), fill: solid(fill) })));
    const merged = rows.flat().some(({ merged: inside, gridSpan = 1, rowSpan = 1 }) => inside || gridSpan > 1 || rowSpan > 1);
    return {
      ...base,
      kind: "table",
      rows: cells,
      columns: colWidths.map(px),
      special: turned || merged || rows.flat().some(({ text }) => bodySpecial(text)),
    };
  }
  if (element.type !== "text" && element.type !== "shape") return { ...base, kind: "other" };
  const { text, fill } = element as TextElement;
  const lines = linesOf(text);
  const said = lines.some(({ runs }) => runs.some((run) => run.text.trim()));
  return {
    ...base,
    kind: element.type,
    fill: solid(fill),
    ...((said || element.type === "text") && { lines }),
    special: turned || bodySpecial(text),
  };
};

/** 갈아입히기 전에 쪽의 모습을 읽는다. 아래에 깔린 것부터 */
export const readWorn = ({ elements, background }: Slide, px: (emu: number) => number): TWornPage => ({
  bg: solid(background),
  parts: elements.map((element) => readPart(element, px)),
});
