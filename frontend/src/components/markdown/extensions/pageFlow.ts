/**
 * 쪽 보기에서 글을 종이마다 나눈다. 넘어갈 자리에 빈 칸(장식)을 끼워 다음 글을 다음 종이의 첫 줄로 민다.
 * 장식이라 문서와 저장 문자열은 그대로이고, 빈 칸은 쪽 보기 밖(인쇄 사본 등)에서는 보이지 않는다(markdown.module.scss).
 */
import type { Node as PMNode } from "@tiptap/pm/model";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { Decoration, DecorationSet, EditorView } from "@tiptap/pm/view";
import { pageSize } from "utils/pageSetup";
import { pageBreaks, TPageBox, TPaper } from "../pageBreaks";
import { documentPageSetup } from "./pageNodes";

/** 글을 종이로 나눈 동안 편집기 뿌리 요소에 붙는 표시 */
const FLOW_ATTR = "data-page-flow";
/** 재는 동안만 붙는다. 끼워 둔 빈 칸을 접어 원래 자리를 잰다. */
const MEASURE_ATTR = "data-page-measure";
export const PAGE_GAP_ATTR = "data-page-gap";
/** markdown.module.scss의 쪽 보기와 같은 너비. 좁은 화면은 종이로 나누지 않는다. */
const WIDE = "(min-width: 860px)";
const PX_PER_MM = 96 / 25.4;
const GAP = 16;
/** 문서가 커서 재는 데 이보다 오래 걸리면 잠깐 쉰 뒤에 잰다(ms) */
const SLOW = 12;
const REST = 200;

/** 아이가 위에서 아래로 놓이는 것. 그 사이에서 쪽을 넘길 수 있다. */
const STACKS = new Set(["bulletList", "orderedList", "taskList", "listItem", "taskItem", "blockquote"]);

/** place: 빈 칸을 끼울 자리, pos: 다음 쪽의 첫 상자가 될 노드 */
type TUnit = { place: number; pos: number; kind: "block" | "row"; box: TPageBox; element: Element };
type TGap = { place: number; kind: "block" | "row" | "line" };

type TFlow = { gaps: TGap[]; set: DecorationSet };

const key = new PluginKey<TFlow>("pageFlow");

const gapElement = (kind: TGap["kind"]) => {
  const element = document.createElement(kind === "row" ? "tr" : kind === "line" ? "span" : "div");
  element.setAttribute(PAGE_GAP_ATTR, kind);
  element.contentEditable = "false";
  element.setAttribute("aria-hidden", "true");
  if (kind === "row") element.appendChild(document.createElement("td")).colSpan = 1000;
  return element;
};
const gapSet = (doc: PMNode, gaps: TGap[]) =>
  DecorationSet.create(
    doc,
    gaps.map(({ place, kind }, at) => Decoration.widget(place, () => gapElement(kind), { side: -1, key: `page-${at}-${kind}`, ignoreSelection: true })),
  );

/** 글의 줄마다의 자리 */
const linesOf = (element: Element) => {
  const range = document.createRange();
  range.selectNodeContents(element);
  const lines: { top: number; bottom: number }[] = [];
  Array.from(range.getClientRects())
    .filter(({ height }) => height > 0)
    .sort((a, b) => a.top - b.top)
    .forEach(({ top, bottom }) => {
      const last = lines[lines.length - 1];
      if (last && top < (last.top + last.bottom) / 2) last.bottom = Math.max(last.bottom, bottom);
      else lines.push({ top, bottom });
    });
  return lines;
};

