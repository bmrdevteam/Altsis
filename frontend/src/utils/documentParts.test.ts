import { withoutDocumentParts } from "./documentParts";
import { pageSetupIn, printPageCss, PLAIN_PAGE } from "./pageSetup";
import { printArea } from "./printArea";

test("문서에만 있는 것은 빼고 각주는 괄호로 푼다", () => {
  const markdown = '<div data-page-setup="" data-header="가 &#36;5"></div>\n\n<div data-toc=""></div>\n\n# 목적\n\n글<sup data-footnote="출처"></sup>\n\n<div data-page-break=""></div>\n\n끝';
  expect(withoutDocumentParts(markdown).split(/\n+/).filter(Boolean)).toEqual(["# 목적", "글 (출처)", "끝"]);
});

test("머리글에 따옴표가 있어도 종이 규칙이 깨지지 않고, 쪽 번호는 고른 대로다", () => {
  const css = printPageCss({ ...PLAIN_PAGE, landscape: true, margin: "narrow", header: '2학년 "가" \\ </style>', number: "none" });
  expect(css).toContain("size: A4 landscape; margin: 13mm 13mm;");
  expect(css).toContain('content: "2학년 \\"가\\" \\\\ \\3c /style>"');
  expect(css).not.toContain("counter(page)");
  expect(css).not.toContain(":first");
});

test("용지를 정한 문서는 다른 화면에서 인쇄해도 그 용지를 쓰고, 끝나면 걷는다", () => {
  const print = jest.spyOn(window, "print").mockImplementation(() => undefined);
  const root = document.createElement("div");
  root.innerHTML = '<div data-page-setup="" data-landscape="true" data-margin="이상한 값"></div><p>본문</p>';
  document.body.append(root);
  expect(pageSetupIn(root)).toEqual({ ...PLAIN_PAGE, landscape: true });
  printArea(root);
  const rules = () => Array.from(document.head.querySelectorAll("style"), ({ textContent }) => textContent).filter((css) => css?.includes("@page"));
  expect(rules()).toEqual([printPageCss({ ...PLAIN_PAGE, landscape: true })]);
  window.dispatchEvent(new Event("afterprint"));
  expect(rules()).toEqual([]);
  print.mockRestore();
});
