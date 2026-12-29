import { act, renderHook } from "@testing-library/react";
import useDraftSwitch from "./useDraftSwitch";

// #2649 #2650 #2666: 쓰던 글이 다른 항목 「고치기」로 묻지 않고 사라졌다.
test("쓰던 글이 있으면 바꾸기 전에 묻고, 정한 값과 같으면 묻지 않는다", () => {
  const confirm = jest.spyOn(window, "confirm").mockReturnValue(false);
  const { result, rerender } = renderHook(({ draft }) => useDraftSwitch(draft), { initialProps: { draft: { text: "" } } });
  expect(result.current.canReplace()).toBe(true);
  rerender({ draft: { text: "쓰던 글" } });
  expect(result.current.dirty).toBe(true);
  expect(result.current.canReplace()).toBe(false);
  expect(confirm).toHaveBeenCalledTimes(1);
  act(() => result.current.settle({ text: "쓰던 글" }));
  expect(result.current.canReplace()).toBe(true);
  confirm.mockRestore();
});
