/** 태그 짝 찾기와, 그것을 쓰는 Alter 답 내려받기가 긴 글에서 멈추지 않는지. */
import { MAX_EXPORT_CHARS } from "../../src/services/markdownExport/index.js";
import { parseBlocks } from "../../src/services/markdownExport/blocks.js";
import { replaceTagPairs, withoutSpans } from "../../src/utils/htmlPairs.js";

test("처음 나오는 닫는 태그까지를 짝으로 보고, 짝이 없으면 그대로 둔다", () => {
  const mark = ({ name, attrs, inner }) => `[${name}${attrs}:${inner}]`;
  expect(replaceTagPairs('<b class="x">가</b><B>나<b>다</b></b><b>라', "b", mark)).toBe('[b class="x":가][b:나<b>다]</b><b>라');
  expect(replaceTagPairs("<em>가</i><i>나</i>", "em|i", mark)).toBe("<em>가</i>[i:나]");
  expect(replaceTagPairs("<h1>가</h1><h2>나</h1></h2>", "h[1-6]", mark)).toBe("[h1:가][h2:나</h1>]");
});

test("바꾸지 않기로 한 태그의 안은 이어서 본다", () => {
  const onlyB = ({ attrs, inner }) => (attrs ? undefined : `[${inner}]`);
  expect(replaceTagPairs('<b id="1"><b>가</b></b>', "b", onlyB)).toBe('<b id="1">[가]</b>');
});

test("주석은 닫힌 것만 뺀다", () => {
  expect(withoutSpans("가<!-- 1 -->나<!-- 2", "<!--", "-->")).toBe("가나<!-- 2");
});

test.each([
  '<a href="x" ', '<a href="x">', "<p ", "<li>", "<h1>", "<script", "<table><tr><td>", "<!--", '<div style="', "[", "[a](", "![", "`",
  `# ${" ".repeat(100_000)}가\n`, `|a|\n|${" ".repeat(100_000)}가\n`,
])("한도까지 채운 %#번 글도 곧바로 읽는다", (piece) => {
  for (const start of ["", "<div><p><br><p>"]) {
    const text = (start + piece.repeat(Math.ceil(MAX_EXPORT_CHARS / piece.length))).slice(0, MAX_EXPORT_CHARS);
    const at = Date.now();
    parseBlocks(text);
    expect(Date.now() - at).toBeLessThan(4000);
  }
});
