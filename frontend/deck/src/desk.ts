import type { RenderNode, RenderSlide } from "@genoffice/pptx-render";
import type { EditingCellState, EditingState } from "ieum/apps/slides/src/renderer/action-context.ts";
import type { TableCellSelection } from "ieum/apps/slides/src/renderer/table-selection.ts";
import { extractParagraphs, restoreEditSelection } from "ieum/apps/slides/src/renderer/TextEditOverlay.tsx";
import { findNode, pickOf, type TPick } from "./pick";
import type { Deck } from "./session";
import { editorOf, tidy } from "./typing";

export type TDeckState = {
  page: number;
  slides: readonly RenderSlide[];
  selected: readonly string[];
  /** 두 번 눌러 들어간 묶음 */
  group: string | null;
  editing: EditingState | null;
  cell: EditingCellState | null;
  cells: TableCellSelection | null;
  /** 그리려고 고른 모양 */
  drawing: string | null;
  pick: TPick | null;
  canUndo: boolean;
  canRedo: boolean;
};

/**
 * 발표 화면의 상태. 어느 슬라이드에서 무엇을 고르고 무엇을 치고 있는지 든다.
 * React를 모른다. 캔버스와 도구 줄이 getState를 읽고 subscribe로 바뀜을 듣는다.
 */
export class DeckDesk {
  protected state: TDeckState;
  private listeners = new Set<() => void>();
  private cellSession = 1;
  private stop: () => void;

  constructor(
    readonly deck: Deck,
    private onEdit: () => void = () => undefined,
  ) {
    this.state = {
      page: 0,
      slides: deck.slides,
      selected: [],
      group: null,
      editing: null,
      cell: null,
      cells: null,
      drawing: null,
      pick: null,
      canUndo: false,
      canRedo: false,
    };
    this.stop = deck.subscribe(() => {
      if (!deck.isTrying()) this.onEdit();
      this.set({});
    });
  }

  getState = () => this.state;
  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  };
  dispose() {
    this.stop();
    this.listeners.clear();
  }

  /** 상태를 바꾼다. 없어진 쪽과 요소는 여기서 한 번에 정리한다. */
  set(next: Partial<TDeckState>) {
    const { slides } = this.deck;
    const merged = { ...this.state, ...next, slides, canUndo: this.deck.canUndo(), canRedo: this.deck.canRedo() };
    merged.page = Math.max(0, Math.min(merged.page, slides.length - 1));
    const slide = slides[merged.page];
    if (merged.group && !findNode(slide, merged.group)) merged.group = null;
    merged.selected = merged.selected.filter((id) => findNode(slide, id, merged.group));
    if (merged.cells && !findNode(slide, merged.cells.sourceId)) merged.cells = null;
    if (merged.cell && !findNode(slide, merged.cell.sourceId)) merged.cell = null;
    if (merged.editing && !findNode(slide, merged.editing.sourceId, merged.group)) merged.editing = null;
    const nodes = merged.selected.flatMap((id) => findNode(slide, id, merged.group) ?? []);
    merged.pick = slide ? pickOf(nodes, merged.cells?.cells ?? null, slide.scale, !!(merged.editing || merged.cell)) : null;
    this.state = merged;
    this.listeners.forEach((listener) => listener());
  }

  get slide(): RenderSlide | undefined {
    return this.state.slides[this.state.page];
  }
  node = (id: string): RenderNode | undefined => findNode(this.slide, id, this.state.group);
  protected at = (el?: string) => ({
    target: { slide: this.state.page, ...(el && { el }) },
    ...(el && this.inGroup(el) && { group: this.state.group }),
  });
  protected inGroup = (id: string) => !!this.state.group && !this.slide?.nodes.some(({ sourceId }) => sourceId === id);
  protected each = (op: string, fields: object) =>
    this.deck.run(
      this.state.selected.map((id) => ({ op, ...this.at(id), ...fields })),
      { each: true },
    );

  /* ── 고르기 ── */

  goTo(page: number) {
    this.settle();
    this.set({ page, selected: [], group: null, editing: null, cell: null, cells: null, drawing: null });
  }
  select = (id: string | null, additive = false) => {
    const { selected, group } = this.state;
    if (id === null) return this.set({ selected: [], group: null, cells: null });
    const next = !additive ? [id] : selected.includes(id) ? selected.filter((item) => item !== id) : [...selected, id];
    const inside = group && findNode(this.slide, id, group) && this.inGroup(id);
    return this.set({ selected: next, group: inside ? group : null, cells: this.state.cells?.sourceId === id ? this.state.cells : null });
  };
  selectAll = () =>
    this.set({
      selected: (this.slide?.nodes ?? []).filter(({ decoration }) => !decoration).map(({ sourceId }) => sourceId),
      group: null,
      cells: null,
    });

  /* ── 글 치기 ── */

  edit = (editing: EditingState) =>
    this.set({
      selected: [editing.sourceId],
      editing: this.inGroup(editing.sourceId) ? { ...editing, groupId: this.state.group! } : editing,
      cell: null,
      cells: null,
    });
  editCell = (cell: Omit<EditingCellState, "session">) =>
    this.set({ selected: [cell.sourceId], editing: null, cells: null, cell: { ...cell, session: this.cellSession++ } });
  commitText = (typed: unknown[], editing: EditingState) => {
    const paragraphs = tidy(typed);
    const blank = (paragraphs as { runs: { text: string }[] }[]).every(({ runs }) => runs.every(({ text }) => !text));
    if (this.state.editing === editing) this.set({ editing: null });
    if (editing.discardIfEmpty && blank) this.deck.run([{ op: "deleteElement", ...this.at(editing.sourceId) }]);
    else this.deck.run([{ op: "setText", ...this.at(editing.sourceId), paragraphs }]);
  };
  cancelText = (editing: EditingState) => {
    if (this.state.editing === editing) this.set({ editing: null });
    // 아무것도 쓰지 않고 떠난 새 글 상자는 남기지 않는다
    if (editing.discardIfEmpty) this.deck.run([{ op: "deleteElement", ...this.at(editing.sourceId) }]);
  };
  commitCell = (paragraphs: unknown[] | null, { sourceId, row, col, session }: EditingCellState, keep = false) => {
    if (!keep && this.state.cell?.session === session) this.set({ cell: null });
    if (paragraphs) this.deck.run([{ op: "setTableCell", ...this.at(sourceId), row, col, paragraphs: tidy(paragraphs) }]);
  };
  /** 치던 글을 마친다 */
  settle() {
    if (!this.state.editing && !this.state.cell) return;
    const active = document.activeElement;
    if (!(active instanceof HTMLElement && active.isContentEditable)) restoreEditSelection();
    (document.activeElement as HTMLElement | null)?.blur?.();
    // 화면이 사라지는 중이면 React가 초점이 떠난 일을 알려 주지 않는다. 글 칸에서 바로 읽는다.
    const { editing, cell } = this.state;
    const typed = editorOf();
    if (!typed || !(editing || cell)) return;
    const paragraphs = extractParagraphs(typed, Number(typed.dataset.norm) || 1);
    if (editing) this.commitText(paragraphs, editing);
    else this.commitCell(paragraphs, cell!);
  }
}
