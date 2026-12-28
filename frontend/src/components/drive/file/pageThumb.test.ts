import { siteSvg } from "./pageThumb";

const parse = (svg: string) => new DOMParser().parseFromString(svg, "image/svg+xml");

it("홈페이지를 스크립트 없이, XML로 읽히는 그림으로 만든다", () => {
  const svg = siteSvg('<h1 onclick="steal()">학교 소개</h1><br><script>steal()</script><p>1 &lt; 2 &amp; \u0001끝</p>', 1120);
  const doc = parse(svg);
  expect(doc.querySelector("parsererror")).toBeNull();
  expect(doc.documentElement.getAttribute("height")).toBe("700");
  expect(doc.querySelector("script")).toBeNull();
  expect(doc.querySelector("h1")?.hasAttribute("onclick")).toBe(false);
  expect(doc.documentElement.textContent).toContain("학교 소개");
  expect(doc.documentElement.textContent).toContain("1 < 2 & 끝");
});
