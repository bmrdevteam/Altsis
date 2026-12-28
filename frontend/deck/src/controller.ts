import type { Op } from "@genoffice/pptx-ops";
import type { PictureRenderNode, TableRenderNode } from "@genoffice/pptx-render";
import { isLineDrawKind, type DrawRect } from "ieum/apps/slides/src/renderer/draw-shape.ts";
import { textBoxInsertSpec } from "ieum/apps/slides/src/renderer/textbox-insert.ts";
import type { TDeckDraft, TDraftPictures } from "./draft/types";
import { footerOf, readChart, type TChartData, type TGoal, type TTurn } from "./facts";
import { findNode } from "./pick";
import { DECK_WIDTH, type TClip } from "./session";
import { DeckStyler } from "./styler";
import type { TDress } from "./wear/types";

export type TBox = { x: number; y: number; w: number; h: number; rotationDeg: number };
/** 그림에서 잘라 낸 몫. 왼쪽·위·오른쪽·아래, 0부터 1 */
export type TCrop = { l: number; t: number; r: number; b: number };
type TWhere = "front" | "back" | "forward" | "backward";
type TEdge = "left" | "centerH" | "right" | "top" | "centerV" | "bottom";

const WHOLE_PICTURE: TCrop = { l: 0, t: 0, r: 0, b: 0 };
const PASTE_SHIFT = 16;
const EMU_PER_PT = 12700;
/** 도구가 시키는 일을 작업(op)으로 바꿔 Deck에 넘긴다 */
export class DeckController extends DeckStyler {
  private clip: { items: TClip; page: number; times: number } | null = null;

  /* ── 자리 ── */

  private box = (id: string, { x, y, w, h, rotationDeg }: TBox): Op => ({
    op: "setTransform",
    ...this.at(id),
    ...(this.inGroup(id)
      ? { absBox: this.groupBox({ x, y, w, h }) }
      : { box: { x: this.deck.emu(x), y: this.deck.emu(y), cx: this.deck.emu(w), cy: this.deck.emu(h) }, resizeTableGrid: true }),
    rotDeg: rotationDeg,
  });
  /** 묶음 안의 자리는 묶음의 왼쪽 위에서 잰다 */
  private groupBox({ x, y, w, h }: Omit<TBox, "rotationDeg">) {
    const { emu } = this.deck;
    const { box } = findNode(this.slide, this.state.group!)!;
    return { x: emu(box.x + x), y: emu(box.y + y), cx: emu(w), cy: emu(h) };
  }
  transform = (id: string, box: TBox, preview = false) => {
    this.deck.run([this.box(id, box)], { preview });
    // 고르지 않고 바로 끈 것도 놓으면 골라 둔다
    if (!preview && !this.state.selected.includes(id)) this.select(id);
  };
  transformMany = (items: { sourceId: string; box: TBox }[]) =>
    void this.deck.run(items.map(({ sourceId, box }) => this.box(sourceId, box)));
  nudge(dx: number, dy: number) {
    this.transformMany(
      this.state.selected.flatMap((sourceId) => {
        const node = this.node(sourceId);
        return node
          ? [{ sourceId, box: { ...node.box, x: node.box.x + dx, y: node.box.y + dy, rotationDeg: node.box.rotationDeg ?? 0 } }]
          : [];
      }),
    );
  }
  order(dir: TWhere) {
    this.settle();
    const ids = [...this.state.selected];
    if (dir === "front" || dir === "forward") ids.reverse();
    this.deck.run(
      ids.map((id) => ({ op: "reorderElement", ...this.at(id), dir })),
      { each: true },
    );
  }
  alignTo(mode: TEdge) {
    this.settle();
    const { selected } = this.state;
    if (!selected.length) return;
    this.deck.run([{ op: "alignElements", ...this.at(), els: selected, mode, to: selected.length > 1 ? "selection" : "slide" }]);
  }
  toggleGroup() {
    this.settle();
    const { selected, pick } = this.state;
    if (pick?.kind === "group" && selected.length === 1) {
      const place = this.slide!.nodes.findIndex(({ sourceId }) => sourceId === selected[0]);
      const others = this.slide!.nodes.length - 1;
      if (this.deck.run([{ op: "ungroupElement", ...this.at(selected[0]) }]))
        this.set({
          selected: this.slide!.nodes.slice(place, place + this.slide!.nodes.length - others).map(({ sourceId }) => sourceId),
          group: null,
        });
      return;
    }
    const created = selected.length > 1 && this.deck.run([{ op: "groupElements", ...this.at(), els: selected }]);
    if (created) this.set({ selected: created });
  }