const unitsOf = (view: EditorView): TUnit[] => {
  const units: TUnit[] = [];
  const add = (node: PMNode | null, pos: number, place: number, kind: TUnit["kind"], element: Node | null, last = element) => {
    if (!(element instanceof Element) || !(last instanceof Element)) return;
    const { top, width } = element.getBoundingClientRect();
    const { bottom } = last.getBoundingClientRect();
    if (!width || (bottom <= top && node?.type.name !== "pageBreak")) return;
    units.push({
      place,
      pos,
      kind,
      element,
      box: {
        top,
        bottom,
        heading: node?.type.name === "heading",
        cut: node?.type.name === "pageBreak",
        lines: node?.isTextblock ? () => linesOf(element) : undefined,
      },
    });
  };
  /** lead: 첫 아이 앞에서 넘기면 묶음 앞에서 넘긴다(목록의 점만 앞 쪽에 남지 않게) */
  const walk = (parent: PMNode, start: number, lead?: number) =>
    parent.forEach((node, offset, index) => {
      const pos = start + offset;
      const place = index === 0 && lead !== undefined ? lead : pos;
      if (STACKS.has(node.type.name)) walk(node, pos + 1, place);
      else if (node.type.name === "table") addRows(node, pos + 1, place);
      else add(node, pos, place, "block", view.nodeDOM(pos));
    });
  /** 세로로 합친 칸이 걸친 행은 함께 움직인다 */
  const addRows = (table: PMNode, start: number, lead: number) => {
    let joined = 0;
    let head: { pos: number; place: number; kind: TUnit["kind"] } | null = null;
    table.forEach((row, offset, index) => {
      const pos = start + offset;
      head ??= { pos, place: index ? pos : lead, kind: index ? "row" : "block" };
      row.forEach((cell) => {
        joined = Math.max(joined, Number(cell.attrs.rowspan) || 1);
      });
      joined -= 1;
      if (joined > 0 && index < table.childCount - 1) return;
      add(null, head.pos, head.place, head.kind, view.nodeDOM(head.pos), view.nodeDOM(pos));
      head = null;
      joined = 0;
    });
  };
  walk(view.state.doc, 0);
  const notes = view.dom.querySelector(":scope > [data-footnotes]");
  const { size } = view.state.doc.content;
  if (notes) add(null, size, size, "block", notes);
  return units;
};

/** 줄이 시작하는 자리. 화면 밖의 글도 찾아야 해서 좌표로 묻지 않고 절반씩 좁힌다. */
const lineStart = (view: EditorView, pos: number, top: number) => {
  let low = pos + 1;
  let high = pos + 1 + (view.state.doc.nodeAt(pos)?.content.size ?? 0);
  while (low < high) {
    const middle = (low + high) >> 1;
    const at = view.coordsAtPos(middle, 1);
    if ((at.top + at.bottom) / 2 > top) high = middle;
    else low = middle + 1;
  }
  return low;
};

class PageFlow {
  private frame = 0;
  private timer = 0;
  private slow = false;
  /** 방금 친 글이 다음 쪽으로 넘어가면 커서를 따라간다 */
  private follow = false;
  private readonly root: HTMLElement | null;
  private readonly wide = typeof window.matchMedia === "function" ? window.matchMedia(WIDE) : null;
  private readonly sizes = typeof ResizeObserver === "function" ? new ResizeObserver(() => this.plan()) : null;
  private watched = new Set<Element>();

  constructor(private readonly view: EditorView) {
    this.root = view.dom.closest("[data-editor-root]");
    this.wide?.addEventListener("change", this.plan);
    view.dom.addEventListener("compositionend", this.plan);
    view.dom.addEventListener("load", this.plan, true);
    document.fonts?.ready.then(this.plan);
    this.plan();
  }

  update(view: EditorView, before: EditorView["state"]) {
    if (before.doc.eq(view.state.doc)) return;
    this.follow = this.follow || view.hasFocus();
    this.plan();
  }

  destroy() {
    window.cancelAnimationFrame(this.frame);
    window.clearTimeout(this.timer);
    this.wide?.removeEventListener("change", this.plan);
    this.view.dom.removeEventListener("compositionend", this.plan);
    this.view.dom.removeEventListener("load", this.plan, true);
    this.sizes?.disconnect();
    this.root?.removeAttribute(FLOW_ATTR);
  }

  private readonly plan = () => {
    window.cancelAnimationFrame(this.frame);
    window.clearTimeout(this.timer);
    const ask = () => {
      this.frame = window.requestAnimationFrame(this.run);
    };
    if (this.slow) this.timer = window.setTimeout(ask, REST);
    else ask();
  };

