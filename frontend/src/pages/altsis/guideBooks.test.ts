import { readdirSync } from "fs";
import { join } from "path";
import { GUIDE_DOCS, GUIDE_DOCS_BY_LOCALE } from "pages/guide/guideDocs.generated";
import { bookSearch, downloadGuideBook, GUIDE_BOOKS, guideBookFile, guideBookOf } from "./guideBooks";

test("책자 파일마다 받을 이름이 있고, 안내 문서의 링크가 모두 열린다", () => {
  const files = readdirSync(join(__dirname, "../../../public/guide-books"));
  expect(files.sort()).toEqual(
    Object.keys(GUIDE_BOOKS)
      .map((id) => `${id}.pdf`)
      .sort(),
  );
  const key = "getting-started/books.md";
  [GUIDE_DOCS[key], GUIDE_DOCS_BY_LOCALE.en[key]].forEach((doc) => {
    const links = Array.from(doc.matchAll(/\((\/guide-books\/[^)]+)\)/g), ([, href]) => href);
    expect(links.length).toBeGreaterThan(1);
    links.forEach((href) => expect(guideBookOf(href)).not.toBe(""));
  });
});

test("책자의 주소만 알아보고, 나머지 주소는 그대로 둔다", () => {
  expect(guideBookOf("/guide-books/teacher.pdf")).toBe("teacher");
  ["/guide/docs", "/guide-books/none.pdf", "/guide-books/toString.pdf", "https://evil.example/guide-books/teacher.pdf"].forEach((href) => expect(guideBookOf(href)).toBe(""));
});

test("펼친 책자는 읽던 문서의 주소에 더하고, 덮으면 그 주소로 돌아온다", () => {
  const open = bookSearch("?doc=getting-started", "student");
  expect(open).toBe("?doc=getting-started&book=student");
  expect(bookSearch(open)).toBe("?doc=getting-started");
  expect(bookSearch("?book=student")).toBe("");
});

test("「받기」는 읽을 수 있는 이름으로 내려받는다", () => {
  const click = jest.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => undefined);
  downloadGuideBook("teacher");
  const [anchor] = click.mock.instances as unknown as HTMLAnchorElement[];
  expect(anchor.getAttribute("href")).toBe(guideBookFile("teacher"));
  expect(anchor.download).toBe("Altsis 소책자 교사용.pdf");
  click.mockRestore();
});
