import { docFindings, impossibleDates } from "../../src/services/alterDocFindings.js";
import { reviewFindingsBlock } from "../../src/services/alterReviewFindings.js";

const now = new Date("2026-12-26T03:00:00Z");

describe("글에서 코드가 확인하는 잘못", () => {
  test("달력에 없는 날짜", () => {
    expect(impossibleDates("일시: 12월 32일(금), 2월 30일, 2027. 2. 29.")).toEqual(["12월 32일", "2월 30일", "2027. 2. 29"]);
    expect(impossibleDates("2026년 12월 31일, 2월 29일, 2028-02-29, 3개월 45일간, 1.5.2")).toEqual([]);
  });
  test("달력과 다른 요일·틀린 합계를 한 번씩 알린다", () => {
    const found = docFindings("일시: 2027년 1월 4일(화)\n\n| 품명 | 수량 | 단가 | 금액 |\n|---|---|---|---|\n| 비커 | 2 | 1,000원 | 3,000원 |", { now });
    expect(found).toHaveLength(2);
    expect(found[0]).toContain("1월 4일(월)");
    expect(found[1]).toContain("2,000");
  });
  test("맞는 글에는 아무 말도 하지 않고, 점검 프롬프트에도 붙지 않는다", () => {
    const text = "일시: 2027년 1월 4일(월) 오후 2시";
    expect(docFindings(text, { now })).toEqual([]);
    expect(reviewFindingsBlock(text, {}, now)).toBe("");
    expect(reviewFindingsBlock("12월 32일(금)", {}, now)).toContain("달력에 없는 날짜");
  });
});
