import type { RenderSlide, RenderTextLayout, ShapeRenderNode, TableRenderNode } from "@genoffice/pptx-render";
import type { EditingCellState, EditingState } from "ieum/apps/slides/src/renderer/action-context.ts";
import { selectionChromeColor, SlideCanvas, type SlideCanvasHandle } from "ieum/apps/slides/src/renderer/SlideCanvas.tsx";
import { tableCellOverlayBox } from "ieum/apps/slides/src/renderer/table-hit.ts";
import {
  adjacentTableCell,
  makeTableCellSelection,
  selectAllTableCells,
  type CellNavDir,
} from "ieum/apps/slides/src/renderer/table-selection.ts";
import { isPromptPlaceholder } from "ieum/apps/slides/src/renderer/text-hit-area.ts";
import { TextEditOverlay } from "ieum/apps/slides/src/renderer/TextEditOverlay.tsx";
import { type ComponentProps, useEffect, useMemo, useRef, useSyncExternalStore } from "react";
import type { DeckController } from "./controller";
import { findNode } from "./pick";
import { onStageKey } from "./keys";
import { WordsContext } from "./shims/locale";
import { useImages } from "./useImages";

type Props = {
  deck: DeckController;
  /** 화면에서 보이는 너비(px) */
  width: number;
  /** 빈 자리에 보이는 안내 글: 제목·부제목·본문 */
  prompts: { title: string; subtitle: string; body: string };
  onImage: (file: File, at?: { x: number; y: number }) => void;
};
type TPara = Parameters<NonNullable<ComponentProps<typeof TextEditOverlay>["onTabNav"]>>[0];

/** 빈 자리는 글자 크기와 맞춤만 남기고 빈 칸으로 연다 */
const emptied = (text: RenderTextLayout): RenderTextLayout => ({
  ...text,
  lines: text.lines.map((line) => ({ ...line, runs: line.runs.map((run) => (run.isBullet ? run : { ...run, text: "", widthPx: 0 })) })),
});

