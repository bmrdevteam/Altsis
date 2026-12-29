import { embedHtml, embedLink, embedUrl, isEmbedUrl, linkEmbeds } from "./siteEmbed";
import { cleanSite, frameSite, siteText } from "./sitePage";

const ID = "dQw4w9WgXcQ";
const VIDEO = `https://www.youtube-nocookie.com/embed/${ID}`;
const parse = (html: string) => new DOMParser().parseFromString(html, "text/html");

test.each([`https://www.youtube.com/watch?v=${ID}`, `https://www.youtube.com/watch?app=desktop&v=${ID}`, `https://youtu.be/${ID}?si=a`, `https://youtube.com/shorts/${ID}`])("유튜브 주소 %s", (typed) => {
  expect(embedUrl("video", typed)).toBe(VIDEO);
});
test("다른 영상 주소는 끼울 수 없다", () => expect(embedUrl("video", "https://x.example/a.mp4")).toBeNull());

test("지도는 주소나 장소 이름, 구글 지도의 퍼가기 코드를 받는다", () => {
  const url = embedUrl("map", " 서울 세종대로 110 ") as string;
  expect(new URL(url).searchParams.get("q")).toBe("서울 세종대로 110");
  expect(isEmbedUrl(url)).toBe(true);
  expect(embedLink(url)).toContain("query=");
  expect(embedUrl("map", '<iframe src="https://www.google.com/maps/embed?pb=!1m18" width="600"></iframe>')).toBe("https://www.google.com/maps/embed?pb=!1m18");
  expect(embedUrl("map", "https://map.example/abc")).toBeNull();
});

test.each(["https://x.example/", "https://www.google.com.x.example/maps?", "https://www.google.com/search?q=a", "javascript:x()", ""])("끼울 수 없는 주소 %s", (src) => {
  expect(isEmbedUrl(src)).toBe(false);
});

test("고치고 읽는 화면에 끼운 영상은 남고 다른 곳은 빠진다", () => {
  const doc = parse(cleanSite(`<body>${embedHtml(VIDEO, "축제")}<iframe src="https://x.example"></iframe><iframe src="${VIDEO}" srcdoc="<script>x()</script>"></iframe></body>`));
  const frames = Array.from(doc.querySelectorAll("iframe"));
  expect(frames.map((frame) => frame.getAttribute("src"))).toEqual([VIDEO, VIDEO]);
  expect(frames.some((frame) => frame.hasAttribute("srcdoc"))).toBe(false);
  expect(frameSite("<p>가</p>")).toContain("frame-src https://www.youtube-nocookie.com/embed/");
});

test("스크립트가 있는 홈페이지에서는 새 창으로 여는 링크가 된다", () => {
  const doc = parse(linkEmbeds(`<body>${embedHtml(VIDEO, "축제")}<script>x()</script></body>`, { video: "영상", map: "지도" }));
  expect(doc.querySelector("iframe")).toBeNull();
  expect(doc.querySelector("a")?.getAttribute("href")).toBe(`https://www.youtube.com/watch?v=${ID}`);
  expect(doc.querySelector("a")?.textContent).toContain("축제");
});

test("검색과 Alter가 읽는 글에는 영상의 링크가 남는다", () => {
  expect(siteText(`<body><section>${embedHtml(VIDEO, "축제")}</section></body>`)).toBe(`[축제](https://www.youtube.com/watch?v=${ID})`);
});
