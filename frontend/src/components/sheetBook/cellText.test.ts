import { bookOfTables, CELL_TYPE, newSheet, TBook } from "./book";
import { bookText, cellText, tablesOfMarkdown } from "./cellText";
import { viewStyle } from "./viewStyle";

const styles = { won: { n: { pattern: "#,##0" } }, date: { n: { pattern: "yyyy-mm-dd" } } };

test("칸에 보이는 글은 표시 형식을 따른다", () => {
  expect(cellText({ styles }, { v: 1234567, s: "won" })).toBe("1,234,567");
  expect(cellText({ styles }, { v: 46382, s: "date" })).toBe("2026-12-26");
  expect(cellText({ styles }, { v: 0.1 + 0.2 })).toBe("0.3");
  expect(cellText({ styles }, { v: 1, t: CELL_TYPE.boolean })).toBe("TRUE");
  expect(cellText({ styles }, null)).toBe("");
});

test("시트를 글로 뽑을 때 표를 깨거나 활동 토큰으로 읽히는 글자를 풀고, 숨긴 시트는 뺀다", () => {
  const cells = { 0: { 0: { v: "가|나" }, 1: { v: "{{#sheet 신청}}" } }, 1: { 0: { v: "두\n줄" }, 1: { v: "<b>" } } };
  const book: TBook = {
    id: "b",
    sheetOrder: ["a", "h"],
    sheets: { a: newSheet("a", "표", cells), h: { ...newSheet("h", "숨김", cells), hidden: 1 } },
    styles: {},
  };
  expect(bookText(book)).toBe("## 표\n\n| 가\\|나 | { {#sheet 신청}} |\n| --- | --- |\n| 두 줄 | &lt;b> |");
});

test("빈 시트도 본문이 비지 않는다(본문이 빈 글은 저장되지 않는다)", () => {
  expect(bookText(bookOfTables([], "시트1"))).toBe("## 시트1");
});

test("문서의 표는 표마다 시트가 되고, 바로 앞 제목이 이름이 된다", () => {
  const markdown = "# 계획\n\n글\n\n## 예산\n\n| **항목** | 금액 |\n| --- | :-: |\n| 가\\|나 | 3 |\n\n<table><tr><td>날짜</td><td>장소</td></tr></table>";
  expect(tablesOfMarkdown(markdown, "시트1")).toEqual([
    { name: "예산", rows: [["항목", "금액"], ["가|나", "3"]] },
    { name: "시트1 2", rows: [["날짜", "장소"]] },
  ]);
});

test("표가 없는 문서는 한 줄씩 한 칸에 넣는다", () => {
  expect(tablesOfMarkdown("# 준비물\n\n- [x] 물\n- 도시락\n", "시트1")).toEqual([{ name: "시트1", rows: [["준비물"], ["물"], ["도시락"]] }]);
  expect(tablesOfMarkdown("  \n", "시트1")).toEqual([]);
});

test("시트를 글로 뽑았다가 다시 시트로 만들어도 내용이 같다", () => {
  const rows = [["가|나", "1"], ["{ {", "<x>"]];
  expect(tablesOfMarkdown(bookText(bookOfTables([{ name: "표", rows }], "시트1")), "시트1")).toEqual([{ name: "표", rows }]);
});

test("어두운 화면에서 묻히는 글자색은 빼고, 바탕색이 있으면 읽히는 글자색을 고른다", () => {
  const book = { styles: { ink: { cl: { rgb: "#000000" } }, fill: { bg: { rgb: "#ffff00" } } } };
  expect(viewStyle(book, { v: "글", s: "ink" }, true).color).toBeUndefined();
  expect(viewStyle(book, { v: "글", s: "ink" }, false).color).toBe("#000000");
  expect(viewStyle(book, { v: "글", s: "fill" }, true)).toMatchObject({ background: "#ffff00", color: "black" });
});
