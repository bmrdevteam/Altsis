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

/** 새 창 대신 쓰는 문서. 단추를 누르면 React가 원래 화면의 나무로 알린다 */
const openWindow = () => {
  const page = document.implementation.createHTMLDocument();
  const opened = { document: page, innerWidth: 1000, closed: false, close: jest.fn(), addEventListener: jest.fn(), removeEventListener: jest.fn() };
  const open = jest.spyOn(window, "open").mockReturnValue(opened as unknown as Window);
  const click = (at: Element) => act(() => void at.dispatchEvent(new MouseEvent("click", { bubbles: true })));
  const press = (name: string) => click(Array.from(page.querySelectorAll("button")).find(({ textContent }) => textContent === name)!);
  return { page, open, click, press, number: () => page.querySelectorAll("header span")[1].textContent };
};

test("발표자 화면의 이전과 다음은 한 쪽씩만 넘기고, 다른 곳을 눌러도 넘어가지 않는다", async () => {
  const { page, open, click, press, number } = openWindow();
  show();
  await act(async () => void fireEvent.click(screen.getByRole("button", { name: "발표자 화면" })));
  expect(number()).toBe("1 / 3");
  press("다음");
  expect(number()).toBe("2 / 3");
  press("이전");
  expect(number()).toBe("1 / 3");
  click(page.querySelector("header")!);
  expect(number()).toBe("1 / 3");
  open.mockRestore();
});

test("발표자 화면은 스타일 파일을 다 받은 뒤에 그린다", async () => {
  const sheet = document.head.appendChild(Object.assign(document.createElement("link"), { rel: "stylesheet", href: "/a.css" }));
  const { page, open, number } = openWindow();
  show();
  await act(async () => void fireEvent.click(screen.getByRole("button", { name: "발표자 화면" })));
  expect(page.body.childElementCount).toBe(0);
  await act(async () => void page.querySelector("link")!.dispatchEvent(new Event("load")));
  expect(number()).toBe("1 / 3");
  sheet.remove();
  open.mockRestore();
});

test("온 화면을 푼 뒤에 발표자 화면을 열고, 발표는 끝나지 않는다", async () => {
  const { open } = openWindow();
  let full: Element | null = document.body;
  const exit = jest.fn(async () => {
    expect(open).not.toHaveBeenCalled();
    full = null;
    document.dispatchEvent(new Event("fullscreenchange"));
  });
  Object.defineProperty(document, "fullscreenElement", { configurable: true, get: () => full });
  Object.defineProperty(document, "exitFullscreen", { configurable: true, value: exit });
  const onClose = show();
  await act(async () => void fireEvent.click(screen.getByRole("button", { name: "발표자 화면" })));
  expect(exit).toHaveBeenCalledTimes(1);
  expect(open).toHaveBeenCalledTimes(1);
  expect(onClose).not.toHaveBeenCalled();
  delete (document as any).fullscreenElement;
  delete (document as any).exitFullscreen;
  open.mockRestore();
});

test("새 창이 막혀 있으면 발표를 그대로 이어 간다", () => {
  const open = jest.spyOn(window, "open").mockReturnValue(null);
  show();
  fireEvent.click(screen.getByRole("button", { name: "발표자 화면" }));
  expect(shown()).toEqual(["1"]);
  expect(screen.getByRole("button", { name: "발표자 화면" })).toBeInTheDocument();
  open.mockRestore();
});
