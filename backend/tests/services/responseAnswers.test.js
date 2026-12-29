import { answerError, dateRuleError, visibleAnswers } from "../../src/services/responseAnswers.js";

const id = (s) => ({ toString: () => s });
const form = {
  fields: [
    { _id: id("go"), label: "참가", type: "radio", permission: "respondent", options: ["참가", "불참"] },
    { _id: id("why"), label: "이유", type: "text", permission: "respondent", required: true, displayCondition: { enabled: true, logic: "and", conditions: [{ fieldId: "go", operator: "equals", value: "참가" }] } },
    { _id: id("days"), label: "날짜", type: "multiDate", permission: "respondent", validation: { minDate: "2026-12-28" } },
  ],
};

describe("처음 내기와 다시 내기가 같은 검사 (#2620)", () => {
  test("숨은 질문의 답은 비운다", () => {
    const answers = { go: "불참", why: "숨겨질 답" };
    expect(visibleAnswers(form.fields, answers)).toEqual({ go: "불참", why: null });
  });
  test("보이는 필수 질문이 비면 막는다", async () => {
    const answers = { go: "참가", why: "" };
    expect((await answerError(form, visibleAnswers(form.fields, answers), { answers }))?.message).toContain("이유");
  });
  test("시작일보다 앞선 날짜는 막는다", async () => {
    const answers = { go: "불참", days: ["2026-12-20"] };
    expect((await answerError(form, visibleAnswers(form.fields, answers), { answers }))?.message).toContain("2026-12-28 이후");
  });
  test("요일 제한", () => {
    expect(dateRuleError({ label: "날", validation: { allowedDays: [1, 2, 3, 4, 5] } }, "2026-08-02")?.message).toContain("요일");
    expect(dateRuleError({ label: "날", validation: { allowedDays: [1, 2, 3, 4, 5] } }, "2026-08-20")).toBeNull();
  });
});
