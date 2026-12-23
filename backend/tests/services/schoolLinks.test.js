import { linkHref, normalizeSchoolLinks } from "../../src/services/schoolLinks.js";

test("앞머리 없는 학교 링크 주소에 https를 붙인다(#2564)", () => {
  expect(linkHref("www.naver.com")).toBe("https://www.naver.com");
  expect(linkHref("https://a.kr")).toBe("https://a.kr");
  expect(normalizeSchoolLinks([{ title: " 네이버 ", url: "naver.com" }])).toEqual([{ title: "네이버", url: "https://naver.com" }]);
});
