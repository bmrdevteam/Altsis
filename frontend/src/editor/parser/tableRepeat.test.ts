import { repeatRowIndex } from "./tableRepeat";

const dataCell = (location: string) => ({ type: "data", dataText: [{ tag: "DATA", location }] });
const table = [
  [{ type: "paragraph" }, dataCell("s1//info//이름")],
  [dataCell("s1//evaluation//과목"), dataCell("s1//evaluation//평가")],
  [{ type: "paragraph" }],
];

describe("#2479 표 반복 시작 행", () => {
  test("저장된 숫자(숫자 글 포함)가 표 안이면 그 행", () => {
    expect(repeatRowIndex({ by: "s1//evaluation", index: 2 }, table)).toBe(2);
    expect(repeatRowIndex({ by: "s1//evaluation", index: "0" }, table)).toBe(0);
  });

  test("값이 없거나 표 밖이면 반복 자료를 가리키는 데이터 칸이 처음 나오는 행", () => {
    expect(repeatRowIndex({ by: "s1//evaluation" }, table)).toBe(1);
    expect(repeatRowIndex({ by: "s1//evaluation", index: 9 }, table)).toBe(1);
    expect(repeatRowIndex({ by: "s1//evaluation", index: "" }, table)).toBe(1);
  });

  test("반복을 정하지 않았거나 가리키는 칸이 없으면 반복하지 않는다", () => {
    expect(repeatRowIndex({ by: "", index: 1 }, table)).toBeNull();
    expect(repeatRowIndex(undefined, table)).toBeNull();
    expect(repeatRowIndex({ by: "s1//archive//상담" }, table)).toBeNull();
  });
});
