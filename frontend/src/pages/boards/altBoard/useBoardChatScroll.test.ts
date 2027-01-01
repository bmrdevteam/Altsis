import { act, renderHook } from "@testing-library/react";
import { useBoardChatScroll } from "./useBoardChatScroll";

const original = window.ResizeObserver;
let resized = () => {};
beforeEach(() => {
  window.ResizeObserver = class {
    constructor(callback: () => void) {
      resized = callback;
    }
    observe() {}
    unobserve() {}
    disconnect() {}
  } as never;
});
afterEach(() => {
  window.ResizeObserver = original;
});

const open = () => {
  const area = document.createElement("div");
  const size = { scrollHeight: 1000, clientHeight: 500 };
  Object.defineProperty(area, "scrollHeight", { get: () => size.scrollHeight });
  Object.defineProperty(area, "clientHeight", { get: () => size.clientHeight });
  const { result } = renderHook(() =>
    useBoardChatScroll({
      areaRef: { current: area },
      endRef: { current: document.createElement("div") },
      messages: [],
      firstUnreadId: null,
      resetKey: "room1",
    })
  );
  const scrollTo = (top: number) => {
    area.scrollTop = top;
    act(() => void result.current.handleScroll());
  };
  return { area, size, scrollTo };
};

describe("보이는 높이가 바뀔 때", () => {
  it("맨 아래를 보던 중이면 맨 아래를 지킨다", () => {
    const { area, size, scrollTo } = open();
    scrollTo(500);
    size.clientHeight = 300;
    resized();
    expect(area.scrollTop).toBe(1000);
  });

  it("위를 읽는 중이면 끌어내리지 않는다", () => {
    const { area, size, scrollTo } = open();
    scrollTo(100);
    size.clientHeight = 300;
    resized();
    expect(area.scrollTop).toBe(100);
  });
});

it("불러오는 동안 없던 상자가 나중에 생겨도 맨 아래를 지킨다(찾기·공지가 열릴 때)", () => {
  const box = open();
  const areaRef: { current: HTMLDivElement | null } = { current: null };
  resized = () => {};
  const { result, rerender } = renderHook(() =>
    useBoardChatScroll({ areaRef, endRef: { current: null }, messages: [], firstUnreadId: null, resetKey: "room1" })
  );
  areaRef.current = box.area;
  rerender();
  box.area.scrollTop = 500;
  act(() => void result.current.handleScroll());
  box.size.clientHeight = 300;
  resized();
  expect(box.area.scrollTop).toBe(1000);
});
