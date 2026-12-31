import { cellEditorHtml, cellHtml, cellPlainText, cellTextPieces, isPlainCellText } from "./cellText";

test.each(["국어", "A & B", "a < b", "<A>", "<학생>", "R&D", "3 > 2", ""])("글자로 저장한 값은 글자 그대로다: %s", (text) => {
  expect(isPlainCellText(text)).toBe(true);
  expect(cellPlainText(text)).toBe(text);
});

test.each(["학년<br>반", "<strong>교과</strong>", "A &amp; B", "3 &lt; 5"])("서식이 든 값을 알아본다: %s", (html) => {
  expect(isPlainCellText(html)).toBe(false);
  expect(cellHtml(html)).toBe(html);
});

test("서식과 글자로 저장한 부등호가 섞여도 글이 사라지지 않는다", () => {
  expect(cellHtml("<b>제목</b> <A>")).toBe("<b>제목</b> &lt;A>");
});

test("편집 화면에는 예전 줄바꿈을 줄로, 부등호를 글자로 넣는다", () => {
  expect(cellEditorHtml("위\n아래")).toBe("위<br>아래");
  expect(cellEditorHtml("<A>")).toBe("&lt;A>");
  expect(cellEditorHtml(undefined)).toBe("");
});

test("서식을 뺀 글과, 데이터 칸으로 옮길 조각", () => {
  expect(cellPlainText("<strong>월</strong><br>요일 &amp; 시간")).toBe("월 요일 & 시간");
  expect(cellTextPieces("위<br><br>아래 &amp; 끝")).toEqual(["위", { tag: "BR" }, { tag: "BR" }, "아래 & 끝"]);
  expect(cellTextPieces("성명: ")).toEqual(["성명: "]);
});
