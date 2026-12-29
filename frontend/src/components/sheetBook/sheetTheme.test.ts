import { mixHex, parseCssColor, primaryScale } from "./sheetTheme";

test("브라우저가 돌려주는 두 가지 색 글을 읽는다", () => {
  expect(parseCssColor("rgb(49, 55, 117)")).toEqual([49, 55, 117]);
  expect(parseCssColor("color(srgb 1 0.5 0 / 0.4)")).toEqual([255, 128, 0]);
  expect(parseCssColor("")).toBeNull();
});

test("주 색에서 밝고 어두운 단계를 낸다", () => {
  expect(mixHex("#000000", "#ffffff", 0.5)).toBe("#808080");
  expect(primaryScale("#313775")["600"]).toBe("#313775");
  expect(Object.keys(primaryScale("#313775"))).toHaveLength(10);
});
