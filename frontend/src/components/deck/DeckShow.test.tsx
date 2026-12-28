import { act, fireEvent, render, screen } from "@testing-library/react";
import type { Deck, TPageFacts } from "./deckBundle";
import DeckShow from "./DeckShow";
import type { TDeckEngine } from "./useDeck";

const facts: Partial<TPageFacts>[] = [
  { turn: "none", links: [{ id: "a", goal: { url: "https://a.kr" } }, { id: "b", goal: { page: 2 } }] },
  { turn: "push", links: [] },
  { turn: "none", links: [] },
];
const slides = facts.map((_, index) => ({
  index,
  widthPx: 100,
  heightPx: 50,
  nodes: ["a", "b"].map((sourceId) => ({ sourceId, box: { x: 0, y: 0, w: 10, h: 10 } })),
}));
const deck = { slides, facts: (page: number) => ({ notes: "", ...facts[page] }) } as unknown as Deck;
const engine = { DeckThumb: ({ slide }: { slide: { index: number } }) => <i data-testid="쪽">{slide.index + 1}</i> } as unknown as TDeckEngine;
const shown = () => screen.getAllByTestId("쪽").map(({ textContent }) => textContent);
const show = () => {
  const onClose = jest.fn();
  render(<DeckShow engine={engine} deck={deck} start={0} onClose={onClose} />);
  return onClose;
};

afterEach(() => jest.useRealTimers());

test("화면 전환이 있는 쪽으로 갈 때만 앞 쪽이 잠깐 함께 보인다", () => {
  jest.useFakeTimers();
  show();
  fireEvent.click(screen.getByRole("dialog"));
  expect(shown()).toEqual(["1", "2"]);
  act(() => {
    jest.advanceTimersByTime(600);
  });
  expect(shown()).toEqual(["2"]);
  fireEvent.keyDown(window, { key: "ArrowRight" });
  expect(shown()).toEqual(["3"]);
  fireEvent.keyDown(window, { key: "ArrowLeft" });
  expect(shown()).toEqual(["2"]);
});

test("링크를 누르면 그곳으로 가고 다음 쪽으로는 넘어가지 않는다", () => {
  const open = jest.spyOn(window, "open").mockReturnValue(null);
  show();
  fireEvent.click(screen.getByRole("button", { name: "https://a.kr" }));
  expect(open).toHaveBeenCalledWith("https://a.kr", "_blank", "noopener");
  expect(shown()).toEqual(["1"]);
  fireEvent.click(screen.getByRole("button", { name: "3쪽" }));
  expect(shown()).toEqual(["3"]);
  open.mockRestore();
});

test("보던 쪽을 알리며 끝낸다", () => {
  const onClose = show();
  fireEvent.keyDown(window, { key: "End" });
  fireEvent.keyDown(window, { key: "Escape" });
  expect(onClose).toHaveBeenCalledWith(2);
});

test("새 창이 막혀 있으면 발표를 그대로 이어 간다", () => {
  const open = jest.spyOn(window, "open").mockReturnValue(null);
  show();
  fireEvent.click(screen.getByRole("button", { name: "발표자 화면" }));
  expect(shown()).toEqual(["1"]);
  expect(screen.getByRole("button", { name: "발표자 화면" })).toBeInTheDocument();
  open.mockRestore();
});
