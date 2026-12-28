import {
  materializeSlide,
  type OpenedPptx,
  type Paragraph,
  type Slide,
  type SlideElement,
  type TableElement,
  type TextElement,
} from "@genoffice/pptx-engine";
import { DEFAULT_FONT_SIZE_PT } from "@genoffice/pptx-ops/font-size";
import type { RenderSlide, RenderTextLayout, ShapeRenderNode, TableRenderNode } from "@genoffice/pptx-render";
import { isPromptPlaceholder } from "ieum/apps/slides/src/renderer/text-hit-area.ts";

/** 표의 칸 하나 */
export type TCellAt = { row: number; col: number };

/** 빈칸이 아니어야 엔진이 글머리까지 놓고, 한글이어야 한글 글꼴을 준다 */
const PROBE = "가";
const PARAGRAPH = /<a:p\/>|<a:p>(<a:pPr\b[^>]*\/>|<a:pPr\b[^]*?<\/a:pPr>)?([^]*?)<\/a:p>/g;
const RUN_LOOK = /<a:(rPr|endParaRPr)\b(?:[^>]*\/>|[^]*?<\/a:\1>)/;

/** 비어 있는 문단마다 글자 하나를 넣는다. 문단에 적어 둔 글자 모양이 있으면 그 모양으로 */
const withProbe = (xml: string) =>
  xml.replace(PARAGRAPH, (whole, format: string = "", inside: string = "") => {
    if (/<a:t>[^<]|<a:(?:fld|br)\b/.test(inside)) return whole;
    const look = RUN_LOOK.exec(inside)?.[0].replace(/endParaRPr/g, "rPr") ?? "<a:rPr/>";
    return `<a:p>${format}<a:r>${look}<a:t>${PROBE}</a:t></a:r></a:p>`;
  });

/**
 * 비어 있는 글 칸이 물려받은 모양을 읽는다. 엔진은 글이 있어야 짜임과 표 스타일의 모양을 풀어 주므로,
 * 글자 하나를 넣은 사본을 읽는다. 사본의 요소는 순서가 원본과 같다. 읽지 못하면 null
 */
const readProbed = (opened: OpenedPptx, slide: Slide, ids: ReadonlySet<string>): Slide | null => {
  const probe = structuredClone(slide);
  probe.elements.forEach((element) => {
    if (ids.has(element.id)) element.anchor.originalXml = withProbe(element.anchor.originalXml);
  });
  probe.structureDirty = true;
  const { entries } = opened.archive;
  const kept = entries.get(slide.path);
  const parsed = materializeSlide({ ...opened, deck: { ...opened.deck, slides: [probe] } }, 0);
  if (kept) entries.set(slide.path, kept);
  return parsed?.elements.length === slide.elements.length ? parsed : null;
};

/** 글자 모양과 자리만 남기고 글을 비운다 */
const emptied = (text: RenderTextLayout, bullets: boolean): RenderTextLayout => ({
  ...text,
  lines: text.lines.map((line) => ({
    ...line,
    runs: line.runs.filter(({ isBullet }) => bullets || !isBullet).map((run) => (run.isBullet ? run : { ...run, text: "", widthPx: 0 })),
  })),
});

/** 비어 있는 글 칸 하나를 열 때의 모습. 글머리까지 있다. */
export const blankLook = (
  opened: OpenedPptx,
  slide: Slide,
  id: string,
  render: (slide: Slide) => RenderSlide,
  cell?: TCellAt,
): RenderTextLayout | undefined => {
  const place = slide.elements.findIndex((element) => element.id === id);
  const parsed = place < 0 ? null : readProbed(opened, slide, new Set([id]));
  const at = parsed?.elements[place]!.id;
  const node = parsed && at && render(parsed).nodes.find(({ sourceId }) => sourceId === at);
  if (!node) return undefined;
  const { text } = cell
    ? ((node as TableRenderNode).cells.find(({ row, col }) => row === cell.row && col === cell.col) ?? {})
    : (node as ShapeRenderNode);
  return text && emptied(text, true);
};

