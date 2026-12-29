import { nextHiddenGoalItemIds, readHiddenGoalItemIds, visibleGoalItemIds } from "./goalSidebarPrefs";

beforeEach(() => localStorage.clear());

test("끈 항목만 저장해 새 항목은 보인다(#2633)", () => {
  const hidden = nextHiddenGoalItemIds([], ["a", "b"], ["a"]);
  expect(hidden).toEqual(["b"]);
  expect(visibleGoalItemIds(["a", "b", "c"], hidden)).toEqual(["a", "c"]);
});

test("예전 켠 목록은 한 번 끈 목록으로 옮긴다", () => {
  localStorage.setItem("goals.sidebarSelected:s:u", JSON.stringify(["a"]));
  expect(readHiddenGoalItemIds("s", "u", ["a", "b"])).toEqual(["b"]);
  expect(localStorage.getItem("goals.sidebarSelected:s:u")).toBeNull();
  expect(visibleGoalItemIds(["a", "b", "new"], readHiddenGoalItemIds("s", "u", ["a", "b", "new"]))).toEqual(["a", "new"]);
});
