import { bookOfTables } from "components/sheetBook/book";
import { siteBlock, sitePage, siteWords } from "components/sitePage/sitePage";
import { titleOfContent } from "./contentTitle";
import { isUnnamed } from "./useAutoName";

const book = (rows: string[][]) => bookOfTables([{ name: "시트1", rows }], "시트1");

test.each([
  ["제목이 첫 줄보다 먼저다", "document", "안내합니다\n\n## **바다** 여행\n\n글", "바다 여행"],
  ["문서가 풀어 쓴 글자", "document", "# \\[시험\\] 1\\~3교시 **안내**", "[시험] 1~3교시 안내"],
  ["제목이 없으면 첫 줄", "document", "\n- 준비물을 챙깁니다\n- 물", "준비물을 챙깁니다"],
  ["빈 문서", "document", '<div data-page-setup="a4"></div>\n\n', ""],
  ["발표의 첫 쪽 제목", "slides", { text: "작은 글\n\n큰 제목", title: "큰  제목" }, "큰 제목"],
  ["제목이 없는 발표", "slides", { text: "" }, ""],
  ["한글의 첫 줄", "hwp", { text: "\n가정통신문\n1학년" }, "가정통신문"],
  ["표 위에 한 칸만 쓴 줄", "sheet", book([["", ""], ["1학기 명단", ""], ["이름", "반"]]), "1학기 명단"],
  ["표의 머리줄은 제목이 아니다", "sheet", book([["이름", "반"], ["가온", "1"]]), ""],
  ["수는 제목이 아니다", "sheet", book([["12"]]), ""],
  ["홈페이지의 큰 제목", "site", sitePage("<h2>차례</h2><h1>학교 축제</h1>"), "학교 축제"],
  ["처음부터 있던 안내 글은 제목이 아니다", "site", sitePage(siteBlock("cover", siteWords()) + siteBlock("text", siteWords())), ""],
] as const)("%s", (_name, mode, content, title) => {
  expect(titleOfContent(mode, content as never)).toBe(title);
});

test("긴 첫 줄은 잘라 쓴다", () => {
  expect(titleOfContent("document", "가".repeat(200))).toHaveLength(60);
});

test("만들 때 붙은 이름인지 가린다", () => {
  const unnamed = (name: string, ext: string) => isUnnamed({ name, ext });
  expect(unnamed("새 발표.pptx", "pptx")).toBe(true);
  expect(unnamed("새 문서 (12).md", "md")).toBe(true);
  expect(unnamed("새 발표 자료.pptx", "pptx")).toBe(false);
  expect(unnamed("학교 축제 (2).pptx", "pptx")).toBe(false);
});
