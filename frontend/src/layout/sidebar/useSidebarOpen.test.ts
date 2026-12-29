import { act, renderHook } from "@testing-library/react";
import useSidebarOpen from "./useSidebarOpen";

const KEY = "AppSidebarStatus";
const original = window.matchMedia;
let narrow = false;
let listeners: (() => void)[] = [];

const resize = (next: boolean) =>
  act(() => {
    narrow = next;
    listeners.forEach((listener) => listener());
  });

beforeEach(() => {
  narrow = false;
  listeners = [];
  window.localStorage.clear();
  window.matchMedia = (() => ({
    get matches() {
      return narrow;
    },
    addEventListener: (_: string, listener: () => void) =>
      listeners.push(listener),
    removeEventListener: (_: string, listener: () => void) => {
      listeners = listeners.filter((one) => one !== listener);
    },
  })) as unknown as typeof window.matchMedia;
});
afterAll(() => {
  window.matchMedia = original;
});

test("넓은 화면에서 펼친 메뉴는 기억한다", () => {
  const { result } = renderHook(() => useSidebarOpen());
  expect(result.current.open).toBe(false);
  act(() => result.current.toggle());
  expect(result.current.open).toBe(true);
  expect(window.localStorage.getItem(KEY)).toBe("open");
  act(() => result.current.uncover());
  expect(result.current.open).toBe(true);
});

test("펼쳐 둔 채 화면이 좁아지면 메뉴가 화면을 덮지 않고, 넓어지면 다시 펼쳐진다", () => {
  window.localStorage.setItem(KEY, "open");
  const { result } = renderHook(() => useSidebarOpen());
  expect(result.current.open).toBe(true);
  resize(true);
  expect(result.current.open).toBe(false);
  resize(false);
  expect(result.current.open).toBe(true);
});

test("좁은 화면에서는 접힌 채 시작하고, 펼친 것을 기억하지 않는다", () => {
  narrow = true;
  window.localStorage.setItem(KEY, "close");
  const { result } = renderHook(() => useSidebarOpen());
  act(() => result.current.toggle());
  expect(result.current.open).toBe(true);
  expect(window.localStorage.getItem(KEY)).toBe("close");
  act(() => result.current.uncover());
  expect(result.current.open).toBe(false);
});
