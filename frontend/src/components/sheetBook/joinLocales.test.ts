import { joinLocales } from "./joinLocales";

test("같은 묶음을 조금 고쳐도 그 묶음의 나머지 글이 남는다", () => {
  const library = { "sheets-ui": { rightClick: { copy: "복사" }, statusbar: { sum: "Sum", copied: "복사됨" } } };
  expect(joinLocales([library, { note: { add: "메모" } }, { "sheets-ui": { statusbar: { sum: "합계" } } }])).toEqual({
    "sheets-ui": { rightClick: { copy: "복사" }, statusbar: { sum: "합계", copied: "복사됨" } },
    note: { add: "메모" },
  });
  expect(library["sheets-ui"].statusbar.sum).toBe("Sum");
});
