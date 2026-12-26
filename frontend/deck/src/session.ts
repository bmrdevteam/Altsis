import {
  commitSaved,
  copyElementData,
  materializeSlide,
  openPptx,
  patchBodyPrAutofit,
  savePptx,
  type OpenedPptx,
  type Slide,
  type SlideElement,
  type TextElement,
} from "@genoffice/pptx-engine";
import { runTxn, type Op } from "@genoffice/pptx-ops";
import {
  buildRenderSlide,
  EMU_PER_PX_96,
  layoutText,
  makeViewport,
  type FontMetricsProvider,
  type RenderSlide,
  type RenderTextLayout,
} from "@genoffice/pptx-render";
import { blankBytes, ensureLayout } from "./blank";
import { buildDraft } from "./draft/build";
import type { TDeckDraft, TDraftPictures } from "./draft/types";
import { deckMedia } from "./media";
import { canvasMetrics } from "./metrics";
import { fillDeck, type TOutlinePage } from "./outline";
import { fillPrompts } from "./prompts";
import { slideText } from "./text";

/** 화면에 그리는 너비(px). 실제 크기는 화면에서 줄이고 늘린다. */
export const DECK_WIDTH = 1280;
const MAX_STEPS = 50;

type TSnapshot = { slides: Slide[]; entries: Map<string, Uint8Array>; size: OpenedPptx["deck"]["size"] };
export type TClip = ReturnType<typeof copyElementData>[];
type TRun = {
  /** 여러 요소에 한꺼번에 하는 일에서, 안 되는 요소는 건너뛴다 */
  each?: boolean;
  /** 끄는 동안의 미리 보기. 한 번 끄는 일은 되돌리기 한 번이다. */
  preview?: boolean;
};

/** 쪽의 수나 순서, 모든 쪽의 모양을 바꾸는 일. 나머지는 그 쪽만 다시 그린다. */
const WHOLE = new Set(
  "deleteSlide duplicateSlide addBlankSlide addSlideWithLayout pasteSlide moveSlide setSlideSize findReplace applyHeaderFooter applyTheme".split(
    " ",
  ),
);
/** 글이 달라져 칸 크기나 글자 크기를 다시 맞출 일 */
const RETEXT = new Set(["setText", "setFont", "setParagraphFormat"]);

const lineWidth = ({ lines }: RenderTextLayout) => {
  const runs = lines.flatMap((line) => line.runs);
  return runs.length ? Math.max(...runs.map(({ x, widthPx }) => x + widthPx)) - Math.min(...runs.map(({ x }) => x)) : 0;
};

/** 다시 읽어 번호가 모두 바뀐 요소들에 쓰던 번호를 돌려준다 */
const keepIds = (from: readonly SlideElement[], to: readonly SlideElement[]) => {
  if (from === to || from.length !== to.length || to.some(({ id }) => from.some((old) => old.id === id))) return;
  to.forEach((element, index) => {
    const old = from[index]!;
    element.id = old.id;
    if (element.type === "group" && old.type === "group") keepIds(old.children, element.children);
  });
};

let shared: FontMetricsProvider | undefined;
const metrics = () => (shared ??= canvasMetrics());

/**
 * 열어 둔 발표 하나. 고치기는 모두 이음오피스의 작업(op)으로 들어와 파일의 그 자리만 바뀐다.
 * 화면은 slides(그릴 쪽)를 읽고, 바뀌면 알림을 받는다.
 */
export class Deck {
  slides: readonly RenderSlide[] = [];
  private past: TSnapshot[] = [];
  private future: TSnapshot[] = [];
  private previewing: TSnapshot[] | null = null;
  private listeners = new Set<() => void>();
  private media: ReturnType<typeof deckMedia>;

  private constructor(private opened: OpenedPptx) {
    this.media = deckMedia(opened);
    this.draw();
  }

