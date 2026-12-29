import { act, renderHook } from "@testing-library/react";
import useSheetPrep from "./useSheetPrep";

test("새 시트에 만든 뒤 이어 고치면 방금 만든 시트를 고친다", () => {
  const { result } = renderHook(() => useSheetPrep());
  act(() => result.current.setPlace("new"));
  act(() => result.current.look.setChoice("ink"));
  const sent = result.current;
  expect(sent.context(null).sheetPlace).toBe("new");
  expect(sent.context(null).sheetLook).toBe("ink");
  act(() => sent.stayHere());
  // 화면이 다시 그려지기 전에 보내도 같다.
  expect(sent.context(null).sheetPlace).toBe("here");
  expect(sent.context(null).sheetLook).toBe("auto");
  expect([sent.said, ...sent.parts]).toEqual(["지금 시트", "지금 시트", "알아서"]);
  expect(result.current.place).toBe("here");
});
