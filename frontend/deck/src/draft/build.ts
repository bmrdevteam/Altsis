import { copySlide, openPptx } from "@genoffice/pptx-engine";
import type { Op } from "@genoffice/pptx-ops";
import { buildRenderSlide, type RenderSlide, type RenderNode } from "@genoffice/pptx-render";
import { auditSlideFindings } from "ieum/packages/pipelines/src/slides/layout-audit.ts";
import { buildPagePptx, parsePageSpecObject, type PageSpec } from "ieum/packages/pipelines/src/slides/page-spec.ts";
import { fitElements, PAGE, roomyMetrics } from "./fit";
import { drawLayout, easePage } from "./layouts";
import type { TDeckDraft, TDraftPage, TDraftPictures } from "./types";

export type TBundle = NonNullable<ReturnType<typeof copySlide>>;
type TBuilt = { bundle: TBundle; slide: RenderSlide };

export const specOf = (raw: unknown): PageSpec | null => {
  const parsed = parsePageSpecObject(raw, PAGE.width, PAGE.height, { localImages: true });
  return parsed.ok ? parsed.spec : null;
};

/** 쪽 사양으로 슬라이드 하나를 만들어 발표에 붙일 수 있는 꾸러미로 */
const build = async (spec: PageSpec, pictures: TDraftPictures): Promise<TBuilt | null> => {
  const { bytes } = await buildPagePptx(spec, {
    fetchImage: async (id) => pictures.get(id) ?? null,
    imageDims: (data) => [...pictures.values()].find((picture) => picture.bytes === data) ?? null,
  });
  const opened = await openPptx(bytes);
  const [page] = opened.deck.slides;
  const bundle = page && copySlide(opened, 0);
  if (!bundle) return null;
  return { bundle, slide: buildRenderSlide(page, opened.deck.size, { fitWidthPx: PAGE.width, metrics: roomyMetrics() }) };
};

const holdsText = (node?: RenderNode) =>
  node?.type === "table" || ((node?.type === "shape" || node?.type === "text") && !!node.text?.lines.some(({ runs }) => runs.length));

/** 글이 칸을 넘거나, 쪽 밖으로 나가거나, 글끼리 겹치는가. 그림 위의 글은 서버가 본다. */
export const broken = (slide: RenderSlide) =>
  auditSlideFindings(slide).some(({ code, els }) =>
    code === "overlap"
      ? els?.every((id) => holdsText(slide.nodes.find(({ sourceId }) => sourceId === id)))
      : code !== "picture_distorted",
  );

/** AI가 그린 쪽. 쓰인 그림을 받지 못했거나 자리가 어긋났으면 null. 앱이 그린 쪽(own)은 글이 조금 넘쳐도 그대로 둔다. */
const buildFree = async ({ spec: raw, own }: TDraftPage, pictures: TDraftPictures): Promise<TBundle | null> => {
  const spec = raw ? specOf(raw) : null;
  if (!spec || spec.elements.some((element) => element.type === "image" && !pictures.has(element.url))) return null;
  const built = await build(spec, pictures);
  return built && (own || !broken(built.slide)) ? built.bundle : null;
};

type TWay = Pick<TDeckDraft, "look" | "style"> & { pictures: TDraftPictures };

/** 정해진 자리에 놓은 쪽. 글이 자리를 넘으면 쪽을 나눠 다시 놓는다. at은 첫 쪽의 자리 */
const buildLayout = async (page: TDraftPage, at: number, way: TWay): Promise<TBundle[]> => {
  const { look, style, pictures } = way;
  const drawn = page.picture && !pictures.has(page.picture) ? { ...page, picture: undefined } : page;
  const styled = style?.draw(drawn, at);
  const spec = specOf(styled ? { ...styled, elements: fitElements(styled.elements) } : drawLayout(drawn, look));
  const built = spec && (await build(spec, pictures));
  if (!built) return [];
  const eased = broken(built.slide) ? easePage(drawn) : null;
  if (!eased) return [built.bundle];
  const parts: TBundle[] = [];
  for (const part of eased) parts.push(...(await buildLayout(part, at + parts.length, way)));
  return parts;
};

/** 붙인 쪽들에 발표자 메모를 적는 일. 나뉜 쪽이면 첫 쪽에 적는다. first는 첫 쪽이 놓인 자리 */
export const notesOps = (parts: { notes?: string; count: number }[], first: number): Op[] => {
  let slide = first;
  return parts.flatMap(({ notes, count }): Op[] => {
    const at = slide;
    slide += count;
    return notes && count ? [{ op: "setNotes", target: { slide: at }, text: notes }] : [];
  });
};

export type TBuiltDraft = {
  /** 초안의 쪽마다 만든 슬라이드. 글이 길면 한 쪽이 여럿이 된다. */
  pages: TBundle[][];
  /** 그린 대로 놓을 수 없어 짜임으로 만든 쪽의 수 */
  plain: number;
};

/**
 * 초안을 슬라이드로. 쪽마다 따로 만들어, 한 쪽이 어긋나도 나머지는 그대로다.
 * placeOf는 그 쪽이 놓일 자리(0부터). before는 앞서 만든 쪽의 수
 */
export const buildDraft = async (
  { look, style, pages }: TDeckDraft,
  pictures: TDraftPictures,
  placeOf: (page: number, before: number) => number = (_page, before) => before,
): Promise<TBuiltDraft> => {
  let plain = 0;
  const built: TBundle[][] = [];
  for (const [index, page] of pages.entries()) {
    const free = await buildFree(page, pictures);
    if (!free && page.spec) plain += 1;
    built.push(free ? [free] : await buildLayout(page, placeOf(index, built.flat().length), { look, style, pictures }));
  }
  return { pages: built, plain };
};
