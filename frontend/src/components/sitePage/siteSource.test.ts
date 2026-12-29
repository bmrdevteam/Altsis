import { newSite, sitePage, siteWords } from "./sitePage";
import { openSource } from "./siteSource";

const PAGE = `<section id="a"><h1>표지</h1></section>\n<section id="b"><p>하나 &amp; 둘</p></section>`;
const setup = (body = PAGE) => {
  const site = openSource(sitePage(body));
  const sid = (path: string) => site.map().elements.find((entry) => entry.path.endsWith(path))!.sid;
  return { site, sid };
};

let urls = 0;
const { createObjectURL, revokeObjectURL } = URL;
beforeEach(() => {
  URL.createObjectURL = () => `blob:site/${++urls}`;
  URL.revokeObjectURL = () => undefined;
});
afterAll(() => Object.assign(URL, { createObjectURL, revokeObjectURL }));

test("고친 자리의 글만 바뀌고 나머지는 글자 그대로 남는다", () => {
  const { site, sid } = setup();
  const before = site.text();
  site.run([{ op: "set_text", sid: sid("h1:nth-of-type(1)"), text: "새 표지" }], null);
  expect(site.text()).toBe(before.replace("표지", "새 표지"));
  site.undo(null);
  expect(site.text()).toBe(before);
  site.redo(null);
  expect(site.text()).toContain("새 표지");
});

test("요소 번호는 다른 곳을 고쳐도 그대로다", () => {
  const { site, sid } = setup();
  const paragraph = sid("p:nth-of-type(1)");
  site.run([{ op: "set_text", sid: sid("h1:nth-of-type(1)"), text: "아주 긴 새 표지" }], null);
  expect(sid("p:nth-of-type(1)")).toBe(paragraph);
});

test("할 수 없는 작업은 문서도 되돌리기도 건드리지 않는다", () => {
  const error = jest.spyOn(console, "error").mockImplementation(() => undefined);
  const { site } = setup();
  const before = site.text();
  expect(site.run([{ op: "remove", sid: 9999 }], null)).toBeNull();
  expect(site.text()).toBe(before);
  expect(site.canUndo()).toBe(false);
  error.mockRestore();
});

test("미리 해 본 글은 문서를 바꾸지 않는다", () => {
  const { site, sid } = setup();
  const before = site.text();
  const p = sid("p:nth-of-type(1)");
  const next = site.preview([[{ op: "set_style", sid: p, styles: { color: "#ff0000" } }], [{ op: "set_text", sid: p, text: "셋" }]]);
  expect(next).toContain('<p style="color: #ff0000">셋</p>');
  expect(site.text()).toBe(before);
});

test("담긴 그림은 고치는 동안 짧은 주소로 두고, 내보낼 때 돌려놓는다", () => {
  const data = `data:image/png;base64,${"A".repeat(400)}`;
  const { site } = setup(`<p><img src="${data}"></p>`);
  expect(site.text()).toMatch(/<img src="blob:site\/\d+">/);
  expect(site.full(site.text())).toContain(`<img src="${data}">`);
  // 그릴 문서에도 남아야 사진이 보인다
  expect(site.page()).toMatch(/<img [^>]*src="blob:site\/\d+"/);
});

test("짧은 주소는 그림에만 남고 링크에서는 빠진다", () => {
  const { site } = setup(`<p><a href="blob:site/x">링크</a><svg><image href="blob:site/y"></image></svg></p>`);
  const doc = new DOMParser().parseFromString(site.page(), "text/html");
  expect(doc.querySelector("a")!.hasAttribute("href")).toBe(false);
  expect(site.page()).toContain('href="blob:site/y"');
});

test("그릴 문서에는 번호와 막는 규칙이 붙고, 글에는 붙지 않는다", () => {
  const site = openSource(newSite(siteWords()));
  expect(site.page()).toMatch(/^<!DOCTYPE html>\s*<meta http-equiv="Content-Security-Policy"/);
  expect(site.page()).toMatch(/<section class="cover" data-gx-sid="\d+">/);
  expect(site.text()).not.toMatch(/data-gx|http-equiv/);
});
