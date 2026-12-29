import { drawSite } from "components/samples/render/site";
import { dressSite, wornLook } from "./siteLook";
import { newSite, siteBlock, siteWords } from "./sitePage";
import { addPage, pagesOf, placesOf, removePage, turnPage, workPages } from "./sitePages";
import { liveSite } from "./siteLive";
import { parseSite, readSite } from "./readSite";

const WORDS = { home: "홈", page: "쪽 2", text: "내용" };
const add = (html: string) => workPages(html, (doc) => addPage(doc, WORDS)).html;

test("메뉴가 있는 홈페이지는 그 메뉴에 쪽을 더한다", () => {
  const one = drawSite(
    { name: "별학교", menu: [["소개", 1]], foot: "주소", blocks: [{ kind: "quote", text: "하나", by: "가" }, { kind: "quote", text: "둘", by: "나" }] } as any,
    "indigo" as any,
  );
  const doc = parseSite(add(one));
  expect(Array.from(doc.querySelectorAll("header nav a"), (link) => link.textContent)).toEqual(["홈", "소개", "쪽 2"]);
  expect(Array.from(doc.body.children, ({ tagName }) => tagName)).toEqual(["HEADER", "MAIN", "MAIN", "FOOTER", "STYLE"]);
  expect(placesOf(doc).map(({ name }) => name)).toEqual(["홈", "쪽 2", "소개"]);
  // 첫 쪽을 빼면 그 안으로 가던 메뉴도 빠진다
  removePage(doc, "page-1");
  expect(doc.querySelectorAll("header nav a")).toHaveLength(0);
});

test("쪽이 여럿이어도 스타일을 갈아입고 Alter가 읽는다", () => {
  const html = add(newSite(siteWords()));
  expect(wornLook(html)).toEqual({ kind: "page", id: null });
  const dressed = dressSite(html, { id: "x", css: "a{}", fonts: "https://fonts.googleapis.com/css2?family=A", art: "" });
  expect(pagesOf(parseSite(dressed))).toHaveLength(2);
  expect(parseSite(dressed).querySelector("style[data-pages]")).not.toBeNull();
  const { view } = readSite(html, siteWords());
  expect(view?.sections).toHaveLength(3);
  expect(view?.menu).toEqual(["홈", "쪽 2"]);
});

test("없는 쪽을 부르면 첫 쪽을 펼친다", () => {
  const doc = parseSite(add(siteBlock("text", siteWords()) && newSite(siteWords())));
  expect(turnPage(doc, "page-2")).toBe("page-2");
  expect(turnPage(doc, "없음")).toBe("page-1");
  expect(doc.querySelectorAll("[data-here]")).toHaveLength(1);
  expect(turnPage(parseSite("<p>한 쪽</p>"), null)).toBeNull();
});

test("스크립트를 돌리는 칸도 메뉴로 쪽을 넘긴다", () => {
  expect(liveSite(add(newSite(siteWords())))).toContain('closest("main[data-page]")');
});
