import { GRADE_WHERE, resolveGradingContext } from "../lib/gradingTarget.js";

describe("채점 스킬 문맥(규칙 분기와 use_skill 공통, #2753)", () => {
  test("채점 화면이 아니면 멈춰 grade_responses로 넘긴다(응답 id 없이 실행기에 닿지 않음)", () => {
    expect(resolveGradingContext({ ctx: { pageContext: { formId: "f1" }, message: "이 응답 채점해 줘" } })).toEqual({ stop: GRADE_WHERE });
  });
  test("채점 시트에서 응답 하나를 골라 넘긴다", () => {
    const grading = { formId: "f1", rows: [{ rowId: "r1", name: "가나다", empty: true }] };
    const found = resolveGradingContext({ ctx: { pageContext: { grading }, message: "채점해 줘" }, request: "채점해 줘" });
    expect(found.ctx.pageContext).toMatchObject({ pageType: "assessment-grade", formId: "f1", rowIds: ["r1"] });
    expect(found.request).toMatch(/대상: 가나다/);
  });
  test("패널에서 고른 응답이 있으면 그대로 둔다", () => {
    expect(resolveGradingContext({ ctx: { pageContext: { pageType: "assessment-grade", formId: "f1", rowIds: ["r1"] } } })).toBeNull();
  });
});
