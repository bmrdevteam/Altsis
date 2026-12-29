import { fitColumn } from "./fitColumn";
import { ArchiveColumn, clampWidth, layoutWidths } from "./useColumnWidths";

const columns: ArchiveColumn[] = [
  { key: "이름", text: "이름", kind: "name" },
  { key: "내용", text: "내용", kind: "text" },
  { key: "시간", text: "시간", kind: "number" },
];

test("글 열이 남는 자리를 채우고, 자리가 모자라면 최소 너비로 민다", () => {
  expect(layoutWidths(columns, {}, 1000, 100)).toEqual({ 이름: 112, 내용: 704, 시간: 84 });
  expect(layoutWidths(columns, {}, 380, 100)).toEqual({ 이름: 88, 내용: 240, 시간: 76 });
});

test("끌어서 바꾼 너비는 그대로 두고 나머지 글 열만 채운다", () => {
  expect(layoutWidths(columns, { 내용: 300 }, 1000, 100)).toEqual({ 이름: 112, 내용: 300, 시간: 84 });
  expect([clampWidth(10), clampWidth(5000)]).toEqual([56, 900]);
});

test("내용에 맞춘 너비는 긴 글일수록 넓고, 너무 긴 글은 줄을 바꾸게 멈춘다", () => {
  const text = columns[1];
  const short = fitColumn(text, ["청소"]);
  const long = fitColumn(text, ["청소", "도서관 책 정리와 서가 이름표"]);
  expect(long).toBeGreaterThan(short);
  expect(fitColumn(text, ["가".repeat(500)])).toBe(520);
});
