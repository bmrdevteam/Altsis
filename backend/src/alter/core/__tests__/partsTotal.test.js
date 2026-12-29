import { matchTotals } from "../partsTotal.js";

const doc = "대상: 전교생 150명(1학년 47명, 2학년 52명, 3학년 51명)";
const said = "- 대상: 전교생 148명(1학년 47명, 2학년 52명, 3학년 51명)";

test("나눈 수의 합이 문서와 맞으면 답의 틀린 합계를 문서대로 고친다(2026-12-29 ch-05c)", () => {
  expect(matchTotals(said, doc, "인원은 학년별이 맞아")).toBe("- 대상: 전교생 150명(1학년 47명, 2학년 52명, 3학년 51명)");
});

test("문서가 다르게 적었거나 사용자의 이번 말을 옮긴 것이면 두고, 합이 맞으면 그대로다", () => {
  expect(matchTotals(said, "대상: 전교생 148명", "")).toBe(said);
  expect(matchTotals(said, `${doc}, 처음 메모는 148명`, "")).toBe(said);
  expect(matchTotals(said, doc, "중학교 전교생 148명으로 써 줘")).toBe(said);
  expect(matchTotals(said, "", "")).toBe(said);
  expect(matchTotals("참가 60명(어른 20명 포함)", "학생 20명", "")).toBe("참가 60명(어른 20명 포함)");
});
