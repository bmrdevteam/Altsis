import { act, renderHook } from "@testing-library/react";
import { useComposerFocus } from "./useComposerFocus";

const original = window.matchMedia;
const pointer = (coarse: boolean) => {
  window.matchMedia = (() => ({ matches: coarse })) as unknown as typeof window.matchMedia;
};
afterEach(() => {
  window.matchMedia = original;
});

test("창을 열 때마다, 그리고 부를 때 커서를 부른다", () => {
  pointer(false);
  const { result, rerender } = renderHook(({ open }) => useComposerFocus(open), { initialProps: { open: false } });
  expect(result.current.composerFocusNonce).toBe(0);
  rerender({ open: true });
  expect(result.current.composerFocusNonce).toBe(1);
  rerender({ open: false });
  rerender({ open: true });
  expect(result.current.composerFocusNonce).toBe(2);
  act(() => result.current.focusComposer());
  expect(result.current.composerFocusNonce).toBe(3);
});

test("손가락으로 쓰는 기기에서는 키보드를 올리지 않는다", () => {
  pointer(true);
  const { result } = renderHook(() => useComposerFocus(true));
  act(() => result.current.focusComposer());
  expect(result.current.composerFocusNonce).toBe(0);
});