  /* ── 넣고 빼기 ── */

  private insert(ops: Op[]): string | undefined {
    this.settle();
    const [id] = this.deck.run(ops) ?? [];
    if (id) this.set({ selected: [id], group: null, cells: null, drawing: null });
    return id;
  }
  /** 다음에 끌거나 누른 자리에 모양을 그린다. textbox는 글 상자 */
  draw(kind: string | null) {
    this.settle();
    this.set({ drawing: kind, selected: [] });
  }
  drawAt = (rect: DrawRect) => {
    const kind = this.state.drawing;
    if (!kind) return;
    const { emu } = this.deck;
    if (kind === "textbox") {
      const { x, y, w, h, bodyPr } = textBoxInsertSpec(rect);
      const id = this.insert([
        { op: "addElement", ...this.at(), kind: "textbox", offset: { x: emu(x), y: emu(y), cx: emu(w), cy: emu(h) }, bodyPr },
      ]);
      if (id) this.edit({ sourceId: id, discardIfEmpty: true });
      return;
    }
    const line = isLineDrawKind(kind);
    const id = this.insert([
      {
        op: "addElement",
        ...this.at(),
        kind,
        offset: { x: emu(rect.x), y: emu(rect.y), cx: emu(rect.w), cy: emu(rect.h) },
        ...(line ? { stroke: { color: "#1f2328", widthEmu: 2 * EMU_PER_PT } } : { fill: "#4472C4" }),
      },
    ]);
    const flips = (["h", "v"] as const).filter((axis) => (axis === "h" ? rect.flipH : rect.flipV));
    if (id && flips.length) this.deck.run(flips.map((axis) => ({ op: "flipElements", ...this.at(), els: [id], axis })));
  };
  addTable(rows: number, cols: number) {
    const { emu } = this.deck;
    const width = DECK_WIDTH * 0.7;
    const height = rows * 48;
    const offset = {
      x: emu((DECK_WIDTH - width) / 2),
      y: emu(((this.slide?.heightPx ?? 0) - height) / 2),
      cx: emu(width),
      cy: emu(height),
    };
    this.insert([{ op: "addTable", ...this.at(), rows, cols, offset }]);
  }
  /** 그림을 가운데에(at이 있으면 그 자리에) 넣는다. 그림을 고르고 있으면 그 그림을 바꾼다. */
  addPicture(bytes: Uint8Array, ext: string, size: { width: number; height: number }, at?: { x: number; y: number }) {
    const { selected, pick } = this.state;
    if (!at && pick?.kind === "picture" && selected.length === 1) {
      this.deck.run([{ op: "replacePicture", ...this.at(selected[0]), bytes, ext }]);
      return;
    }
    const slide = this.slide!;
    const fit = Math.min(1, (slide.widthPx * 0.6) / size.width, (slide.heightPx * 0.7) / size.height);
    const [w, h] = [size.width * fit, size.height * fit];
    const { emu } = this.deck;
    const { x, y } = at ?? { x: slide.widthPx / 2, y: slide.heightPx / 2 };
    this.insert([{ op: "addPicture", ...this.at(), bytes, ext, offset: { x: emu(x - w / 2), y: emu(y - h / 2), cx: emu(w), cy: emu(h) } }]);
  }
  /** 고른 그림의 원본과 지금 자른 자리. 자를 수 있는 그림 하나가 아니면 null */
  cropping(): { src: string; rect: TCrop } | null {
    const node = this.state.selected.length === 1 && !this.state.group ? this.node(this.state.selected[0]!) : undefined;
    if (node?.type !== "picture") return null;
    const { dataUrl, srcRect } = node as PictureRenderNode;
    return dataUrl ? { src: dataUrl, rect: srcRect ?? WHOLE_PICTURE } : null;
  }
  /** 그림을 자른다. 보이던 부분의 크기는 그대로 두고 틀을 줄이거나 넓힌다. */
  crop(rect: TCrop) {
    const old = this.cropping()?.rect;
    const [id] = this.state.selected;
    if (!old || !id) return;
    const { box } = this.node(id)!;
    const { emu } = this.deck;
    const [w, h] = [box.w / (1 - old.l - old.r), box.h / (1 - old.t - old.b)];
    this.deck.run([
      {
        op: "setPictureSrcRect",
        ...this.at(id),
        srcRect: rect,
        box: {
          x: emu(box.x + (rect.l - old.l) * w),
          y: emu(box.y + (rect.t - old.t) * h),
          cx: emu(w * (1 - rect.l - rect.r)),
          cy: emu(h * (1 - rect.t - rect.b)),
        },
      },
    ]);
  }
  /** 고른 것에 링크를 건다. null이면 푼다. */
  setLink(goal: TGoal | null) {
    this.settle();
    const link = goal && ("url" in goal ? { kind: "url", url: goal.url } : { kind: "slide", slideIndex: goal.page });
    this.each("setLink", { link });
  }
  /** 고른 것에 걸린 링크 */
  link = (): TGoal | null => {
    const { page, selected } = this.state;
    return this.deck.facts(page).links.find(({ id }) => id === selected[0])?.goal ?? null;
  };

