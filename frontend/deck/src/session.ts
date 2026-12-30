import {
  commitSaved,
  copyElementData,
  materializeSlide,
  openPptx,
  patchBodyPrAutofit,
  savePptx,
  type GroupElement,
  type OpenedPptx,
  type PictureElement,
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
import { buildDraft, notesOps } from "./draft/build";
import { DeckEdits, isKept, KEPT_PICTURE } from "./draft/edit";
import { isBlankPage, readPage } from "./draft/read";
import type { TDeckDraft, TDeckView, TDraftLook, TDraftPictures } from "./draft/types";
import { deckMedia } from "./media";
import { canvasMetrics } from "./metrics";
import { readLinks, readNotes, readTurn, type TPageFacts } from "./facts";
import { fillDeck, type TOutlinePage } from "./outline";
import { blankLook, fillPrompts, lendLook, type TCellAt, type TWriting } from "./prompts";
import { slideText, slideTitle } from "./text";
import { readyDress, repaintXml, type TReadyDress } from "./wear/build";
import { readWorn } from "./wear/read";
import type { TDress, TWornPage } from "./wear/types";

/** 화면에 그리는 너비(px). 실제 크기는 화면에서 줄이고 늘린다. */
export const DECK_WIDTH = 1280;
const MAX_STEPS = 50;
/** 견본의 쪽 크기(파일의 단위). 1280×720px */
const DRAWN = { cx: 12192000, cy: 6858000 };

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
/** 엔진이 파일만 고치고 읽어 둔 모습은 그대로 두는 일. 다시 읽어야 화면에 보인다. */
const REREAD = new Set(["setTableStyle", "setChart"]);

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
  /** 묶어 하는 중인가. 그동안 된 일이 있으면 done이 켜진다. */
  private grouping: { done: boolean } | null = null;
  /** 이 발표를 연 번호 */
  private key = crypto.randomUUID();
  /** 앞서 넣은 초안의 색 */
  private look?: TDraftLook;
  /** 입혀 보는 중이면 입기 전의 모습 */
  private bare: TSnapshot | null = null;
  /** 마지막으로 입히려 한 것의 번호. 만드는 사이에 다른 것을 고르면 앞의 것은 버린다. */
  private fitting = 0;
  private quiet = false;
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
    if (!this.grouping) this.takeOff();
    const before = this.previewing || this.grouping ? null : this.snapshot();
    const known = this.opened.deck.slides.map(({ elements }) => [...elements]);
    const lent = this.lend(ops);
    const result = runTxn(this.opened, { ops, isolation: each ? "per_op" : "atomic" });
    if (!result.applied) {
      lent.forEach(({ undo }) => undo());
      if (!preview) this.previewing = null;
      if (result.failures?.length) console.warn("DECK_OPS", result.failures.map(({ error }) => error).join("\n"));
      return null;
    }
    // 엔진이 쪽을 다시 읽으면 번호를 모두 새로 매긴다. 같은 요소들이면 쓰던 번호를 잇는다.
    if (!ops.some((op) => WHOLE.has(op.op))) this.opened.deck.slides.forEach(({ elements }, page) => keepIds(known[page] ?? [], elements));
    if (this.grouping) this.grouping.done = true;
    if (before) {
      if (preview) this.previewing = this.future;
      this.remember(before);
    }
    if (!preview) this.previewing = null;
    // 처음 쓴 글의 글자마다(한글·영어) 맞는 글꼴은 다시 읽어야 정해진다
    lent.forEach(({ page, filled }) => filled && this.reread(page));
    const pages = ops.some((op) => WHOLE.has(op.op)) ? null : new Set(ops.map((op) => Number(op.target?.slide)));
    ops.forEach((op, index) => {
      const after = result.records?.[index]?.after as { levelDirty?: boolean } | undefined;
      const page = Number(op.target?.slide);
      if (REREAD.has(op.op) || after?.levelDirty || (op.format as { indentDelta?: number } | undefined)?.indentDelta) this.reread(page);
      if (RETEXT.has(op.op) && !op.group) this.refit(page, String(op.target?.el));
    });
    this.draw(pages);
    return (result.records ?? []).flatMap(({ created }) => created ?? []);
  }

  /** 여러 작업을 되돌리기 한 번으로 묶는다. 하다가 멈추거나 null을 주면 하기 전으로 돌아간다. */
  group<T>(work: () => T | null): T | null {
    this.takeOff();
    const before = this.snapshot();
    const grouping = { done: false };
    this.grouping = grouping;
    try {
      const result = work();
      this.grouping = null;
      if (result === null) {
        if (grouping.done) this.restore(before);
        return null;
      }
      if (grouping.done) this.remember(before);
      this.listeners.forEach((listener) => listener());
      return result;
    } catch (error) {
      this.grouping = null;
      this.restore(before);
      throw error;
    }
  }
  private remember(before: TSnapshot) {
    this.past.push(before);
    if (this.past.length > MAX_STEPS) this.past.shift();
    this.future = [];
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
    this.takeOff();
    this.travel(this.past, this.future);
  }
  redo() {
    this.takeOff();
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

  /* ── 스타일 갈아입기 ── */

  /** 입혀 보는 중인가. 그동안의 바뀜은 고친 것이 아니다. */
  isTrying = () => !!this.bare;
  /** 갈아입힐 쪽들의 모습. 쪽의 크기가 견본과 다르면 다시 그릴 수 없다(redrawable). */
  worn(): { redrawable: boolean; pages: TWornPage[] } {
    this.undress();
    const { size, slides } = this.opened.deck;
    const px = (emu: number) => (emu * DECK_WIDTH) / size.cx;
    return { redrawable: size.cx === DRAWN.cx && size.cy === DRAWN.cy, pages: slides.map((slide) => readWorn(slide, px)) };
  }
  /** 갈아입힌다(되돌리기 한 번). trying이면 화면에만 입혀 보고 takeOff로 벗는다. */
  async wear(pages: readonly TDress[], trying = false): Promise<boolean> {
    const turn = ++this.fitting;
    const ready = await readyDress(pages);
    if (turn !== this.fitting) return false;
    this.undress();
    if (!trying) return !!this.group(() => this.dress(ready) || null);
    this.bare = this.snapshot();
    this.together(() => this.dress(ready));
    return true;
  }
  /** 입혀 보던 것을 벗는다. 만들고 있던 것도 버린다. */
  takeOff() {
    this.fitting += 1;
    this.undress();
  }
  private undress() {
    if (!this.bare) return;
    this.restore(this.bare);
    this.bare = null;
  }
  /** 첫 쪽만 갈아입힌 그림. 발표는 그대로다. */
  async fitted(pages: readonly TDress[]): Promise<RenderSlide> {
    const ready = await readyDress(pages.filter(({ page }) => page === 0));
    const { slides, bare } = this;
    const now = this.snapshot();
    this.quiet = true;
    try {
      if (bare) this.restore(bare);
      this.together(() => this.dress(ready));
      return this.slides[0]!;
    } finally {
      this.restore(now);
      this.slides = slides;
      this.quiet = false;
    }
  }
  /** 되돌리기에 남기지 않고 묶어 한다 */
  private together(work: () => void) {
    this.grouping = { done: false };
    try {
      work();
    } finally {
      this.grouping = null;
    }
  }
  /** 여러 번에 나눠 고치지만 다 된 뒤에 한 번만 알린다 */
  private dress(pages: readonly TReadyDress[]): boolean {
    const { quiet } = this;
    this.quiet = true;
    try {
      this.dressPages(pages);
    } finally {
      this.quiet = quiet;
    }
    this.draw(new Set());
    return pages.length > 0;
  }
  private dressPages(pages: readonly TReadyDress[]) {
    pages.forEach(({ page, bg, repaint, redraw }) => {
      const target = { slide: page };
      if (bg) this.run([{ op: "setBackground", target, kind: "solid", color: bg }]);
      if (repaint.length) this.repaint(page, repaint);
      if (!redraw) return;
      this.run(redraw.drop.map((el) => ({ op: "deleteElement", target: { slide: page, el } })));
      const kept = this.opened.deck.slides[page]!.elements.length;
      this.run([{ op: "pasteElements", target, items: redraw.items, dx: 0, dy: 0 }]);
      // 사용자가 더한 것은 다시 그린 것 위에 둔다
      for (let count = 0; count < kept; count += 1) {
        this.run([{ op: "reorderElement", target: { slide: page, el: this.opened.deck.slides[page]!.elements[0]!.id }, dir: "front" }]);
      }
    });
  }
  private repaint(page: number, items: TReadyDress["repaint"]) {
    this.reread(page);
    const slide = this.opened.deck.slides[page]!;
    items.forEach((item) => {
      const element = slide.elements.find(({ id }) => id === item.id);
      if (element) element.anchor.originalXml = repaintXml(element.anchor.originalXml, item);
    });
    slide.structureDirty = true;
    this.reread(page);
    if (this.grouping) this.grouping.done = true;
    this.draw(new Set([page]));
  }

  /** 아직 아무것도 쓰지 않은 새 발표인가 */
  isUntouched = () => this.slides.length === 1 && !this.texts()[0] && this.slides[0]!.nodes.every(({ placeholder }) => placeholder);

  /**
   * 초안의 쪽들을 page 뒤에 한꺼번에 넣는다(되돌리기 한 번). 손대지 않은 새 발표면 빈 쪽 대신 들어간다.
   * 넣은 자리와 수를 준다. 넣지 못했으면 null
   */
  async insertDraft(page: number, draft: TDeckDraft, pictures: TDraftPictures) {
    const untouched = this.isUntouched();
    const after = untouched ? 0 : Math.min(page, this.slides.length - 1);
    const { pages, plain } = await buildDraft(draft, pictures, (_page, before) => (untouched ? 0 : after + 1) + before);
    const bundles = pages.flat();
    ensureLayout(this.opened, "blank");
    const ops: Op[] = bundles.map((bundle, index) => ({ op: "pasteSlide", afterIndex: after + index, bundle }));
    if (untouched) ops.push({ op: "deleteSlide", target: { slide: 0 } });
    // 메모는 붙인 쪽에만 적을 수 있어 뒤에 따로 한다
    const notes = notesOps(pages.map(({ length }, at) => ({ notes: draft.pages[at]?.notes, count: length })), untouched ? 0 : after + 1);
    const placed = bundles.length && this.group(() => this.run(ops) && (this.run(notes), true));
    if (!placed) return null;
    this.look = draft.look;
    return { page: untouched ? 0 : after + 1, count: bundles.length, plain };
  }

  /** 초안대로 있는 쪽을 고친다(되돌리기 한 번). 다시 연 발표이거나 하나도 고치지 못했으면 null */
  async editDraft(draft: TDeckDraft, pictures: TDraftPictures) {
    const { edits } = draft;
    if (edits?.key !== this.key) return null;
    const used = new Map([...pictures, ...this.keptPictures(draft.pages.flatMap(({ picture }) => picture ?? []))]);
    const { pages, plain } = await buildDraft(draft, used);
    if (pages.length) ensureLayout(this.opened, "blank");
    const result = this.group(() => new DeckEdits(this, pages.map((bundles, at) => ({ bundles, notes: draft.pages[at]?.notes })), used, draft.style?.numberAt).run(edits.ops));
    if (!result) return null;
    if (pages.length) this.look = draft.look;
    return { ...result, plain };
  }
  /** 새로 만드는 쪽에 다시 쓰는 이 발표의 그림들. 크기는 지금 보이는 틀에서 잰다. */
  private keptPictures = (ids: string[]) =>
    ids.filter(isKept).flatMap((id) => {
      const element = this.opened.deck.slides.flatMap(({ elements }) => elements).find((item) => item.id === id.slice(KEPT_PICTURE.length));
      const { mediaRef = "", srcRect, transform } = (element ?? {}) as Partial<PictureElement>;
      const bytes = mediaRef && this.opened.archive.readBytes(mediaRef);
      if (!bytes || !transform) return [];
      const { l, t, r, b } = srcRect ?? { l: 0, t: 0, r: 0, b: 0 };
      const { cx, cy } = transform.offset;
      return [[id, { bytes, ext: mediaRef.split(".").pop()!, width: cx / (1 - l - r), height: cy / (1 - t - b) }] as const];
    });

  model = (): readonly Slide[] => this.opened.deck.slides;
  element = (page: number, id: string, group?: string): SlideElement | undefined => {
    const elements = this.opened.deck.slides[page]?.elements;
    const inside = group && (elements?.find((item) => item.id === group) as GroupElement | undefined);
    return (inside ? inside.children : elements)?.find((item) => item.id === id);
  };
  /** Alter가 읽을 모습. 아직 아무것도 없는 발표면 null */
  view(page: number): TDeckView | null {
    this.undress();
    const pages = this.opened.deck.slides.map((slide, at) => {
      const notes = readNotes(this.opened, at);
      return { ...readPage(slide, this.slides[at]!), ...(notes && { notes }) };
    });
    return pages.every(isBlankPage) ? null : { key: this.key, page, ...(this.look && { look: this.look }), pages };
  }

  /** 쪽마다 쓰인 글 */
  /** 열어 둔 파일에서 읽는다. 고치는 일은 모두 run으로 한다. */
  ask = <T>(read: (opened: OpenedPptx) => T): T => read(this.opened);
  /** 발표 화면이 보는 그 쪽의 메모, 나올 때의 움직임, 링크 */
  facts = (page: number): TPageFacts => ({ notes: readNotes(this.opened, page), turn: readTurn(this.opened, page), links: readLinks(this.opened, page) });
  /** 첫 쪽의 제목 */
  title = () => (this.opened.deck.slides[0] ? slideTitle(this.opened.deck.slides[0]) : "");
  texts = () => this.opened.deck.slides.map((slide) => slideText(slide));
  /** 쪽마다 쓰인 글과 그림. 그림의 주소는 발표를 닫을 때까지 쓸 수 있다. */
  drafts = () => this.opened.deck.slides.map((slide) => slideText(slide, this.media.url));

  async bytes(): Promise<Uint8Array> {
    this.undress();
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
  /** 글을 쓸 칸마다, 물려받은 모양을 모델에 적어 둔다(lendLook) */
  private lend(ops: readonly Op[]) {
    const writings = new Map<number, TWriting[]>();
    ops.forEach(({ op, target, group, row, col }) => {
      if (group || (op !== "setText" && op !== "setTableCell")) return;
      const page = Number(target?.slide);
      const cell = op === "setTableCell" ? { row: Number(row), col: Number(col) } : undefined;
      writings.set(page, [...(writings.get(page) ?? []), { id: String(target?.el), cell }]);
    });
    return [...writings].flatMap(([page, writing]) => {
      const slide = this.opened.deck.slides[page];
      return slide ? [{ page, ...lendLook(this.opened, slide, writing) }] : [];
    });
  }
  /** 비어 있는 글 칸(표면 그 칸)에 글을 쓰면 나올 모양. 글 칸은 이 모양으로 연다. */
  blankLook = (page: number, id: string, cell?: TCellAt): RenderTextLayout | undefined => {
    const slide = this.opened.deck.slides[page];
    return slide && blankLook(this.opened, slide, id, (item) => this.build(item, page), cell);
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
    if (!this.quiet) this.listeners.forEach((listener) => listener());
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
