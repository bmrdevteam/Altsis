import { sortedPart, tableAround, TSortCell, withoutEmptyEdges } from "./sortTable";

const cell = (value: TSortCell["value"], bold = false): TSortCell => ({ value, bold, fill: null });
const RANGE = { startRow: 2, endRow: 6, startColumn: 1, endColumn: 2 };

test("열의 이름 줄은 자리를 바꾸지 않는다", () => {
  expect(sortedPart(RANGE, [[cell("이름"), cell("점수")], [cell("가온"), cell(70)]])).toEqual({ ...RANGE, startRow: 3 });
  expect(sortedPart(RANGE, [[cell("이름", true), cell("반", true)], [cell("가온"), cell("1반")]])).toEqual({ ...RANGE, startRow: 3 });
});

test("이름 줄이 없으면 모든 줄을 바꾸고, 한 줄뿐이면 바꿀 것이 없다", () => {
  expect(sortedPart(RANGE, [[cell("가온"), cell(70)], [cell("나래"), cell(95)]])).toEqual(RANGE);
  expect(sortedPart({ ...RANGE, endRow: 3 }, [[cell("이름"), cell("점수")], [cell("가온"), cell(70)]])).toBeNull();
});

test("고른 칸을 품은 표를 빈 줄과 빈 열까지 찾는다", () => {
  const values = [
    [null, null, null, null, "딴 표"],
    [null, "이름", "점수", null, null],
    [null, "가온", 70, null, null],
    [null, "나래", null, null, null],
    [null, "다솜", 0, null, null],
    [null, "", null, null, null],
    [null, "메모", null, null, null],
  ];
  expect(tableAround(values, 2, 2)).toEqual({ startRow: 1, endRow: 4, startColumn: 1, endColumn: 2 });
  expect(tableAround(values, 5, 3)).toEqual({ startRow: 0, endRow: 6, startColumn: 1, endColumn: 4 });
});

test("차트의 자리에서는 가장자리의 빈 줄과 빈 열을 뺀다", () => {
  const values = [
    ["이름", "점수", null],
    ["가온", 70, null],
    [null, null, null],
  ];
  const picked = tableAround(values, 2, 1);
  expect(picked.endRow).toBe(2);
  expect(withoutEmptyEdges(values, picked)).toEqual({ startRow: 0, endRow: 1, startColumn: 0, endColumn: 1 });
  expect(withoutEmptyEdges([[null]], { startRow: 3, endRow: 5, startColumn: 2, endColumn: 4 })).toEqual({ startRow: 3, endRow: 3, startColumn: 2, endColumn: 2 });
});