  /* ── 차트 ── */

  /** 고른 차트의 자료. 여기서 넣은 차트가 아니면 null */
  chart = (): TChartData | null => {
    const { page, selected } = this.state;
    return selected.length === 1 ? readChart(this.deck.element(page, selected[0]!)) : null;
  };
  /** 고른 차트를 고치거나, 고른 차트가 없으면 가운데에 새로 넣는다 */
  putChart({ kind, title, categories, series }: TChartData) {
    if (this.chart()) {
      const [id] = this.state.selected;
      this.deck.run([{ op: "setChart", ...this.at(id), patch: { kind, title, categories, series } }]);
      return;
    }
    const { emu } = this.deck;
    const { widthPx, heightPx } = this.slide!;
    const [w, h] = [widthPx * 0.6, heightPx * 0.6];
    const offset = { x: emu((widthPx - w) / 2), y: emu((heightPx - h) / 2), cx: emu(w), cy: emu(h) };
    this.insert([{ op: "addChart", ...this.at(), kind, title, categories, series, offset }]);
  }

  remove() {
    const { cells } = this.state;
    if (cells) return this.patchCells(cells, { clearText: true });
    this.settle();
    return void this.each("deleteElement", {});
  }
  copy() {
    const { page, selected } = this.state;
    const items = this.deck.copy(page, selected);
    if (items.length) this.clip = { items, page, times: 0 };
    return items.length > 0;
  }
  paste() {
    if (!this.clip) return;
    const { page } = this.state;
    if (page !== this.clip.page) this.clip = { ...this.clip, page, times: -1 };
    this.clip.times += 1;
    const shift = this.clip.times * PASTE_SHIFT;
    const created = this.deck.paste(page, this.clip.items, { x: shift, y: shift });
    if (created) this.set({ selected: created, group: null, cells: null });
  }
  duplicate = (ids: readonly string[] = this.state.selected, shift = { x: PASTE_SHIFT, y: PASTE_SHIFT }) => {
    this.settle();
    const { page } = this.state;
    const created = this.deck.paste(page, this.deck.copy(page, ids), shift);
    if (created) this.set({ selected: created, group: null, cells: null });
  };

  /* ── 표 ── */

  table(kind: "insert-row" | "delete-row" | "insert-col" | "delete-col") {
    this.settle();
    const { cells, selected, page } = this.state;
    const id = cells?.sourceId ?? selected[0];
    const table = id && (this.node(id) as TableRenderNode);
    if (!table || table.type !== "table") return;
    const last = cells?.cells[cells.cells.length - 1] ?? table.cells[table.cells.length - 1]!;
    const before = this.slide!.nodes.map(({ sourceId }) => sourceId);
    this.deck.run([{ op: "tableStructure", target: { slide: page, el: id }, kind, index: kind.endsWith("row") ? last.row : last.col }]);
    // 줄을 바꾸면 표의 번호가 새로 매겨질 수 있다
    const now = this.slide!.nodes[before.indexOf(id)]?.sourceId;
    if (now) this.set({ selected: [now], cells: null });
  }
  /** 고른 칸들을 하나로 합치거나, 합친 칸을 나눈다. 한 줄이나 한 열로 이어진 칸만 합칠 수 있다. */
  mergeCells() {
    this.settle();
    const { cells, pick } = this.state;
    if (!cells || !pick?.merge) return;
    const { sourceId } = cells;
    const [first] = cells.cells;
    const at = { op: "tableMerge", ...this.at(sourceId), row: first!.row, col: first!.col };
    const place = this.slide!.nodes.findIndex((node) => node.sourceId === sourceId);
    const kind = pick.merge === "split" ? "split" : cells.cells.every(({ row }) => row === first!.row) ? "merge-right" : "merge-down";
    const times = kind === "split" ? 1 : cells.cells.length - 1;
    if (!this.deck.run(Array.from({ length: times }, () => ({ ...at, kind })))) return;
    this.set({ selected: [this.slide!.nodes[place]!.sourceId], cells: null });
  }
  resizeColumn = (id: string, col: number, width: number) =>
    void this.deck.run([{ op: "setTableColWidth", ...this.at(id), col, wEmu: this.deck.emu(width) }]);
  resizeRow = (id: string, row: number, height: number) =>
    void this.deck.run([{ op: "setTableRowHeight", ...this.at(id), row, hEmu: this.deck.emu(height) }]);

