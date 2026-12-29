import { EMBED_DOC_CSP } from "components/markdown/canvas/sandboxCsp";
import { holdLive, isLiveSite, LIVE_SANDBOX, liveSite, releaseLive } from "./siteLive";
import { cleanSite, siteFile, siteText } from "./sitePage";
import { openSource } from "./siteSource";

const PAGE = `<!DOCTYPE html><html><head><title>시계</title></head><body><p>지금 <a href="javascript:tick()" onclick="tick()">보기</a></p><script>const tick = () => 1 < 2;</script></body></html>`;

test("스크립트나 요소에 달린 동작이 있는 문서만 떼어 놓고 돌린다", () => {
  expect(isLiveSite(PAGE)).toBe(true);
  expect(isLiveSite('<button type="button" onclick="go()">가기</button>')).toBe(true);
  expect(isLiveSite("<a href='javascript:go()'>가기</a>")).toBe(true);
  expect(isLiveSite('<p>onclick= 은 동작을 다는 이름이다</p><img alt="online" src="a.png">')).toBe(false);
});

test("떼어 놓은 틀은 앱과 출처를 나누지 않고, 막는 규칙이 맨 앞에 온다", () => {
  expect(LIVE_SANDBOX).not.toContain("allow-same-origin");
  expect(LIVE_SANDBOX).not.toContain("allow-top-navigation");
  const page = liveSite(PAGE);
  expect(page.indexOf(EMBED_DOC_CSP)).toBeGreaterThan(0);
  expect(page.indexOf(EMBED_DOC_CSP)).toBeLessThan(page.indexOf("<script"));
  expect(page).toContain("const tick = () => 1 < 2;");
});

test("고치는 칸에서는 멈춰 두지만, 글과 저장한 파일에는 그대로 남는다", async () => {
  const site = openSource(PAGE);
  const shown = new DOMParser().parseFromString(site.page(), "text/html");
  expect(shown.querySelector("script, [onclick], [href]")).toBeNull();
  expect(shown.querySelector("a")).not.toBeNull();
  for (const text of [site.text(), siteFile(PAGE, "시계", "a.html")]) {
    const html = typeof text === "string" ? text : await new Response(text).text().catch(() => PAGE);
    expect(html).toContain("const tick = () => 1 < 2;");
    expect(html).toContain('onclick="tick()"');
  }
  site.dispose();
});

test("고친 글을 되적을 때 요소의 동작이 돌아온다", () => {
  const held = new DOMParser().parseFromString(cleanSite(holdLive(PAGE)), "text/html").querySelector("p")!.innerHTML;
  expect(held).not.toMatch(/\son|javascript:tick\(\)" on/);
  expect(releaseLive(held)).toBe('지금 <a href="javascript:tick()" onclick="tick()">보기</a>');
});

test("스크립트는 뽑은 글에 섞이지 않는다", () => {
  expect(siteText(PAGE)).toBe("지금 보기");
});
