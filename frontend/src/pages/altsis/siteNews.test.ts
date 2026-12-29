/** 첫 페이지 문서의 새 소식 자리 */
import { fillNews } from "./siteNews";
import { TNews } from "./newsList";

const news: TNews[] = [
  { pull: 2, key: "shift", title: "입금 <계좌>", text: "비용을 고릅니다.", to: "learn#apply" },
  { pull: 1, key: "ctrl", title: "요약", text: "줄입니다.", to: "" },
];
const site = `<!DOCTYPE html><html><head><title>처음</title></head><body>
<a data-altsis-news="1"><b data-news-title>옛 제목</b><i data-news-text>옛 글</i></a>
<ul data-altsis-news="5"><li><span data-news-key data-key="alt">Alt</span><b data-news-title>본</b><a data-news-link href="#">자세히</a></li><li>지난 것</li></ul>
<script>window.a = "</b>"</script></body></html>`;
const read = (html: string) => new DOMParser().parseFromString(html, "text/html");

test("가장 새로운 소식과 목록을 채우고, 나머지는 그대로 둔다", () => {
  const doc = read(fillNews(site, news));
  expect(doc.querySelector("a[data-altsis-news]")?.textContent).toBe("입금 <계좌>비용을 고릅니다.");
  const rows = Array.from(doc.querySelectorAll("li"));
  expect(rows.map((row) => row.textContent)).toEqual(["Shift입금 <계좌>자세히", "Ctrl요약자세히"]);
  expect(rows.map((row) => row.querySelector("a")?.getAttribute("href"))).toEqual(["/guide/learn#apply", "/guide/news"]);
  expect(rows[0].querySelector("span")?.getAttribute("data-key")).toBe("shift");
  expect(doc.title).toBe("처음");
  expect(doc.querySelector("script")?.textContent).toBe('window.a = "</b>"');
});

test("소식이 없거나 자리가 없으면 문서를 건드리지 않는다", () => {
  expect(fillNews(site, [])).toBe(site);
  expect(fillNews("<p>글</p>", news)).toBe("<p>글</p>");
});
