import { summaryView } from "../serverLiveRun.js";

describe("summaryView 문제별 비용", () => {
  it("모델 호출 수와 부른 도구 이름만 싣고 답 원문은 싣지 않는다", () => {
    const doc = {
      _id: "r1",
      set: "baseline",
      status: "done",
      caseIds: ["a"],
      results: [
        {
          id: "a",
          pass: true,
          alt: 2.5,
          tokens: 25000,
          answer: "답 원문",
          turns: [{ cost: [{ stage: "loop" }, { stage: "loop" }, { stage: "review" }], tools: [{ name: "get_my_courses" }, { name: "find_settings", code: "NOT_FOUND" }] }],
        },
      ],
    };
    const view = summaryView(doc);
    expect(view.costs).toEqual([{ id: "a", alt: 2.5, pass: true, calls: 3, tools: ["get_my_courses", "find_settings:NOT_FOUND"] }]);
    expect(JSON.stringify(view)).not.toContain("답 원문");
  });
});
