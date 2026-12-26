import { amountWords } from "../../src/utils/hangulAmount.js";

describe("한글 금액", () => {
  test("숫자와 다른 한글 금액을 숫자에서 다시 만든다(teacher 8차 tc-draft-fieldtrip)", () => {
    expect(amountWords("- 합계: 금1,191,000원(금일백구십일만원)")).toBe("- 합계: 금1,191,000원(금일백일십구만일천원)");
    expect(amountWords("합계 1,191,000원(금일백구십일만원)")).toBe("합계 1,191,000원(금일백일십구만일천원)");
  });

  test("맞는 금액과 금액이 아닌 괄호는 그대로 둔다", () => {
    for (const text of ["금601,800원(금육십만일천팔백원)", "8,500원(개당 배송비 포함 지원)", "300,000원(20세트)"]) expect(amountWords(text)).toBe(text);
  });
});
