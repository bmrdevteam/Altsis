import { act, renderHook } from "@testing-library/react";
import useSheetPrep from "./useSheetPrep";

test("새 시트에 만든 뒤 이어 고치면 방금 만든 시트를 고친다", () => {
  const { result } = renderHook(() => useSheetPrep());
  act(() => result.current.setPlace("new"));
  const sent = result.current;
  expect(sent.context(null).sheetPlace).toBe("new");
  act(() => sent.stayHere());
  // 화면이 다시 그려지기 전에 보내도 같다.
  expect(sent.context(null).sheetPlace).toBe("here");
  expect([sent.said, ...sent.parts]).toEqual(["지금 시트", "지금 시트"]);
  expect(result.current.place).toBe("here");
});
