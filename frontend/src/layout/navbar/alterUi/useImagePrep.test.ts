import { act, renderHook } from "@testing-library/react";
import type { TAlterPageContext } from "contexts/alterContext";
import useImagePrep from "./useImagePrep";

const deck = {
  pageType: "deck",
  getDeckView: () => ({ key: "k", page: 1, pages: [{ id: "a", items: [{ lines: ["표지"] }] }, { id: "b", items: [{ lines: ["물의 순환", ""] }, { rows: [["증발", "응결"]] }] }] }),
} as unknown as TAlterPageContext;

test("고른 설정과 지금 보는 쪽의 글을 싣고, 「알아서」는 기록에 남기지 않는다", () => {
  const { result } = renderHook(() => useImagePrep());
  expect(result.current.parts).toEqual([]);
  act(() => { result.current.setLook("water"); result.current.setRatio("wide"); });
  expect(result.current.parts).toEqual(["수채화", "가로"]);
  expect(result.current.context(deck)).toMatchObject({ pageType: "deck", imageStyle: "water", imageRatio: "wide", imageUse: "auto", imagePage: "물의 순환\n증발\n응결" });
});

test("「다시 그리기」는 설정 대신 같은 설명으로 그리라는 표시만 싣는다", () => {
  const { result } = renderHook(() => useImagePrep());
  const sent = result.current.context(null, true);
  expect(sent).toMatchObject({ pageType: "general", imageAgain: true });
  expect(sent).not.toHaveProperty("imageStyle");
});