const Page = ({ deck, slide, zoom, onImage }: { deck: DeckController; slide: RenderSlide; zoom: number; onImage: Props["onImage"] }) => {
  const state = useSyncExternalStore(deck.subscribe, deck.getState);
  const { selected, group, editing, cell, cells, drawing } = state;
  const canvas = useRef<SlideCanvasHandle>(null);
  const images = useImages(slide);

  const textNode = useMemo(() => {
    const node = editing && (findNode(slide, editing.sourceId, editing.groupId ?? null) as ShapeRenderNode | undefined);
    if (!node) return node;
    const holder = editing?.groupId && findNode(slide, editing.groupId);
    const box = holder ? { ...node.box, x: holder.box.x + node.box.x, y: holder.box.y + node.box.y } : node.box;
    return isPromptPlaceholder(node) && node.text ? { ...node, box, text: emptied(node.text) } : { ...node, box };
  }, [editing, slide]);
  // 빈 자리에는 굵은 글자가 하나도 없어, 짜임이 굵게 정한 제목도 가늘게 써진다. 치기 전에 켜 둔다.
  const emptyRun =
    editing && textNode?.text && isPromptPlaceholder(textNode) ? textNode.text.lines[0]?.runs.find(({ isBullet }) => !isBullet) : undefined;
  useEffect(() => {
    if (!emptyRun) return;
    for (const name of ["bold", "italic", "underline"] as const)
      if (emptyRun[name] && !document.queryCommandState(name)) document.execCommand(name);
    // 글 칸이 열릴 때 한 번만
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editing?.sourceId]);
  const table = (cell ? findNode(slide, cell.sourceId) : undefined) as TableRenderNode | undefined;
  const cellNode = useMemo(() => {
    const part = cell && table?.cells.find(({ row, col }) => row === cell.row && col === cell.col);
    if (!part || !table) return null;
    const node = {
      id: `cell_${cell.sourceId}_${cell.row}_${cell.col}_${cell.session}`,
      type: "text",
      sourceId: cell.sourceId,
      box: tableCellOverlayBox(table.box, part),
    };
    return { ...node, fill: { kind: "none" }, ...(part.text && { text: part.text }) } as unknown as ShapeRenderNode;
  }, [cell, table]);

  /** 한 칸을 마치고 다른 칸으로 간다 */
  const leave = (from: EditingCellState, paragraphs: TPara, next: () => void) => {
    next();
    deck.commitCell(paragraphs, from, true);
  };
  const step = (from: EditingCellState, paragraphs: TPara, dir: 1 | -1) => {
    const list = [...(table?.cells ?? [])].sort((a, b) => a.row - b.row || a.col - b.col);
    const next = list[list.findIndex(({ row, col }) => row === from.row && col === from.col) + dir];
    if (next) leave(from, paragraphs, () => deck.editCell({ sourceId: from.sourceId, row: next.row, col: next.col, selectAll: true }));
    else if (dir > 0) {
      deck.commitCell(paragraphs, from);
      deck.set({ selected: [from.sourceId], cells: null });
      deck.table("insert-row");
      const [id] = deck.getState().selected;
      if (id) deck.editCell({ sourceId: id, row: from.row + 1, col: 0 });
    }
  };
  const arrow = (from: EditingCellState, paragraphs: TPara, dir: CellNavDir, extend: boolean) => {
    const next = table && adjacentTableCell(table, from, dir);
    if (!table || !next) return false;
    leave(from, paragraphs, () => {
      if (extend) deck.set({ cell: null, cells: makeTableCellSelection(table, { row: from.row, col: from.col }, next) });
      else
        deck.editCell({
          sourceId: from.sourceId,
          row: next.row,
          col: next.col,
          caret: { place: dir === "left" || dir === "up" ? "end" : "start" },
        });
    });
    return true;
  };

  return (
    <div
      style={{ position: "relative", width: slide.widthPx, height: slide.heightPx }}
      onDragOver={(event) => event.dataTransfer.types.includes("Files") && event.preventDefault()}
      onDrop={(event) => {
        const file = Array.from(event.dataTransfer.files).find(({ type }) => type.startsWith("image/"));
        if (!file) return;
        event.preventDefault();
        const rect = event.currentTarget.getBoundingClientRect();
        onImage(file, { x: (event.clientX - rect.left) / zoom, y: (event.clientY - rect.top) / zoom });
      }}
    >
      <SlideCanvas
        {...({ handleRef: canvas } as object)}
        slide={slide}
        images={images}
        zoom={zoom}
        selectedIds={selected as string[]}
        onSelect={deck.select}
        onMarqueeSelect={(ids) => deck.set({ selected: ids, cells: null })}
        enteredGroupId={group}
        onEnterGroup={(id, child) => deck.set({ group: id, selected: child ? [child] : [] })}
        onEditText={(sourceId, caret) => deck.edit({ sourceId, caret })}
        editingText={cell ? { sourceId: cell.sourceId, cell: { row: cell.row, col: cell.col } } : editing && { sourceId: editing.sourceId }}
        onTransform={(id, box, preview) => deck.transform(id, box, preview)}
        onTransformMulti={deck.transformMany}
        onTransformCancel={() => deck.deck.cancelPreview()}
        onDuplicateTo={(ids, x, y) => deck.duplicate(ids, { x, y })}
        onEditTableCell={(sourceId, row, col, caret) => deck.editCell({ sourceId, row, col, caret })}
        tableSelection={cells}
        onSelectTableCells={(next) => deck.set({ cells: next, ...(next && { editing: null, cell: null, selected: [next.sourceId] }) })}
        onTableColResize={deck.resizeColumn}
        onTableRowResize={deck.resizeRow}
        onContextMenu={(id) => id && !selected.includes(id) && deck.select(id)}
        drawMode={drawing ? { kind: drawing } : null}
        onDrawCommit={deck.drawAt}
        onDrawCancel={() => deck.set({ drawing: null })}
        onAdjust={(id, adjust, preview) =>
          deck.deck.run([{ op: "setShapeAdjust", target: { slide: state.page, el: id }, adjust }], { preview })
        }
        onEditConnectorEndpoints={(id, { x1, y1, x2, y2, start, end }) => {
          const { emu } = deck.deck;
          const target = { slide: state.page, el: id };
          deck.deck.run([
            { op: "setConnectorEndpoints", target, p1: { x: emu(x1), y: emu(y1) }, p2: { x: emu(x2), y: emu(y2) }, start, end },
          ]);
        }}
      />
      {editing && textNode && (
        <TextEditOverlay
          key={editing.sourceId}
          node={textNode}
          scale={slide.scale}
          zoom={zoom}
          caretPoint={editing.caret}
          replaceWith={editing.replaceWith}
          selectAll={editing.selectAll}
          frameColor={selectionChromeColor(slide, images, textNode.box)}
          onCommit={(paragraphs) => deck.commitText(paragraphs, editing as EditingState)}
          onCancel={() => deck.cancelText(editing as EditingState)}
          onFrameDrag={(event) => {
            deck.set({ editing: null });
            canvas.current?.startNodeDrag(editing.sourceId, event);
          }}
        />
      )}
      {cell && cellNode && (
        <TextEditOverlay
          key={cellNode.id}
          node={cellNode}
          scale={slide.scale}
          zoom={zoom}
          isTableCell
          caretPoint={cell.caret}
          replaceWith={cell.replaceWith}
          selectAll={cell.selectAll}
          frameColor={selectionChromeColor(slide, images, cellNode.box)}
          onCommit={(paragraphs) => deck.commitCell(paragraphs, cell)}
          onCancel={() => deck.commitCell(null, cell)}
          onTabNav={(paragraphs, dir) => step(cell, paragraphs, dir)}
          onArrowNav={(paragraphs, dir) => arrow(cell, paragraphs, dir, false)}
          onExtendCellSelection={(paragraphs, dir) => arrow(cell, paragraphs, dir, true)}
          onSelectAllCells={(paragraphs) =>
            leave(cell, paragraphs, () => deck.set({ cell: null, cells: table ? selectAllTableCells(table) : null }))
          }
          onDragExitCell={(paragraphs, event) => {
            const hit = canvas.current?.tableCellAtClientPoint(cell.sourceId, event.clientX, event.clientY);
            if (!hit || (hit.row === cell.row && hit.col === cell.col)) return false;
            leave(cell, paragraphs, () => deck.set({ cell: null }));
            canvas.current?.startTableCellDrag(cell.sourceId, { row: cell.row, col: cell.col }, event);
            return true;
          }}
        />
      )}
    </div>
  );
};

