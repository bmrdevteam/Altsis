import { MIN_COLUMN_WIDTH, layoutColumns, parseSavedWidths, resizeColumn } from "./columnWidths";

const columns = [
  { key: "name", base: 80 },
  { key: "mentor", base: 240, grow: true },
  { key: "score", base: 96 },
  { key: "files", base: 200, grow: true },
];

describe("칸 너비", () => {
  test("남는 자리는 정하지 않은 넓은 칸이 나눠 갖는다", () => {
    expect(layoutColumns(columns, {}, 816)).toEqual([80, 340, 96, 300]);
    expect(layoutColumns(columns, { mentor: 400 }, 816)).toEqual([80, 400, 96, 240]);
  });

  test("좁은 화면에서는 줄이지 않고 옆으로 민다", () => {
    expect(layoutColumns(columns, {}, 330)).toEqual([80, 240, 96, 200]);
  });

  test("좁은 화면에서는 한 칸이 끝에 남는 칸 사이로 다 보이게 줄인다", () => {
    const pinned = [
      { key: "name", base: 76, pinned: true },
      { key: "mentor", base: 240, grow: true },
      { key: "self", base: 240, grow: true },
      { key: "save", base: 72, pinned: true },
    ];
    expect(layoutColumns(pinned, {}, 320)).toEqual([76, 172, 172, 72]);
    // 넓은 화면에서 정한 너비도 좁은 화면에서는 줄여 그린다
    expect(layoutColumns(pinned, { mentor: 700 }, 440)).toEqual([76, 292, 240, 72]);
    expect(layoutColumns(pinned, { mentor: 700 }, 1300)).toEqual([76, 700, 452, 72]);
    expect(layoutColumns(pinned, {}, 200)).toEqual([76, 120, 120, 72]);
  });

  test("끌면 그 칸이 끈 만큼 바뀌고, 왼쪽 칸은 움직이지 않는다", () => {
    const shown = layoutColumns(columns, {}, 816);
    const saved = resizeColumn(columns, {}, shown, 2, 150);
    expect(saved).toEqual({ mentor: 340, score: 150 });
    const after = layoutColumns(columns, saved, 816);
    expect(after.slice(0, 3)).toEqual([80, 340, 150]);
  });

  test("너무 좁게는 못 줄인다", () => {
    expect(resizeColumn(columns, {}, [80, 240, 96, 200], 2, 5).score).toBe(MIN_COLUMN_WIDTH);
  });

  test("깨진 저장 값은 버린다", () => {
    expect(parseSavedWidths("{")).toEqual({});
    expect(parseSavedWidths("null")).toEqual({});
    expect(parseSavedWidths('{"a":120,"b":"넓게","c":9}')).toEqual({ a: 120, c: MIN_COLUMN_WIDTH });
  });
});
