/** Altsis 페이지의 주소: 어느 쪽을 가리키는지, 첫 페이지 문서가 앱에서 무엇을 열 수 있는지 */
import { docLinkHref, innerHref, newsHref, pageOfPath } from "./altsisPath";

test.each([
  ["/", null],
  ["/guide", null],
  ["/guide/", null],
  ["/bmr/hs/guide", null],
  ["/guide/learn", "learn"],
  ["/bmr/hs/guide/news/", "news"],
  ["/guide/nowhere", undefined],
])("%s", (path, page) => expect(pageOfPath(path)).toBe(page));

test("첫 페이지 문서의 링크는 정해 둔 자리만, 지금 자리의 주소로 연다", () => {
  const inside = "/bmr/hs/guide";
  expect(innerHref(inside, "/guide/learn#signup")).toBe("/bmr/hs/guide/learn#signup");
  expect(innerHref(inside, "/guide")).toBe("/bmr/hs/guide");
  expect(innerHref("/guide", "/guide?doc=user-guide")).toBe("/guide/docs?doc=user-guide");
  expect(innerHref("/guide", "/guide/docs?doc=#a")).toBe("/guide/docs?doc=#a");
  expect(innerHref("/guide", "/login")).toBe("/login");
  ["/owner/platform", "/guide/nowhere", "//evil.example/guide", "https://evil.example/guide", "/guidebook"].forEach((href) => expect(innerHref("/guide", href)).toBeNull());
});

test("문서 사이 링크와 새 소식의 갈 곳", () => {
  expect(docLinkHref("/guide", { title: "", path: "../learn/class.md", id: "print" })).toBe("/guide/learn#print");
  expect(docLinkHref("/guide", { title: "", path: "../features/alt.md", id: "print" })).toBe("/guide/features#print");
  expect(docLinkHref("/guide", { title: "", path: "../user-guide/docs.md", id: "" })).toBe("/guide/docs?doc=user-guide%2Fdocs");
  expect(newsHref("/guide", "learn#apply")).toBe("/guide/learn#apply");
  expect(newsHref("/guide", "")).toBe("");
});
