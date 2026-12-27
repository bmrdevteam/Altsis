import type { Op } from "@genoffice/pptx-ops";
import type { TableRenderNode } from "@genoffice/pptx-render";
import { isLineDrawKind, type DrawRect } from "ieum/apps/slides/src/renderer/draw-shape.ts";
import {
  buildPatchedCellParagraphs,
  type CellParagraphPatch,
  type TableCellSelection,
} from "ieum/apps/slides/src/renderer/table-selection.ts";
import {
  applySelectionParagraphFormat,
  resizeSelectionFont,
  restoreEditSelection,
  setSelectionFontSizePt,
} from "ieum/apps/slides/src/renderer/TextEditOverlay.tsx";
import { textBoxInsertSpec } from "ieum/apps/slides/src/renderer/textbox-insert.ts";
import { DeckDesk } from "./desk";
import type { TDeckDraft, TDraftPictures } from "./draft/types";
import { findNode, type TAlign } from "./pick";
import { DECK_WIDTH, type TClip } from "./session";
import type { TDress } from "./wear/types";

export type TBox = { x: number; y: number; w: number; h: number; rotationDeg: number };
type TWhere = "front" | "back" | "forward" | "backward";
type TEdge = "left" | "centerH" | "right" | "top" | "centerV" | "bottom";

const PASTE_SHIFT = 16;
const EMU_PER_PT = 12700;
/** 도구가 시키는 일을 작업(op)으로 바꿔 Deck에 넘긴다 */
export class DeckController extends DeckDesk {
  private clip: { items: TClip; page: number; times: number } | null = null;

  /* ── 모양 ── */

  /** 글을 치는 동안이면 고른 글자에, 칸을 골랐으면 그 칸에, 아니면 고른 요소 전체에 */
  private format(typing: () => void, cell: CellParagraphPatch, op: Op) {
    const { cells, pick } = this.state;
    if (pick?.typing) {
      const active = document.activeElement;
      if (!(active instanceof HTMLElement && active.isContentEditable)) restoreEditSelection();
      typing();
      return this.set({});
    }
    if (cells) return this.patchCells(cells, cell);
    const { op: name, ...fields } = op;
    return void this.each(name, fields);
  }
  private patchCells({ sourceId, cells }: TableCellSelection, patch: CellParagraphPatch) {
    const table = this.node(sourceId) as TableRenderNode | undefined;
    const ops = cells.flatMap(({ row, col }): Op[] => {
      const cell = table?.cells.find((item) => item.row === row && item.col === col);
      const paragraphs = cell && buildPatchedCellParagraphs(cell, this.slide!.scale, patch);
      return paragraphs ? [{ op: "setTableCell", ...this.at(sourceId), row, col, paragraphs }] : [];
    });
    this.deck.run(ops);
  }
  toggle(name: "bold" | "italic" | "underline") {
    const on = !this.state.pick?.[name];
    this.format(() => document.execCommand(name), { [name]: on }, { op: "setFont", font: { [name]: on } });
  }
  resizeText(step: 1 | -1) {
    const fontSizeStep = { dir: step, mode: "ladder" as const };
    this.format(() => resizeSelectionFont(step), { fontSizeStep }, { op: "setFont", font: { fontSizeStep } });
  }
  setSize(size: number) {
    this.format(() => setSelectionFontSizePt(size), { fontSizePt: size }, { op: "setFont", font: { fontSizePt: size } });
  }
  setColor(color: string) {
    const paint = () => {
      document.execCommand("styleWithCSS", false, "true");
      document.execCommand("foreColor", false, color);
    };
    this.format(paint, { color }, { op: "setFont", font: { color } });
  }
  setAlign(align: TAlign) {
    const command = { left: "justifyLeft", center: "justifyCenter", right: "justifyRight", justify: "justifyFull" }[align];
    this.format(() => document.execCommand(command), { align }, { op: "setParagraphFormat", format: { align } });
  }
  toggleBullet() {
    const bullet = this.state.pick?.bullet ? "none" : "char";
    this.format(() => applySelectionParagraphFormat({ bullet }), { bullet }, { op: "setParagraphFormat", format: { bullet } });
  }
  setFill(color: string | null) {
    this.settle();
    const { cells } = this.state;
    if (this.state.pick?.kind === "table") {
      const target = cells?.sourceId ?? this.state.selected[0]!;
      this.deck.run([{ op: "setTableStyle", ...this.at(target), shadingColor: color ?? "none" }]);
    } else this.each("setFill", { fill: color ?? "none" });
  }
  setStroke(color: string | null, points = 1.5) {
    this.settle();
    this.each("setStroke", { stroke: color && { color, widthEmu: Math.round(points * EMU_PER_PT) } });
  }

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
