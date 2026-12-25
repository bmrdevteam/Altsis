import { formChoiceOf, formChoiceText } from "../lib/formChoice.js";
import { targetAsk } from "../lib/targets.js";

describe("같은 이름 양식 고르기(lib/formChoice.js)", () => {
  const board = { _id: "b1", name: "3학년" };
  const pairs = [
    { form: { _id: "a".repeat(24), title: "프로젝트 보고서", createdAt: "2026-12-01T01:00:00Z" }, board },
    { form: { _id: "b".repeat(24), title: "프로젝트 보고서", createdAt: "2026-12-20T01:00:00Z" }, board },
    { form: { _id: "a".repeat(24), title: "프로젝트 보고서", createdAt: "2026-12-01T01:00:00Z" }, board }, // 같은 양식이 두 번 와도 하나
  ];
  test("후보마다 id와 구별 단서(만든 날)를 붙인다", () => {
    const choice = formChoiceOf(pairs, "프로젝트 보고서");
    expect(choice.candidates).toEqual([
      { id: "a".repeat(24), label: "프로젝트 보고서 (3학년) · 12. 1. 만듦" },
      { id: "b".repeat(24), label: "프로젝트 보고서 (3학년) · 12. 20. 만듦" },
    ]);
    expect(formChoiceText(choice, "activity")).toContain(`[id ${"a".repeat(24)}]`);
  });
  test("카드 보기마다 양식 id가 ref로 달린다", () => {
    const ask = targetAsk({ mode: "chat" }, { choice: formChoiceOf(pairs, "프로젝트 보고서") });
    expect(ask.options.map((one) => one.ref)).toEqual(["a".repeat(24), "b".repeat(24)]);
    expect(ask.options[0].label).not.toBe(ask.options[1].label);
  });
});
