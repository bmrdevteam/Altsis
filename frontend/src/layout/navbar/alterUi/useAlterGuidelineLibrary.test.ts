import { act, renderHook, waitFor } from "@testing-library/react";
import useAlterGuidelineLibrary, { pickIds } from "./useAlterGuidelineLibrary";

const ITEMS = [{ _id: "g1", title: "학교 지침", content: "" }];

test("고르지 않았으면 기본, 사람이 다 껐으면 끈 채로 둔다", () => {
  expect(pickIds([], ITEMS, ["g1"])).toEqual(["g1"]);
  expect(pickIds([], ITEMS, ["g1"], true)).toEqual([]);
  expect(pickIds(["사라진 것"], ITEMS, ["g1"], true)).toEqual(["g1"]);
});

test("끈 지침은 창을 닫았다 열어도 꺼져 있고, 다 껐다고 알린다", async () => {
  global.fetch = jest.fn(async () => ({ ok: true, json: async () => ({ instructionItems: ITEMS, defaultGuidelineItemIds: ["g1"] }) })) as unknown as typeof fetch;
  const { result, rerender } = renderHook(({ isOpen }) => useAlterGuidelineLibrary({ isOpen, seasonId: "s1", selectedSkill: "document-draft" }), { initialProps: { isOpen: true } });
  await waitFor(() => expect(result.current.docSelectedGuidelineIds).toEqual(["g1"]));
  expect(result.current.guidelinesOff("document-draft")).toBe(false);
  act(() => result.current.setDocSelectedGuidelineIds([]));
  rerender({ isOpen: false });
  rerender({ isOpen: true });
  await waitFor(() => expect(global.fetch).toHaveBeenCalledTimes(2));
  await waitFor(() => expect(result.current.skillSettingsLoading).toBe(false));
  expect(result.current.docSelectedGuidelineIds).toEqual([]);
  expect(result.current.guidelinesOff("document-draft")).toBe(true);
});
