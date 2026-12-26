import { newSheet, TBook, TBookSheet } from "./book";
import { sheetView } from "./readSheet";

const bookOf = (...sheets: TBookSheet[]): TBook => ({ id: "b", sheetOrder: sheets.map(({ id }) => id), sheets: Object.fromEntries(sheets.map((sheet) => [sheet.id, sheet])), styles: {} });

test("열린 시트의 줄과 수식, 다른 시트의 자리를 알린다", () => {
  const one = newSheet("s1", "1학기", { 0: { 0: { v: "항목" }, 1: { v: "금액" } }, 1: { 0: { v: "공책" }, 1: { f: "=30*1200", v: 36000 } } });
  const view = sheetView(bookOf(one, newSheet("s2", "2학기")), "s1", "B2");
  expect(view).toEqual({
    active: "1학기",
    selection: "B2",
    sheets: [{ name: "1학기", range: "A1:B2" }, { name: "2학기", range: "" }],
    rows: [{ n: 1, cells: ["항목", "금액"] }, { n: 2, cells: ["공책", "=30*1200 → 36000"] }],
  });
});

test("긴 시트는 앞과 끝줄만 보낸다", () => {
  const cells = Object.fromEntries(Array.from({ length: 300 }, (_, r) => [r, { 0: { v: r + 1 } }]));
  const { rows } = sheetView(bookOf(newSheet("s1", "명단", cells)), "s1");
  expect(rows).toHaveLength(65);
  expect(rows[59].n).toBe(60);
  expect(rows[rows.length - 1].n).toBe(300);
});
