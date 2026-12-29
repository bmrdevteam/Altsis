import { act, renderHook } from "@testing-library/react";
import useDeckPrep from "./useDeckPrep";

jest.mock("hooks/usePictureAPI", () => ({ usePicturesEnabled: () => false }));

test("고른 스타일을 보내고, 쪽마다 새로 그리는 디자인이면 보내지 않는다", () => {
  const { result } = renderHook(() => useDeckPrep(true));
  act(() => result.current.look.setChoice("grid"));
  expect(result.current.context(null).deckLook).toBe("grid");
  expect(result.current.parts).toEqual(["짜임", "모눈"]);
  act(() => result.current.setMode("free"));
  expect(result.current.context(null).deckLook).toBe("plain");
  expect(result.current.parts).toEqual(["자유"]);
  expect(result.current.saidLook).toBe("");
});
