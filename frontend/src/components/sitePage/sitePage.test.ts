import { siteOfMarkdown } from "./markdownSite";
import { cleanSite, frameSite, isBlankSite, newSite, SITE_BLOCKS, siteBlock, siteDraft, siteText, siteWords } from "./sitePage";

const words = siteWords();
const parse = (html: string) => new DOMParser().parseFromString(html, "text/html");

test("앱과 같은 출처에 그릴 때는 스크립트를 빼고, 문서의 모양은 남긴다", () => {
  const html = `<!DOCTYPE html><html lang="ko" style="--site: #0f766e"><head><title>소개</title><meta http-equiv="refresh" content="0;url=https://x.example"><style>h1{color:red}</style><script>x()</script></head>
    <body><h1 onclick="x()">안내</h1><iframe src="https://x.example"></iframe><form action="https://x.example"><input name="a"></form><a href="javascript:x()">가</a><img src="data:image/png;base64,AAAA" onerror="x()"></body></html>`;
  const doc = parse(cleanSite(html));
  expect(doc.querySelector("script, iframe, [onclick], [onerror], [http-equiv]")).toBeNull();
  expect(doc.querySelector("a")?.getAttribute("href")).toBeNull();
  expect(doc.documentElement.getAttribute("style")).toContain("--site");
  expect(doc.title).toBe("소개");
  expect(doc.querySelector("style")?.textContent).toContain("color:red");
  expect(doc.querySelector("img")?.getAttribute("src")).toBe("data:image/png;base64,AAAA");
});

test("그릴 때는 막는 규칙이 맨 앞에 붙고, 조각이면 우리 스타일을 입힌다", () => {
  const page = frameSite("<h1>안내</h1>");
  expect(page).toMatch(/^<!DOCTYPE html>\s*<meta http-equiv="Content-Security-Policy"/);
  expect(parse(page).querySelector("style")?.textContent).toContain("--site");
});

test("새 홈페이지는 빈 것이고, 글이나 그림이 들어가면 아니다", () => {
  const blank = newSite(words);
  expect(isBlankSite(blank, words)).toBe(true);
  expect(isBlankSite(cleanSite(blank), words)).toBe(true);
  expect(isBlankSite("<body><div id=\"app\"></div><script>draw()</script></body>", words)).toBe(false);
  expect(isBlankSite(blank.replace(words.intro, "우리 반"), words)).toBe(false);
  expect(isBlankSite(blank.replace("</section>", '<img src="data:image/png;base64,AAAA"></section>'), words)).toBe(false);
});

test("칸은 저마다 section 하나이고, 이름에 든 기호는 글로 남는다", () => {
  for (const kind of SITE_BLOCKS) {
    const box = parse(siteBlock(kind, { ...words, text: "<b>1 & 2</b>" })).body;
    expect(box.children).toHaveLength(1);
    expect(box.firstElementChild?.tagName).toBe("SECTION");
    expect(box.querySelector("b")).toBeNull();
  }
});

test("글을 홈페이지로 옮기고, 거기서 뽑은 글이 처음 글과 같다", () => {
  const markdown = [
    "# 물의 여행",
    "우리 반이 **한 달** 조사한 것",
    "## 순서",
    "1. 증발\n2. 응결",
    "### 자료",
    "| 날짜 | 양 |\n| --- | --- |\n| 1일 | 30 |",
    "[기상청](https://www.weather.go.kr)",
  ].join("\n\n");
  const html = siteOfMarkdown(markdown, words);
  const doc = parse(html);
  expect(doc.querySelector("section.cover h1")?.textContent).toBe("물의 여행");
  expect(doc.querySelectorAll("section")).toHaveLength(2);
  expect(doc.querySelectorAll("td")).toHaveLength(2);
  expect(siteText(html)).toBe(markdown);
});

test("코드와 캔버스는 옮기지 않고, 빈 글이면 새 홈페이지다", () => {
  const html = siteOfMarkdown("소개\n\n```html-app\n<script>x()</script>\n```", words);
  expect(siteText(html)).toBe("소개");
  expect(siteOfMarkdown("  ", words)).toBe(newSite(words));
});

test("뽑은 글이 활동 토큰이나 태그로 읽히지 않는다", () => {
  expect(siteText("<body><p>{{#sheet 표}} &lt;b&gt; *별*</p></body>")).toBe("{ {#sheet 표}} &lt;b> \\*별\\*");
});

test("다른 모드로 옮길 글에는 담긴 그림이 함께 가고, 검색에 쓰는 글에는 없다", () => {
  const html = '<body><h2>바다</h2><p>파도<img src="data:image/png;base64,AAAA"></p></body>';
  expect(siteDraft(html)).toBe("## 바다\n\n파도![](data:image/png;base64,AAAA)");
  expect(siteText(html)).toBe("## 바다\n\n파도");
});

test("문서로 옮길 때 목록의 단계와 합친 칸을 지킨다", () => {
  expect(siteDraft("<ol><li>하나<ul><li>안쪽</li></ul></li><li>둘</li></ol>")).toBe("1. 하나\n   - 안쪽\n2. 둘");
  const table = siteDraft('<table><tr><th colspan="2">가</th><th>나</th></tr><tr><td rowspan="2">1</td><td>2</td><td>3</td></tr><tr><td>4</td><td>5</td></tr></table>');
  const columns = table.split("\n").map((line) => line.split("|").length);
  expect(new Set(columns).size).toBe(1);
  expect(table).toMatch(/\| 4 \| 5 \|$/);
});