  /* ── 쪽 ── */

  addPage(layout: string) {
    this.settle();
    const { page } = this.state;
    if (this.deck.addPage(page, layout)) this.goTo(page + 1);
  }
  duplicatePage(page = this.state.page) {
    this.settle();
    if (this.deck.run([{ op: "duplicateSlide", target: { slide: page } }])) this.goTo(page + 1);
  }
  removePage(page = this.state.page) {
    this.settle();
    if (this.state.slides.length > 1 && this.deck.run([{ op: "deleteSlide", target: { slide: page } }]))
      this.goTo(Math.min(page, this.deck.slides.length - 1));
  }
  movePage(from: number, to: number) {
    this.settle();
    if (from !== to && this.deck.run([{ op: "moveSlide", target: { slide: from }, to }])) this.goTo(to);
  }
  setBackground(color: string | null) {
    this.settle();
    this.deck.run([{ op: "setBackground", ...this.at(), ...(color ? { kind: "solid", color } : { kind: "reset" }) }]);
  }

  notes = (page = this.state.page) => this.deck.facts(page).notes;
  setNotes(text: string, page = this.state.page) {
    if (text !== this.notes(page)) this.deck.run([{ op: "setNotes", target: { slide: page }, text }]);
  }
  /** 이 쪽이 나올 때의 움직임 */
  turn = (page = this.state.page) => this.deck.facts(page).turn;
  setTurn(kind: TTurn, everywhere = false) {
    this.settle();
    const { page, slides } = this.state;
    const pages = everywhere ? slides.map((_, index) => index) : [page];
    this.deck.run(pages.map((slide) => ({ op: "setTransition", target: { slide }, kind })));
  }
  isNumbered = () => !!this.deck.ask((opened) => footerOf(opened, this.state.page))?.slideNum;
  /** 모든 쪽에 쪽 번호를 넣거나 뺀다. 파일에 있던 바닥글과 날짜는 둔다. */
  togglePageNumbers() {
    this.settle();
    const now = this.deck.ask((opened) => footerOf(opened, this.state.page));
    if (now) this.deck.run([{ op: "applyHeaderFooter", settings: { ...now, slideNum: !now.slideNum } }]);
  }

  /** Alter가 읽을 모습. 아직 아무것도 없으면 null */
  view() {
    this.settle();
    return this.deck.view(this.state.page);
  }
  /**
   * Alter의 초안을 지금 쪽 뒤에 넣거나, 고치는 초안이면 있는 쪽을 고친다.
   * undo는 그 뒤로 고친 것이 없을 때만 되돌리고, 되돌렸는지 준다.
   */
  async insertDraft(draft: TDeckDraft, pictures: TDraftPictures) {
    this.settle();
    const placed = draft.edits ? await this.deck.editDraft(draft, pictures) : await this.deck.insertDraft(this.state.page, draft, pictures);
    if (!placed) return null;
    if (placed.page >= 0) this.goTo(placed.page);
    const { page: _page, ...done } = placed;
    return { ...done, undo: this.undoing() };
  }
  /** 방금 한 일을 되돌리는 것. 그 뒤로 고친 것이 있으면 하지 않고 false */
  undoing() {
    const mark = this.deck.mark();
    return () => {
      this.settle();
      if (this.deck.mark() !== mark) return false;
      this.undo();
      return true;
    };
  }

  /* ── 스타일 ── */

  worn() {
    this.settle();
    return this.deck.worn();
  }
  wear = (pages: readonly TDress[], trying = false) => this.deck.wear(pages, trying);
  takeOff = () => this.deck.takeOff();
  fitted = (pages: readonly TDress[]) => this.deck.fitted(pages);

  undo() {
    this.settle();
    this.deck.undo();
  }
  redo() {
    this.settle();
    this.deck.redo();
  }
}
