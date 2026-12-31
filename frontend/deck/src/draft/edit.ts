import type { SlideElement, TableElement, TextElement } from "@genoffice/pptx-engine";
import type { Op } from "@genoffice/pptx-ops";
import type { RenderNode, ShapeRenderNode } from "@genoffice/pptx-render";
import { coverCropFractions } from "ieum/packages/pipelines/src/slides/cover-crop.ts";
import { findNode, pickOf } from "../pick";
import type { Deck } from "../session";
import { broken, notesOps, type TBundle } from "./build";
import { cellsOf, lineOf } from "./read";
import type { TDeckEdit, TDraftPictures, TDraftStyle } from "./types";

type TRuns = NonNullable<TextElement["text"]>["paragraphs"][number]["runs"];
type TOf<K extends TDeckEdit["op"]> = Extract<TDeckEdit, { op: K }>;
type TItemOp = TOf<"text" | "rows" | "style" | "box" | "remove">;
/** 고칠 요소가 지금 있는 자리 */
type TSpot = { slide: number; node: RenderNode; element: SlideElement; target: Pick<Op, "target" | "group"> };
type TBox = [number, number, number, number];

/** 글이 칸을 넘을 때 줄이는 가장 작은 글자 크기(pt) */
const SMALLEST = 14;
const PAGE_BOTTOM = 700;
/** 파일에 적으며 생기는 어긋남(px) */
const NEAR = 1.5;

/** 굵게 표시한 글(**)을 조각으로 */
const partsOf = (line: string) =>
  line
    .split(/(\*\*.+?\*\*)/)
    .filter(Boolean)
    .map((part) => (/^\*\*.+\*\*$/.test(part) ? { text: part.slice(2, -2), bold: true } : { text: part, bold: false }));

/** 새 줄의 글자 모양은 그 자리에 있던 문단에서 온다. 바뀌지 않은 줄은 그대로 둔다. */
const paragraphsOf = (element: SlideElement, lines: string[]) => {
  const old = ((element as TextElement).text?.paragraphs ?? []).map(({ runs }) => ({ runs, line: lineOf(runs) }));
  const last = old.reduce((found, { line }, at) => (line ? at : found), -1);
  return lines.map((line, at) => {
    const kept = old[at]?.line === line ? at : old.findIndex((paragraph) => paragraph.line === line);
    if (kept >= 0) return { srcPara: kept, runs: old[kept]!.runs.map(({ text }, srcRun) => ({ text: text ?? "", srcRun })) };
    const from = old[at]?.line ? at : last;
    if (from < 0) return { runs: [{ text: line.replace(/\*\*/g, "") }] };
    const { runs } = old[from]!;
    const mixed = new Set(runs.filter(({ text }) => text?.trim()).map(({ bold }) => !!bold)).size > 1;
    const like = (wanted: boolean) => longest(runs, (run) => !!run.bold === wanted);
    const parts = partsOf(line);
    // 표시가 없는 줄은 그 문단에서 가장 긴 글의 모양을 따른다.
    if (parts.length === 1 && !parts[0]!.bold) return { srcPara: from, runs: [{ text: line, srcRun: longest(runs) }] };
    return {
      srcPara: from,
      runs: parts.map(({ text, bold }) => ({ text, srcRun: mixed ? like(bold) : longest(runs), ...((!mixed || bold) && bold && { bold }) })),
    };
  });
};
const longest = (runs: TRuns, fits: (run: TRuns[number]) => boolean = () => true) => {
  const at = runs.reduce((best, run, index) => (fits(run) && (best < 0 || run.text.length > runs[best]!.text.length) ? index : best), -1);
  return Math.max(at, 0);
};

/** 글이 차지하는 높이 */
const heightOf = (node: RenderNode) => {
  const { text } = node as ShapeRenderNode;
  return text ? text.contentHeight + text.insets.t + text.insets.b : 0;
};

/** 열린 발표 하나를 고친다. 가리킨 것이 없거나 엔진이 받지 않으면 그 일만 건너뛴다. */
export class DeckEdits {
  /** 고친 것과 건너뛴 것의 수 */
  changed = 0;
  skipped = 0;
  /** 새로 만들어 넣은 쪽 */
  added: string[] = [];
  private touched = new Set<string>();
  /** 새 쪽으로 바꾼 쪽 → 그 자리에 들어간 쪽들 */
  private became = new Map<string, string[]>();
  /** 어느 쪽 뒤에 이미 넣은 마지막 쪽 */
  private tail = new Map<string | null, string>();

  constructor(
    private deck: Deck,
    private built: { bundles: TBundle[]; notes?: string }[],
    private pictures: TDraftPictures,
    private numberAt?: TDraftStyle["numberAt"],
  ) {}

