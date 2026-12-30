import { newNumbers } from "../lib/newNumbers.js";

describe("말한 적도 셈한 적도 없는 숫자", () => {
  const known = "3월 5일 3시, 공책 1,500원짜리 20권이랑 풀 800원짜리 10개";
  test("말한 단가와 수량으로 셈한 금액과 합계, 말한 시각은 빼고 지어낸 수만 남긴다", () => {
    const table = "| 품목 | 단가 | 수량 | 금액 |\n|---|---|---|---|\n| 공책 | 1,500 | 20 | 30,000 |\n| 풀 | 800 | 10 | 8,000 |\n| 합계 | | | 38,000 |";
    expect(newNumbers([table, "시작 15:00"], known)).toEqual([]);
    expect(newNumbers(["예산 45,000원"], known)).toEqual(["45000"]);
  });
  test("값이 없으면 빈 목록", () => expect(newNumbers()).toEqual([]));
});
