import { readdirSync } from "fs";
import { join } from "path";
import { GUIDE_DOCS, GUIDE_DOCS_BY_LOCALE } from "pages/guide/guideDocs.generated";
import { downloadGuideBook, GUIDE_BOOKS, guideBookName } from "./guideBooks";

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
    links.forEach((href) => expect(guideBookName(href)).not.toBe(""));
  });
});

test("책자의 주소만 내려받고, 나머지 주소는 그대로 둔다", () => {
  const click = jest.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => undefined);
  expect(downloadGuideBook("/guide-books/teacher.pdf")).toBe(true);
  expect(click.mock.instances[0]).toMatchObject({ download: "Altsis 소책자 교사용.pdf" });
  ["/guide/docs", "/guide-books/none.pdf", "/guide-books/toString.pdf", "https://evil.example/guide-books/teacher.pdf"].forEach((href) => expect(downloadGuideBook(href)).toBe(false));
  expect(click).toHaveBeenCalledTimes(1);
  click.mockRestore();
});
