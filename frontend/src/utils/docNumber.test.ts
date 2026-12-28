import { joinFormat, previewDocNo, splitFormat } from "./docNumber";

it("번호 규칙을 자리와 글자로 나누고 그대로 되돌린다", () => {
  for (const format of ["{year}-{no}", "제{year}-{no}호", "{form} {no}", "글자만", ""]) expect(joinFormat(splitFormat(format))).toBe(format);
  expect(splitFormat("제{year}-{no}호")).toEqual({ lead: "제", items: [{ token: "year", after: "-" }, { token: "no", after: "호" }] });
});

it("다음 문서의 번호를 규칙대로 보인다", () => {
  const value = { year: 2024, seq: 206, form: "성적표" };
  expect(previewDocNo({ format: "{year}-{no}", digits: 0, startMonth: 1 }, value)).toBe("2024-206");
  expect(previewDocNo({ format: "{form} 제{no}호", digits: 4, startMonth: 0 }, value)).toBe("성적표 제0206호");
});