  /**
   * 쪽 안을 먼저 고치고, 쪽을 넣고 옮기고, 지우는 것은 마지막에 한다. 「3쪽 뒤에」의 3쪽을 함께 지우더라도 자리를 잃지 않는다.
   */
  run(ops: TDeckEdit[]) {
    const places = this.deck.slides.map(({ partPath }) => partPath!);
    const wasBroken = new Set(this.deck.slides.filter(broken).map(({ partPath }) => partPath));
    const steps: TDeckEdit["op"][][] = [["text", "rows", "style", "box", "picture", "background", "notes"], ["remove"], ["redo"], ["insert"], ["move"], ["delete"]];
    steps.forEach((kinds) =>
      ops.filter(({ op }) => kinds.includes(op)).forEach((op) => (this.apply(op) ? (this.changed += 1) : (this.skipped += 1))),
    );
    const seen = [...this.touched, ...this.added];
    if (!this.changed) return null;
    this.renumber(places);
    return {
      changed: this.changed,
      skipped: this.skipped,
      count: this.added.length,
      /** 글이 칸을 넘거나 겹친 쪽(1부터). 고치기 전부터 그랬던 쪽은 뺀다. */
      tight: this.deck.slides.flatMap((slide, at) =>
        seen.includes(slide.partPath!) && !wasBroken.has(slide.partPath!) && broken(slide) ? [at + 1] : [],
      ),
      /** 처음 바뀐 쪽(0부터) */
      page: this.deck.slides.findIndex(({ partPath }) => seen.includes(partPath!)),
    };
  }

  /** 쪽을 끼우거나 옮긴 뒤 스타일이 적어 둔 쪽 번호를 다시 적는다. 제 자리의 번호가 아니던 글은 선생님이 쓴 것이라 둔다. */
  private renumber(places: string[]) {
    const { numberAt } = this;
    if (!numberAt) return;
    this.deck.slides.forEach(({ partPath, nodes }, slide) => {
      const node = nodes.find(({ box }) => numberAt.some(({ x, y }) => Math.abs(box.x - x) < NEAR && Math.abs(box.y - y) < NEAR));
      const element = node?.sourceId ? this.deck.element(slide, node.sourceId) : undefined;
      const was = places.indexOf(partPath!);
      const said = element ? (element as TextElement).text?.paragraphs.map(({ runs }) => lineOf(runs)).join("") : "";
      const mark = String(slide + 1).padStart(2, "0");
      if (!said || !/^\d+$/.test(said) || said === mark || (was >= 0 && Number(said) !== was + 1)) return;
      const { sourceId, box } = node!;
      this.do([{ op: "setText", target: { slide, el: sourceId! }, paragraphs: paragraphsOf(element!, [mark]) }]);
      this.place(slide, sourceId!, [box.x, box.y, box.w, box.h]);
    });
  }

  private apply(op: TDeckEdit): boolean {
    switch (op.op) {
      case "picture":
        return this.touch(op.page, this.picture(op));
      case "background":
        return this.touch(op.page, this.at(op.page) >= 0 && this.do([{ op: "setBackground", target: { slide: this.at(op.page) }, kind: "solid", color: op.color }]));
      case "notes":
        return this.touch(op.page, this.at(op.page) >= 0 && this.do([{ op: "setNotes", target: { slide: this.at(op.page) }, text: op.lines.join("\n") }]));
      case "redo":
        return this.redo(op);
      case "insert":
        return this.insert(op);
      case "move":
        return this.move(op);
      case "delete":
        return this.delete(op.page);
      default: {
        const spot = this.spot(op.page, op.item, op.group);
        return !!spot && this.touch(op.page, this.item(op, spot));
      }
    }
  }
  private item(op: TItemOp, spot: TSpot): boolean {
    switch (op.op) {
      case "text":
        return this.text(op, spot);
      case "rows":
        return spot.element.type === "table" && this.rows(op, spot);
      case "style":
        return this.style(op, spot);
      case "box":
        return !op.group && this.place(spot.slide, op.item, op.box);
      case "remove":
        return this.do([{ op: "deleteElement", ...spot.target }]);
    }
  }

  private do = (ops: Op[]) => this.deck.run(ops) !== null;
  private touch(page: string, done: boolean) {
    if (done) this.touched.add(page);
    return done;
  }
  private at = (page: string) => this.deck.slides.findIndex(({ partPath }) => partPath === page);
  private spot(page: string, id: string, group?: string): TSpot | null {
    const slide = this.at(page);
    const node = findNode(this.deck.slides[slide], id, group ?? null);
    const element = this.deck.element(slide, id, group);
    return node && element ? { slide, node, element, target: { target: { slide, el: id }, ...(group && { group }) } } : null;
  }

