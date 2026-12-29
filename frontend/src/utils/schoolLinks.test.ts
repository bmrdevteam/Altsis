import { linkHref, sameLinks, savableLinks } from "./schoolLinks";

test("주소 앞머리가 없으면 https를 붙인다(#2564)", () => {
  expect(linkHref("www.naver.com")).toBe("https://www.naver.com");
  expect(linkHref("http://a.kr")).toBe("http://a.kr");
  expect(linkHref("mailto:a@b.kr")).toBe("mailto:a@b.kr");
  expect(linkHref("/alt/x")).toBe("/alt/x");
});

test("빈 줄은 빼고 나머지를 저장하며, 줄 번호는 견주지 않는다", () => {
  const rows = [{ title: "", url: "" }, { title: " 네이버 ", url: "naver.com", tableRowIndex: 2 }];
  expect(savableLinks(rows)).toEqual([{ title: "네이버", url: "https://naver.com" }]);
  expect(sameLinks(rows, [{ title: "네이버", url: "https://naver.com" }])).toBe(true);
});
