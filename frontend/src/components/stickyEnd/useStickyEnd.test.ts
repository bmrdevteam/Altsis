import { fireEvent, renderHook } from "@testing-library/react";
import useStickyEnd, { actionColumnsAtEnd, coversFromStart, stickyOffsets } from "./useStickyEnd";

test("줄 끝에서 이어지는 실행 칸만 센다", () => {
  const text = { type: "text" };
  const button = { type: "button" };
  expect(actionColumnsAtEnd([text, button, text])).toBe(0);
  expect(actionColumnsAtEnd([button, text, button, { type: "rowEdit" }])).toBe(2);
  expect(actionColumnsAtEnd([text, { type: "status" }])).toBe(0);
  expect(actionColumnsAtEnd([text, { type: "status", stickyEnd: true }])).toBe(1);
  expect(actionColumnsAtEnd([])).toBe(0);
});

test("표가 넘칠 때만, 뒤 칸의 너비만큼 떨어뜨려 붙인다", () => {
  expect(stickyOffsets([80, 100], 1000, 1400)).toEqual([0, 80]);
  expect(stickyOffsets([80, 100], 1000, 1000)).toBeNull();
  expect(stickyOffsets([], 1000, 1400)).toBeNull();
});

test("휴대폰에서 내용을 가릴 만큼 넓으면 붙이지 않는다", () => {
  expect(stickyOffsets([80, 80, 80], 360, 900)).toBeNull();
  expect(stickyOffsets([72], 360, 900)).toEqual([0]);
});

test("붙인 칸이 다른 칸을 가리는 동안만 경계를 긋는다", () => {
  const box = document.createElement("div");
  box.innerHTML = "<table><thead><tr><th></th><th></th><th></th></tr></thead></table>";
  const table = box.firstElementChild as HTMLTableElement;
  const set = (target: object, sizes: Record<string, number>) => Object.entries(sizes).forEach(([name, value]) => Object.defineProperty(target, name, { value, configurable: true, writable: true }));
  set(box, { clientWidth: 1000, scrollWidth: 1400, scrollLeft: 0 });
  set(table, { offsetWidth: 1400 });
  const columns = [{ type: "text" }, { type: "button" }, { type: "button" }];
  const { unmount } = renderHook(() => useStickyEnd({ current: table }, columns));
  const edge = () => table.getAttribute("data-sticky-end-edge");
  expect(edge()).toBe("2");
  box.scrollLeft = 400;
  fireEvent.scroll(box);
  expect(edge()).toBeNull();
  box.scrollLeft = 100;
  fireEvent.scroll(box);
  expect(edge()).toBe("2");
  unmount();
  expect(edge()).toBeNull();
});

test("왼쪽에 남는 칸은 제자리를 지나 넘긴 뒤에만 다른 칸을 가린다", () => {
  expect(coversFromStart(0, [])).toBe(false);
  expect(coversFromStart(40, [])).toBe(true);
  expect(coversFromStart(40, [72])).toBe(false);
  expect(coversFromStart(80, [72])).toBe(true);
});

test("왼쪽에 남는 칸의 경계는 옆으로 민 동안만 있다", () => {
  const box = document.createElement("div");
  box.innerHTML = "<table><thead><tr><th></th><th></th></tr></thead></table>";
  const table = box.firstElementChild as HTMLTableElement;
  const { unmount } = renderHook(() => useStickyEnd({ current: table }, [{ type: "custom", sticky: true }, { type: "text" }]));
  const edge = () => table.hasAttribute("data-sticky-start-edge");
  expect(edge()).toBe(false);
  box.scrollLeft = 120;
  fireEvent.scroll(box);
  expect(edge()).toBe(true);
  box.scrollLeft = 0;
  fireEvent.scroll(box);
  expect(edge()).toBe(false);
  box.scrollLeft = 120;
  fireEvent.scroll(box);
  unmount();
  expect(edge()).toBe(false);
});