  static async open(bytes: ArrayBuffer | Uint8Array): Promise<Deck> {
    return new Deck(await openPptx(bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes)));
  }
  /** 글에서 나눈 쪽들로 새 발표를 만든다. 쪽이 없으면 빈 제목 쪽 하나 */
  static async outline(pages: TOutlinePage[]): Promise<Deck> {
    const deck = await Deck.open(await blankBytes());
    fillDeck(deck, pages);
    deck.past = [];
    return deck;
  }

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  };
  getSlides = () => this.slides;
  canUndo = () => this.past.length > 0;
  canRedo = () => this.future.length > 0;

  /** 화면의 px을 파일의 단위로 */
  emu = (px: number) => Math.round((px * this.opened.deck.size.cx) / DECK_WIDTH);

  /** 작업을 한다. 새로 생긴 요소의 번호를 주고, 아무것도 되지 않았으면 null. */
  run(ops: Op[], { each, preview }: TRun = {}): string[] | null {
    if (!ops.length) return null;
    const before = this.previewing ? null : this.snapshot();
    const filled = ops.filter(({ op, target }) => op === "setText" && this.isBlank(Number(target?.slide), String(target?.el)));
    const known = this.opened.deck.slides.map(({ elements }) => [...elements]);
    const result = runTxn(this.opened, { ops, isolation: each ? "per_op" : "atomic" });
    if (!result.applied) {
      if (!preview) this.previewing = null;
      if (result.failures?.length) console.warn("DECK_OPS", result.failures.map(({ error }) => error).join("\n"));
      return null;
    }
    // 엔진이 쪽을 다시 읽으면 번호를 모두 새로 매긴다. 같은 요소들이면 쓰던 번호를 잇는다.
    if (!ops.some((op) => WHOLE.has(op.op))) this.opened.deck.slides.forEach(({ elements }, page) => keepIds(known[page] ?? [], elements));
    if (before) {
      if (preview) this.previewing = this.future;
      this.past.push(before);
      if (this.past.length > MAX_STEPS) this.past.shift();
      this.future = [];
    }
    if (!preview) this.previewing = null;
    filled.forEach(({ target }) => this.inherit(Number(target?.slide), String(target?.el)));
    const pages = ops.some((op) => WHOLE.has(op.op)) ? null : new Set(ops.map((op) => Number(op.target?.slide)));
    ops.forEach((op, index) => {
      const after = result.records?.[index]?.after as { levelDirty?: boolean } | undefined;
      const page = Number(op.target?.slide);
      if (after?.levelDirty || (op.format as { indentDelta?: number } | undefined)?.indentDelta) this.reread(page);
      if (RETEXT.has(op.op) && !op.group) this.refit(page, String(op.target?.el));
    });
    this.draw(pages);
    return (result.records ?? []).flatMap(({ created }) => created ?? []);
  }

  /** 끌던 것을 놓지 않고 그만둔다 */
  cancelPreview() {
    if (!this.previewing) return;
    const snapshot = this.past.pop();
    this.future = this.previewing;
    this.previewing = null;
    if (snapshot) this.restore(snapshot);
  }

  /** 지금 모습을 가리키는 표. 그 뒤로 고친 것이 있으면 달라진다. */
  mark = (): object | undefined => this.past[this.past.length - 1];
  undo() {
    this.travel(this.past, this.future);
  }
  redo() {
    this.travel(this.future, this.past);
  }

  copy(page: number, ids: readonly string[]): TClip {
    const slide = this.opened.deck.slides[page];
    if (!slide) return [];
    return slide.elements.filter(({ id }) => ids.includes(id)).map((element) => copyElementData(this.opened, slide, element));
  }
  paste(page: number, items: TClip, shift = { x: 0, y: 0 }) {
    return items.length
      ? this.run([{ op: "pasteElements", target: { slide: page }, items, dx: this.emu(shift.x), dy: this.emu(shift.y) }])
      : null;
  }

  /** page 뒤에 새 쪽을 넣는다. 파일에 없는 짜임은 파워포인트의 기본 짜임으로 만들어 쓴다. */
  addPage(page: number, layout: string) {
    const layoutPath = ensureLayout(this.opened, layout);
    return layoutPath ? this.run([{ op: "addSlideWithLayout", target: { slide: page }, layoutPath }]) : null;
  }

  /** 아직 아무것도 쓰지 않은 새 발표인가 */
  isUntouched = () => this.slides.length === 1 && !this.texts()[0] && this.slides[0]!.nodes.every(({ placeholder }) => placeholder);

  /**
   * 초안의 쪽들을 page 뒤에 한꺼번에 넣는다(되돌리기 한 번). 손대지 않은 새 발표면 빈 쪽 대신 들어간다.
   * 넣은 자리와 수를 준다. 넣지 못했으면 null
   */
  async insertDraft(page: number, draft: TDeckDraft, pictures: TDraftPictures) {
    const { bundles, plain } = await buildDraft(draft, pictures);
    const untouched = this.isUntouched();
    const after = untouched ? 0 : Math.min(page, this.slides.length - 1);
    ensureLayout(this.opened, "blank");
    const ops: Op[] = bundles.map((bundle, index) => ({ op: "pasteSlide", afterIndex: after + index, bundle }));
    if (untouched) ops.push({ op: "deleteSlide", target: { slide: 0 } });
    return bundles.length && this.run(ops) ? { page: untouched ? 0 : after + 1, count: bundles.length, plain } : null;
  }

  /** 쪽마다 쓰인 글 */
  texts = () => this.opened.deck.slides.map((slide) => slideText(slide));
  /** 쪽마다 쓰인 글과 그림. 그림의 주소는 발표를 닫을 때까지 쓸 수 있다. */
  drafts = () => this.opened.deck.slides.map((slide) => slideText(slide, this.media.url));

  async bytes(): Promise<Uint8Array> {
    const bytes = await savePptx(this.opened);
    commitSaved(this.opened);
    return bytes;
  }
  dispose() {
    this.media.dispose();
    this.listeners.clear();
  }

  /* ── 안쪽 ── */

  /** 쪽을 파일에 적은 대로 다시 읽는다. 고른 것이 풀리지 않게 요소의 번호는 그대로 둔다. */
  private reread = (page: number) => {
    const old = this.opened.deck.slides[page]?.elements ?? [];
    keepIds(old, materializeSlide(this.opened, page)?.elements ?? []);
  };
  /** 비어 있던 자리에 처음 글을 쓰면, 글자 크기와 들여쓰기를 짜임에서 물려받게 다시 읽는다 */
  private inherit = (page: number, id: string) => {
    this.reread(page);
    const slide = this.opened.deck.slides[page];
    const element = slide?.elements.find((item) => item.id === id);
    if (!slide || !element) return;
    element.anchor.originalXml = element.anchor.originalXml.replace(/<a:pPr\b[^>]*>/g, (tag) =>
      tag.replace(/ (?:marL|indent)="[^"]*"/g, ""),
    );
    slide.structureDirty = true;
    this.reread(page);
  };
  private isBlank = (page: number, id: string) => {
    const element = this.opened.deck.slides[page]?.elements.find((item) => item.id === id) as TextElement | undefined;
    return !!element?.placeholder && !element.text?.paragraphs.some(({ runs }) => runs.length);
  };

  private snapshot = (): TSnapshot => ({
    slides: structuredClone(this.opened.deck.slides),
    entries: new Map(this.opened.archive.entries as Map<string, Uint8Array>),
    size: { ...this.opened.deck.size },
  });
  private restore({ slides, entries, size }: TSnapshot) {
    const { deck, archive } = this.opened;
    // 쌓아 둔 것을 그대로 넘기면 다음에 고칠 때 지난 모습까지 바뀐다
    deck.slides = structuredClone(slides);
    deck.size = { ...size };
    archive.entries.clear();
    entries.forEach((bytes, name) => (archive.entries as Map<string, Uint8Array>).set(name, bytes));
    this.draw();
  }
  private travel(from: TSnapshot[], to: TSnapshot[]) {
    const snapshot = from.pop();
    if (!snapshot) return;
    this.previewing = null;
    to.push(this.snapshot());
    this.restore(snapshot);
  }

  private render = (slide: Slide, index: number): RenderSlide =>
    fillPrompts(this.opened, slide, this.build(slide, index), (item) => this.build(item, index));
  private build = (slide: Slide, index: number): RenderSlide =>
    buildRenderSlide(slide, this.opened.deck.size, {
      fitWidthPx: DECK_WIDTH,
      media: this.media.url,
      metrics: metrics(),
      slideNo: index + 1,
    });
  /** pages만 다시 그린다. 없으면 모두 */
  private draw(pages: Set<number> | null = null) {
    this.slides = this.opened.deck.slides.map(
      (slide, index) => (pages && !pages.has(index) && this.slides[index]) || this.render(slide, index),
    );
    this.listeners.forEach((listener) => listener());
  }

  /** 글을 고친 뒤 파워포인트가 하듯 칸 높이나 글자 크기를 맞춘다 */
  private refit(page: number, id: string) {
    const slide = this.opened.deck.slides[page];
    const element = slide?.elements.find((item) => item.id === id) as TextElement | undefined;
    if (!slide || !element?.text) return;
    const node = this.render(slide, page).nodes.find(({ sourceId }) => sourceId === id);
    if (!node || (node.type !== "shape" && node.type !== "text") || !node.text) return;
    const { text, box } = node;
    if (element.text.autofit === "resize") {
      const height = text.contentHeight + text.insets.t + text.insets.b;
      // 줄을 바꾸지 않는 칸은 글만큼 넓어진다. 가운데·오른쪽 맞춤이면 그 자리를 지킨다.
      const width = text.wrap || text.vert ? box.w : lineWidth(text) + text.insets.l + text.insets.r;
      if (Math.abs(height - box.h) < 1 && Math.abs(width - box.w) < 1) return;
      const align = text.lines[0]?.align;
      const shift = align === "right" ? box.w - width : align === "center" ? (box.w - width) / 2 : 0;
      const { offset } = element.transform;
      element.transform = {
        ...element.transform,
        offset: { ...offset, x: offset.x + this.emu(shift), cx: Math.max(1, this.emu(width)), cy: Math.max(1, this.emu(height)) },
      };
      element.dirtyTransform = true;
    } else if (element.text.autofit === "shrink") {
      const fit = layoutText({
        body: element.text,
        boxWidthPx: box.w,
        boxHeightPx: box.h,
        metrics: metrics(),
        vp: makeViewport(this.opened.deck.size, DECK_WIDTH),
        refitAutofit: true,
      });
      element.text.fontScale = fit.fontScale;
      element.text.lnSpcReduction = fit.lnSpcReduction || undefined;
      element.anchor.originalXml = patchBodyPrAutofit(element.anchor.originalXml, fit.fontScale, fit.lnSpcReduction ?? 0);
      slide.structureDirty = true;
    }
  }
}

export { EMU_PER_PX_96 };