  /* ── 요소 ── */

  private text({ page, item, group, lines }: TOf<"text">, { slide, node, element, target }: TSpot) {
    if (element.type !== "text" && element.type !== "shape") return false;
    const height = () => heightOf(this.spot(page, item, group)!.node);
    const { box } = node;
    const before = heightOf(node);
    // 글에 꼭 맞춘 칸은 글을 따라 커진다. 글보다 크게 잡아 둔 칸은 그 크기를 지킨다.
    const grows = (element as TextElement).text?.autofit === "resize" && before > box.h - 2;
    const room = grows ? Infinity : Math.max(box.h, before);
    const wasBroken = broken(this.deck.slides[slide]!);
    if (!this.do([{ op: "setText", ...target, paragraphs: paragraphsOf(element, lines) }])) return false;
    const over = () => height() > room + 1 || (!wasBroken && broken(this.deck.slides[slide]!));
    while (over() && this.smallest(page, item, group) > SMALLEST) {
      if (!this.do([{ op: "setFont", ...target, font: { fontSizeStep: { dir: -1, mode: "point" } } }])) break;
    }
    if (!grows && !group) this.place(slide, item, [box.x, box.y, box.w, box.h]);
    return true;
  }
  private place = (slide: number, el: string, box: TBox) => {
    const [x, y, cx, cy] = box.map(this.deck.emu);
    return this.do([{ op: "setTransform", target: { slide, el }, box: { x, y, cx, cy }, resizeTableGrid: true }]);
  };
  private smallest(page: string, item: string, group?: string) {
    const { slide, node } = this.spot(page, item, group)!;
    const { text } = node as ShapeRenderNode;
    const sizes = (text?.lines ?? []).flatMap(({ runs }) => runs.filter((run) => !run.isBullet && run.text.trim()).map((run) => run.fontSizePx));
    return sizes.length ? (Math.min(...sizes) * 72) / 96 / this.deck.slides[slide]!.scale : 0;
  }

  /** 표는 줄과 칸의 수를 맞춘 뒤 글이 달라진 칸만 고친다 */
  private rows({ page, rows }: TOf<"rows">, { slide, element, node }: TSpot) {
    const place = this.deck.model()[slide]!.elements.indexOf(element);
    // 줄을 바꾸면 표의 번호가 새로 매겨질 수 있다
    const table = () => this.deck.model()[slide]!.elements[place] as TableElement;
    const now = cellsOf(table());
    // 합친 칸이 있는 표는 줄과 칸을 넣고 뺄 수 없다
    const merged = table().rows.flat().some(({ merged: inside, gridSpan = 1, rowSpan = 1 }) => inside || gridSpan > 1 || rowSpan > 1);
    if (merged && (now.length !== rows.length || now[0]!.length !== rows[0]!.length)) return false;
    const resize = (have: number, want: number, unit: "row" | "col") => {
      for (let count = have; count !== want; count += Math.sign(want - have)) {
        const kind = `${want > have ? "insert" : "delete"}-${unit}`;
        if (!this.do([{ op: "tableStructure", target: { slide, el: table().id }, kind, index: count - 1 }])) return false;
      }
      return true;
    };
    if (!resize(now.length, rows.length, "row") || !resize(now[0]!.length, rows[0]!.length, "col")) return false;
    const cells = cellsOf(table());
    const el = table().id;
    this.deck.run(
      rows.flatMap((row, r) =>
        row.flatMap((text, col) =>
          cells[r]?.[col] === text ? [] : [{ op: "setTableCell", target: { slide, el }, row: r, col, paragraphs: [{ runs: [{ text }] }] }],
        ),
      ),
    );
    const { box } = this.spot(page, el)!.node;
    const room = Math.max(node.box.h, PAGE_BOTTOM - box.y);
    if (box.h > room) this.place(slide, el, [box.x, box.y, box.w, room]);
    return true;
  }

  private style({ size, color, bold, align, fill }: TOf<"style">, { element, target }: TSpot) {
    const font = { ...(size && { fontSizePt: size }), ...(color && { color }), ...(bold !== undefined && { bold }) };
    const ops: Op[] = [
      ...(Object.keys(font).length ? [{ op: "setFont", ...target, font }] : []),
      ...(align && element.type !== "table" ? [{ op: "setParagraphFormat", ...target, format: { align } }] : []),
      ...(fill && element.type !== "table" ? [{ op: "setFill", ...target, fill }] : []),
    ];
    return element.type !== "picture" && this.do(ops);
  }

