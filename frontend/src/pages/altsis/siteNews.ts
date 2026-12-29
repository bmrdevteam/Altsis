/**
 * 첫 페이지 문서의 새 소식 자리를 채운다. 문서는 사람이 고칠 수 있으므로 자리는 표시(data-altsis-news)로 찾는다:
 *   data-altsis-news="1"  그 안의 [data-news-title]·[data-news-text]를 가장 새로운 소식으로
 *   data-altsis-news="4"  첫 아이를 본으로, 소식 네 개로 되풀이한다. 키는 [data-key], 갈 곳은 a[href]
 * 표시가 없거나 소식이 없으면 문서에 적힌 글이 그대로 남는다.
 */
import { newsHref } from "./altsisPath";
import { KEY_NAME } from "./guideKeys";
import { TNews } from "./newsList";

/** 문서 안의 링크는 늘 /guide로 적는다. 앱이 열 때 지금 자리로 바꾼다(altsisPath.innerHref) */
const BASE = "/guide";

const write = (box: Element, { key, title, text, to }: TNews) => {
  const put = (name: string, value: string) => {
    const spot = box.querySelector(`[data-news-${name}]`);
    if (spot) spot.textContent = value;
  };
  put("title", title);
  put("text", text);
  const cap = box.querySelector("[data-news-key]");
  if (cap) {
    cap.setAttribute("data-key", key);
    cap.textContent = KEY_NAME[key];
  }
  if (box.hasAttribute("data-key")) box.setAttribute("data-key", key);
  box.querySelector("a[data-news-link]")?.setAttribute("href", newsHref(BASE, to) || `${BASE}/news`);
};

export const fillNews = (html: string, news: TNews[]): string => {
  if (!news.length || !html.includes("data-altsis-news")) return html;
  const doc = new DOMParser().parseFromString(html, "text/html");
  doc.querySelectorAll("[data-altsis-news]").forEach((box) => {
    const count = Number(box.getAttribute("data-altsis-news")) || 1;
    if (count === 1) {
      write(box, news[0]);
      return;
    }
    const model = box.firstElementChild;
    if (!model) return;
    box.replaceChildren(
      ...news.slice(0, count).map((item) => {
        const copy = model.cloneNode(true) as Element;
        write(copy, item);
        return copy;
      }),
    );
  });
  return `<!DOCTYPE html>\n${doc.documentElement.outerHTML}`;
};
