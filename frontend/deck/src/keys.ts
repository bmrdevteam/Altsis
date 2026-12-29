import type { KeyboardEvent } from "react";
import { flushSync } from "react-dom";
import type { DeckController } from "./controller";

const ARROWS: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
const NUDGE = 10;

/** 캔버스에서 누른 글쇠. 글을 치는 동안에는 되돌리기만 받고 나머지는 글 칸에 맡긴다. */
export const onStageKey = (deck: DeckController, event: KeyboardEvent) => {
  const typing = (event.target as HTMLElement).isContentEditable;
  const { selected, cells, group, slides, page } = deck.getState();
  const mod = event.ctrlKey || event.metaKey;
  const key = event.key.toLowerCase();
  const act = (work: () => void) => {
    event.preventDefault();
    event.stopPropagation();
    work();
  };
  if (typing) return undefined;
  if (mod && key === "z") return act(() => (event.shiftKey ? deck.redo() : deck.undo()));
  if (mod && key === "y") return act(() => deck.redo());
  if (mod && key === "a") return act(deck.selectAll);
  if (mod && key === "d") return act(() => deck.duplicate());
  if (mod && key === "b") return act(() => deck.toggle("bold"));
  if (mod && key === "i") return act(() => deck.toggle("italic"));
  if (mod && key === "u") return act(() => deck.toggle("underline"));
  if (mod || event.altKey) return undefined;
  if (event.key === "PageDown") return act(() => deck.goTo(Math.min(page + 1, slides.length - 1)));
  if (event.key === "PageUp") return act(() => deck.goTo(Math.max(page - 1, 0)));
  if (!selected.length) return undefined;
  if (event.key === "Delete" || event.key === "Backspace") return act(() => deck.remove());
  if (event.key === "Escape") return act(() => (group ? deck.set({ group: null, selected: [group] }) : deck.select(null)));
  const arrow = ARROWS[event.key];
  if (arrow && !cells) return act(() => deck.nudge(...(arrow.map((way) => way * (event.shiftKey ? 1 : NUDGE)) as [number, number])));
  // 하나를 골라 두고 바로 치면 그 글을 새로 쓴다
  const { pick } = deck.getState();
  if (selected.length !== 1 || !pick || !["text", "shape"].includes(pick.kind)) return undefined;
  const sourceId = selected[0]!;
  if (event.key === "Enter" || event.key === "F2") return act(() => deck.edit({ sourceId, selectAll: event.key === "F2" }));
  // 한글 입력기는 어느 글자인지 알려 주지 않는다. 글 칸을 먼저 열어 두면 입력기가 그 안에서 짓기 시작한다.
  if (event.key === "Process" || event.nativeEvent.keyCode === 229) return flushSync(() => deck.edit({ sourceId, selectAll: true }));
  if (event.key.length === 1) return act(() => deck.edit({ sourceId, replaceWith: event.key }));
  return undefined;
};