  private picture({ page, item, box, picture: id }: TOf<"picture">) {
    const found = this.pictures.get(id);
    const slide = this.at(page);
    if (!found || slide < 0) return false;
    const { bytes, ext, width, height } = found;
    const node = item ? this.spot(page, item)?.node : undefined;
    if (item && node?.type !== "picture") return false;
    const frame: TBox | undefined = box ?? (node && [node.box.x, node.box.y, node.box.w, node.box.h]);
    if (!frame) return false;
    const [x, y, cx, cy] = frame.map(this.deck.emu);
    const [created] = (item ? [] : this.deck.run([{ op: "addPicture", target: { slide }, bytes, ext, offset: { x, y, cx, cy } }])) ?? [];
    const el = item ?? created;
    if (!el || (item && !this.do([{ op: "replacePicture", target: { slide, el }, bytes, ext }]))) return false;
    if (item && box) this.place(slide, el, box);
    // 틀은 그대로 두고 그림을 틀에 맞게 자른다
    this.do([{ op: "setPictureSrcRect", target: { slide, el }, srcRect: coverCropFractions(width, height, frame[2], frame[3]) }]);
    return true;
  }

  /* ── 쪽 ── */

  /** after 뒤에 새 쪽들을 넣고 그 쪽들의 번호를 준다. null이면 맨 앞 */
  private paste(pages: number[], after: string | null): string[] {
    const built = pages.flatMap((page) => this.built[page] ?? []);
    const bundles = built.flatMap((page) => page.bundles);
    if (!bundles.length || (after && this.at(after) < 0)) return [];
    const known = new Set(this.deck.slides.map(({ partPath }) => partPath));
    // 엔진은 늘 어느 쪽 뒤에 붙이므로, 맨 앞에 넣을 것은 첫 쪽 뒤에 붙인 뒤 옮긴다
    const at = after ? this.at(after) : 0;
    if (!this.do(bundles.map((bundle, index) => ({ op: "pasteSlide", afterIndex: at + index, bundle })))) return [];
    const added = this.deck.slides.flatMap(({ partPath }) => (known.has(partPath) ? [] : [partPath!]));
    const notes = notesOps(built.map((page) => ({ notes: page.notes, count: page.bundles.length })), at + 1);
    if (notes.length) this.do(notes);
    if (!after) this.do([{ op: "moveSlide", target: { slide: 0 }, to: added.length }]);
    this.added.push(...added);
    return added;
  }
  /** 「after 뒤」의 지금 자리. 그 쪽을 바꿨거나 뒤에 이미 넣은 쪽이 있으면 그 끝 */
  private anchor = (after: string | null) => this.tail.get(after) ?? (after && (this.became.get(after)?.slice(-1)[0] ?? after));
  private redo({ page, pages }: TOf<"redo">) {
    const added = this.became.has(page) ? [] : this.paste(pages, page);
    if (!added.length) return false;
    // 새로 그린 쪽에 메모를 따로 적지 않았으면 쓰던 메모를 잇는다
    const kept = this.deck.facts(this.at(page)).notes;
    const [first] = added;
    if (kept && !pages.some((made) => this.built[made]?.notes)) this.do([{ op: "setNotes", target: { slide: this.at(first!) }, text: kept }]);
    this.became.set(page, added);
    return this.delete(page, true);
  }
  private insert({ after, pages }: TOf<"insert">) {
    const added = this.paste(pages, this.anchor(after));
    if (added.length) this.tail.set(after, added[added.length - 1]!);
    return added.length > 0;
  }
  private move({ page, after }: TOf<"move">) {
    if (after === page) return false;
    const pages = this.became.get(page) ?? [page];
    const done = pages.every((item) => {
      const from = this.at(item);
      const anchor = this.anchor(after);
      const to = anchor ? this.at(anchor) : -1;
      if (from < 0 || (anchor && to < 0)) return false;
      const place = from > to ? to + 1 : to;
      if (place !== from && !this.do([{ op: "moveSlide", target: { slide: from }, to: place }])) return false;
      this.tail.set(after, item);
      return true;
    });
    if (done) pages.forEach((item) => this.touched.add(item));
    return done;
  }
  private delete(page: string, redone = false) {
    if (!redone && this.became.has(page)) return (this.became.get(page) ?? []).every((item) => this.delete(item, true));
    const slide = this.at(page);
    return slide >= 0 && this.deck.slides.length > 1 && this.do([{ op: "deleteSlide", target: { slide } }]);
  }
}

/** 지금 쪽에 있는 그림을 새 쪽에 다시 쓸 때의 번호 */
export const KEPT_PICTURE = "item:";
export const isKept = (id?: string): id is string => !!id?.startsWith(KEPT_PICTURE);