  private readonly run = () => {
    const { view, root } = this;
    // 한글을 조합하는 동안 화면을 바꾸면 글자가 깨진다. 조합이 끝나면 다시 부른다.
    if (view.isDestroyed || !root || view.composing) return;
    if (!this.wide?.matches || !view.dom.offsetWidth) {
      root.removeAttribute(FLOW_ATTR);
      this.place([]);
      return;
    }
    const began = performance.now();
    this.flow(root);
    this.slow = performance.now() - began > SLOW;
  };

  private flow(root: HTMLElement) {
    const { view } = this;
    const { height, top: margin } = pageSize(documentPageSetup(view.state.doc));
    const paper: TPaper = { height: height * PX_PER_MM, margin: margin * PX_PER_MM, gap: GAP };

    root.setAttribute(MEASURE_ATTR, "");
    const units = unitsOf(view);
    const { breaks, pages } = pageBreaks(units.map(({ box }) => box), paper);
    const gaps = breaks.map(({ at, line }): TGap => {
      const { place, pos, kind, box } = units[at];
      const start = line === undefined ? undefined : box.lines?.()[line];
      return start ? { place: lineStart(view, pos, start.top), kind: "line" } : { place, kind };
    });
    root.removeAttribute(MEASURE_ATTR);

    root.style.setProperty("--page-count", String(pages));
    root.style.setProperty("--page-gap", `${GAP}px`);
    root.setAttribute(FLOW_ATTR, "");
    const moved = this.place(gaps);

    // 빈 칸의 높이를 맞춘다. 한 번에 재고 한 번에 쓴다.
    const elements = Array.from(view.dom.querySelectorAll<HTMLElement>(`[${PAGE_GAP_ATTR}]`));
    const origin = view.dom.getBoundingClientRect().top;
    let pushed = 0;
    const heights = breaks.map(({ at, top }, index) => {
      const now = elements[index]?.getBoundingClientRect().height ?? 0;
      const found = gaps[index].kind === "line" ? view.coordsAtPos(gaps[index].place, 1) : this.elementOf(units[at]).getBoundingClientRect();
      const more = top - (found.top - origin) - pushed;
      pushed += more;
      return Math.abs(more) < 0.5 ? null : Math.max(0, now + more);
    });
    heights.forEach((value, index) => {
      if (value !== null && elements[index]) elements[index].style.height = `${value}px`;
    });

    this.watch();
    if (moved && this.follow) view.dispatch(view.state.tr.scrollIntoView().setMeta("addToHistory", false));
    this.follow = false;
  }

  /** 빈 칸을 끼우면 편집기가 요소를 새로 만들 수 있다 */
  private elementOf({ pos, element }: TUnit): Element {
    if (element.isConnected) return element;
    const now = this.view.nodeDOM(pos);
    return now instanceof Element ? now : element;
  }

  /** @returns 자리가 바뀌었는가 */
  private place(gaps: TGap[]): boolean {
    const { state } = this.view;
    const now = key.getState(state)?.gaps ?? [];
    if (now.length === gaps.length && now.every(({ place, kind }, at) => place === gaps[at].place && kind === gaps[at].kind)) return false;
    this.view.dispatch(state.tr.setMeta(key, gaps).setMeta("addToHistory", false));
    return true;
  }

  /** 그림이나 표의 크기가 나중에 바뀌면 다시 나눈다 */
  private watch() {
    const blocks = new Set(Array.from(this.view.dom.children).filter((child) => !child.hasAttribute(PAGE_GAP_ATTR)));
    this.watched.forEach((one) => !blocks.has(one) && this.sizes?.unobserve(one));
    blocks.forEach((one) => !this.watched.has(one) && this.sizes?.observe(one));
    this.watched = blocks;
  }
}

export const PAGE_FLOW = key;
export const pageFlow = () =>
  new Plugin<TFlow>({
    key,
    state: {
      init: () => ({ gaps: [], set: DecorationSet.empty }),
      apply(tr, value) {
        const gaps: TGap[] | undefined = tr.getMeta(key);
        if (gaps) return { gaps, set: gapSet(tr.doc, gaps) };
        if (!tr.docChanged) return value;
        return { gaps: value.gaps.map((gap) => ({ ...gap, place: tr.mapping.map(gap.place, -1) })), set: value.set.map(tr.mapping, tr.doc) };
      },
    },
    props: { decorations: (state) => key.getState(state)?.set },
    view: (view) => new PageFlow(view),
  });