/** 비어 있는 제목·본문 자리도 짜임이 정한 글자 크기와 맞춤을 갖게 한다. 안내 글과 도구 줄이 그 모양을 쓴다. */
export const fillPrompts = (opened: OpenedPptx, slide: Slide, drawn: RenderSlide, render: (slide: Slide) => RenderSlide): RenderSlide => {
  const empty = new Set(
    drawn.nodes
      .filter(
        (node) => isPromptPlaceholder(node as ShapeRenderNode) && !(node as ShapeRenderNode).text?.lines.some(({ runs }) => runs.length),
      )
      .map(({ sourceId }) => sourceId),
  );
  const parsed = empty.size ? readProbed(opened, slide, empty) : null;
  if (!parsed) return drawn;
  const styled = render(parsed);
  const texts = new Map(
    slide.elements.flatMap(({ id }, index) => {
      const node = empty.has(id) && styled.nodes.find(({ sourceId }) => sourceId === parsed.elements[index]!.id);
      const text = node && (node as ShapeRenderNode).text;
      return text ? [[id, emptied(text, false)] as const] : [];
    }),
  );
  return {
    ...drawn,
    nodes: drawn.nodes.map((node) => (texts.has(node.sourceId) ? ({ ...node, text: texts.get(node.sourceId) } as ShapeRenderNode) : node)),
  };
};

/* ── 빈 칸에 처음 쓸 때 ── */

/** 요소(표면 그 칸)의 글 */
const bodyOf = (element: SlideElement | undefined, cell?: TCellAt) =>
  cell ? (element as TableElement | undefined)?.rows?.[cell.row]?.[cell.col]?.text : (element as TextElement | undefined)?.text;

export type TWriting = { id: string; cell?: TCellAt };

/**
 * 글을 쓸 칸의 모델에, 파일에는 없지만 보이는 모양(물려받은 크기·굵기·색·글꼴·글머리)을 물려받았다는 표와 함께 적는다.
 * 엔진은 쓴 글을 모델과 견줘 달라진 모양만 파일에 남기므로, 사용자가 바꾸지 않은 모양이 굳지 않는다.
 * 비어 있던 칸이 있었는지와, 쓰지 못했을 때 되돌리는 것을 준다.
 */
export const lendLook = (opened: OpenedPptx, slide: Slide, writing: readonly TWriting[]) => {
  const blank = writing.filter(({ id, cell }) => {
    const body = bodyOf(
      slide.elements.find((element) => element.id === id),
      cell,
    );
    return body && !body.paragraphs.some(({ runs }) => runs.length);
  });
  const parsed = blank.length ? readProbed(opened, slide, new Set(blank.map(({ id }) => id))) : null;
  const undo: (() => void)[] = [];
  const lend = ({ id, cell }: TWriting, paragraphs?: Paragraph[]) => {
    const body = bodyOf(
      slide.elements.find((element) => element.id === id),
      cell,
    );
    if (!body) return;
    const { paragraphs: old } = body;
    undo.push(() => void (body.paragraphs = old));
    body.paragraphs = (paragraphs ?? old).map((paragraph) => ({
      ...paragraph,
      runs: paragraph.runs.map((run) => ({
        ...run,
        ...(paragraphs && { text: "" }),
        // 어디에도 크기가 없으면 엔진은 기본 크기로 그리지만 모델에는 적지 않는다
        ...(run.fontSizeImplicit && { fontSize: run.fontSize ?? DEFAULT_FONT_SIZE_PT }),
      })),
    }));
  };
  writing.filter((item) => !blank.includes(item)).forEach((item) => lend(item));
  if (parsed)
    blank.forEach((item) => {
      const place = slide.elements.findIndex(({ id }) => id === item.id);
      lend(item, bodyOf(parsed.elements[place], item.cell)?.paragraphs);
    });
  return { filled: blank.length > 0, undo: () => undo.forEach((work) => work()) };
};
