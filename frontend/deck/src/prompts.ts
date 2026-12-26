import { materializeSlide, type OpenedPptx, type Slide } from "@genoffice/pptx-engine";
import type { RenderSlide, ShapeRenderNode } from "@genoffice/pptx-render";
import { isPromptPlaceholder } from "ieum/apps/slides/src/renderer/text-hit-area.ts";

/** 빈 자리의 첫 문단에 빈칸 하나를 넣는다 */
const withSpace = (xml: string) =>
  xml.replace(/<a:p>(<a:pPr\b[^>]*\/>|<a:pPr\b[^]*?<\/a:pPr>)?[^]*?<\/a:p>|<a:p\/>/, "<a:p>$1<a:r><a:rPr/><a:t> </a:t></a:r></a:p>");

/**
 * 비어 있는 제목·본문 자리도 짜임이 정한 글자 크기와 맞춤을 갖게 한다.
 * 엔진은 글이 있어야 그 모양을 풀어 주므로, 빈칸을 넣은 사본을 한 번 읽어 모양만 가져온다.
 */
export const fillPrompts = (opened: OpenedPptx, slide: Slide, drawn: RenderSlide, render: (slide: Slide) => RenderSlide): RenderSlide => {
  const empty = drawn.nodes.filter(
    (node) => isPromptPlaceholder(node as ShapeRenderNode) && !(node as ShapeRenderNode).text?.lines.some(({ runs }) => runs.length),
  );
  if (!empty.length) return drawn;
  const probe = structuredClone(slide);
  const places = empty.map(({ sourceId }) => probe.elements.findIndex(({ id }) => id === sourceId));
  places.forEach((place) => {
    const element = probe.elements[place];
    if (element) element.anchor.originalXml = withSpace(element.anchor.originalXml);
  });
  probe.structureDirty = true;
  const { entries } = opened.archive;
  const kept = entries.get(slide.path);
  const parsed = materializeSlide({ ...opened, deck: { ...opened.deck, slides: [probe] } }, 0);
  if (kept) entries.set(slide.path, kept);
  if (!parsed) return drawn;
  const styled = render(parsed);
  const texts = new Map(
    empty.map(({ sourceId }, index) => [
      sourceId,
      (styled.nodes.find((node) => node.sourceId === parsed.elements[places[index]!]?.id) as ShapeRenderNode | undefined)?.text,
    ]),
  );
  return {
    ...drawn,
    nodes: drawn.nodes.map((node) => (texts.get(node.sourceId) ? ({ ...node, text: texts.get(node.sourceId) } as ShapeRenderNode) : node)),
  };
};
