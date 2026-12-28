import { chartOf, gridOf, pasteInto } from "./chartGrid";

const data = { categories: ["1반", "2반"], series: [{ name: "참가", values: [12, 15] }] };

test("차트의 자료를 표로 펴고 다시 그대로 모은다", () => {
  expect(gridOf(data)).toEqual([["", "참가"], ["1반", "12"], ["2반", "15"]]);
  expect(chartOf(gridOf(data))).toEqual(data);
});

test("빈 줄과 빈 열은 빼고, 쉼표와 단위가 붙은 수도 읽는다", () => {
  const grid = [["", "금액", "빈 열"], ["버스", "1,200", ""], ["", "", ""], ["간식", "30%", ""], ["기타", "모름", ""]];
  expect(chartOf(grid)).toEqual({ categories: ["버스", "간식", "기타"], series: [{ name: "금액", values: [1200, 30, 0] }] });
});

test("그릴 것이 없으면 만들지 않는다", () => {
  expect(chartOf([["", "가"], ["", ""]])).toBeNull();
  expect(chartOf([["", "가"], ["이름만", ""]])).toBeNull();
});

test("엑셀에서 복사한 표를 붙이면 모자란 줄과 열이 늘어난다", () => {
  expect(pasteInto([["", "가"], ["나", "1"]], 1, 1, "5\t6\r\n7\t8\r\n")).toEqual([["", "가", ""], ["나", "5", "6"], ["", "7", "8"]]);
});
