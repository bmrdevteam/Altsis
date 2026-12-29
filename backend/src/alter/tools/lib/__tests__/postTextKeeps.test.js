import { keepsMostLines } from "../postText.js";

// #2151 70R: 표 칸 하나를 바꾼 고치기는 본문을 본 것으로 보고 바로 카드를 만든다.
describe("부분 고치기 판정", () => {
  const table = "| 교시 | 내용 |\n|---|---|\n| 1교시 | 국어 |\n| 2교시 | 수학 |\n| 3교시 | 영어 |";
  test("한 줄만 바꾼 표는 부분 고치기다", () => {
    expect(keepsMostLines(table, table.replace("수학", "체육"))).toBe(true);
  });
  test("본문 전체를 바꾸거나 줄이 짧은 글은 먼저 본문을 보여 준다", () => {
    expect(keepsMostLines(table, "새 본문 전체")).toBe(false);
    expect(keepsMostLines("한 줄 글", "한 줄 글 고침")).toBe(false);
    expect(keepsMostLines(table, undefined)).toBe(false);
  });
});
