import { cellImageOf, imageMargin } from "./blockLook";

test("예전 그림은 있던 자리에, 새로 정한 그림은 정렬대로 놓는다", () => {
  expect(imageMargin({ alignment: "center", width: 50 })).toBeUndefined();
  expect(imageMargin({ alignment: "center", width: 50, placed: true })).toBe("0 auto");
  expect(imageMargin({ alignment: "right", width: 50, placed: true })).toBe("0 0 0 auto");
});

test("칸의 배경 그림: 칸이 정한 것이 먼저, 없으면 표 전체의 것, 칸에서 지웠으면 비운다", () => {
  expect(cellImageOf({}, {})).toBeUndefined();
  expect(cellImageOf({}, { cellsImage: "표" })).toBe("표");
  expect(cellImageOf({ backgroundImage: "칸" }, { cellsImage: "표" })).toBe("칸");
  expect(cellImageOf({ backgroundImage: "" }, { cellsImage: "표" })).toBeUndefined();
});
