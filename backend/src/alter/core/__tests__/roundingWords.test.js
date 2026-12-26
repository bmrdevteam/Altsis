import { rightRounding } from "../roundingWords.js";

test("올림 단위의 이름을 셈에 맞춘다", () => {
  expect(rightRounding("1,191,000원 ÷ 46명 = 25,891.3원 → 25,900원(원 단위 올림)")).toBe("1,191,000원 ÷ 46명 = 25,891.3원 → 25,900원(십 원 단위 올림)");
  expect(rightRounding("1인당 25,900원(1,191,000원 ÷ 46명 = 25,891.3원, 원 단위 올림)")).toContain("25,891.3원, 십 원 단위 올림");
});
test("맞는 말과 셈이 없는 말은 그대로 둔다", () => {
  for (const text of ["25,891.3원 → 25,892원(원 단위 올림)", "25,891.3원 → 25,900원(백 원 단위 올림)", "원 단위 올림으로 셈합니다.", "46명, 1,191,000원(원 단위 올림)"]) expect(rightRounding(text)).toBe(text);
});
