/** 바로 열리는 홈페이지 문서의 규칙(_s3/sendSiteDoc.js): 앱과 같은 출처라 스크립트가 보는 사람의 권한으로 돌면 안 된다. */
jest.mock("../../src/_s3/fileBucket.js", () => ({ fileBucket: "files", fileS3: {} }));

import { readFileSync } from "fs";
import { resolve } from "path";
import { siteDocCsp } from "../../src/_s3/sendSiteDoc.js";

test("스크립트가 없는 문서는 스크립트를 모두 막는다", () => {
  const csp = siteDocCsp("<h1>안내</h1>");
  expect(csp).toContain("default-src 'none'");
  expect(csp).not.toMatch(/script-src|sandbox/);
});

test.each(["<script>x()</script>", '<a onclick="x()">가</a>', '<a href="javascript:x()">가</a>'])("스크립트가 있는 %s는 출처 없는 샌드박스에서만 돈다", (html) => {
  const csp = siteDocCsp(html);
  expect(csp).toContain("sandbox allow-scripts");
  expect(csp).not.toContain("allow-same-origin");
  expect(csp).toContain("form-action 'none'");
  expect(csp).not.toContain("connect-src");
});

test("바깥에서 불러오는 주소는 화면의 규칙과 같다", () => {
  const screen = readFileSync(resolve(__dirname, "../../../frontend/src/components/markdown/canvas/sandboxCsp.ts"), "utf8");
  const hosts = (text) => new Set([...text.matchAll(/https:\/\/[\w.-]+/g)].map(([host]) => host));
  const allowed = hosts(siteDocCsp("<script></script>"));
  expect([...hosts(screen)].sort()).toEqual([...allowed].sort());
});

test("낱말이 비슷할 뿐이면 스크립트가 아니다", () => {
  for (const html of ['<p>onclick= 은 이름이다</p><img alt="online" src="a.png">', "<b> onclick=x", "1 < 2 onclick="]) {
    expect(siteDocCsp(html)).not.toContain("sandbox");
  }
  expect(siteDocCsp("<b onclick=x")).toContain("sandbox");
});

test.each(["<a", "<a ", " a=", "<a a= ", "<a a=" + " ".repeat(1000)])("%j가 가득한 큰 문서도 곧바로 판정한다", (piece) => {
  const html = `<b ${piece.repeat(Math.ceil(5_000_000 / piece.length))}`;
  const start = Date.now();
  siteDocCsp(html);
  expect(Date.now() - start).toBeLessThan(3000);
});