/** 한 쪽을 고치는 캔버스. 이음오피스의 편집 화면(SlideCanvas·TextEditOverlay)에 DeckController를 잇는다. */
export const DeckStage = ({ deck, width, prompts, onImage }: Props) => {
  const { slides, page } = useSyncExternalStore(deck.subscribe, deck.getState);
  const slide = slides[page];
  const words = useMemo(
    () => ({ appPhPromptTitle: prompts.title, appPhPromptSubtitle: prompts.subtitle, appPhPromptBody: prompts.body }),
    [prompts.title, prompts.subtitle, prompts.body],
  );
  const root = useRef<HTMLDivElement>(null);

  // 글을 치는 동안 고른 글자가 바뀌면 도구 줄도 바뀐다
  useEffect(() => {
    const onSelection = () => {
      const { editing, cell } = deck.getState();
      if ((editing || cell) && root.current?.contains(document.activeElement)) deck.set({});
    };
    document.addEventListener("selectionchange", onSelection);
    return () => document.removeEventListener("selectionchange", onSelection);
  }, [deck]);

  if (!slide) return null;
  const zoom = width / slide.widthPx;
  return (
    <WordsContext.Provider value={words}>
      <div
        ref={root}
        tabIndex={-1}
        style={{ position: "relative", width, height: slide.heightPx * zoom, outline: "none" }}
        onMouseDownCapture={(event) => {
          const target = event.target as HTMLElement;
          // 캔버스를 누르면 글쇠도 이 화면으로 온다. 치던 글이 있으면 그 칸이 스스로 마친다.
          if (target instanceof HTMLCanvasElement) root.current?.focus({ preventScroll: true });
          // 글 칸의 빈 곳을 눌러도 치던 글을 놓치지 않는다
          else if (!target.closest("[contenteditable]")) event.preventDefault();
        }}
        onKeyDown={(event) => onStageKey(deck, event)}
        onPaste={(event) => {
          if ((event.target as HTMLElement).isContentEditable) return;
          const file = Array.from(event.clipboardData.files).find(({ type }) => type.startsWith("image/"));
          event.preventDefault();
          if (file) onImage(file);
          else deck.paste();
        }}
        onCopy={(event) => {
          if ((event.target as HTMLElement).isContentEditable || !deck.copy()) return;
          event.preventDefault();
          event.clipboardData.setData("text/plain", "");
        }}
        onCut={(event) => {
          if ((event.target as HTMLElement).isContentEditable || !deck.copy()) return;
          event.preventDefault();
          event.clipboardData.setData("text/plain", "");
          deck.remove();
        }}
      >
        <div style={{ position: "absolute", left: 0, top: 0, transform: `scale(${zoom})`, transformOrigin: "top left" }}>
          <Page key={slide.partPath} deck={deck} slide={slide} zoom={zoom} onImage={onImage} />
        </div>
      </div>
    </WordsContext.Provider>
  );
};
