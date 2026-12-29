import { ACTIVITY_EDITOR_UNREAD, activityDraftContext, withUserAsk } from "../defs/useSkill.tool.js";

// #765: 활동 편집 화면에서 채팅으로 부른 초안이 지금 문항을 못 받아 새 설문을 지어냈다.
describe("활동 초안 문맥(#765)", () => {
  const fields = [
    { _id: "f1", label: "이름", type: "input" },
    { _id: "f2", label: "만족도", type: "radio", options: ["좋음", "보통"] },
  ];

  it("화면이 보낸 지금 양식을 다듬기 바탕으로 넘긴다", () => {
    const out = activityDraftContext({
      pageType: "activity",
      formId: "form-1",
      activityEditor: { title: "체험학습 설문", description: "설명", fields, settings: { anonymous: true }, rubrics: [] },
    });
    expect(out.error).toBeUndefined();
    expect(out.pageContext).toMatchObject({
      pageType: "activity",
      formId: "form-1",
      writeMode: "refine",
      currentTitle: "체험학습 설문",
      currentDescription: "설명",
      currentFields: fields,
      currentSettings: { anonymous: true },
    });
  });

  it("저장된 활동인데 지금 양식을 받지 못하면 초안을 만들지 않는다", () => {
    expect(activityDraftContext({ pageType: "activity", formId: "form-1" })).toEqual({ error: ACTIVITY_EDITOR_UNREAD });
  });

  it("빈 새 활동은 새로 만들기다", () => {
    const out = activityDraftContext({ pageType: "activity", activityEditor: { title: "", fields: [] } });
    expect(out.pageContext.writeMode).toBe("create");
    expect(activityDraftContext({ pageType: "activity" }).pageContext).toEqual({ pageType: "activity" });
  });
});

describe("withUserAsk (#1313)", () => {
  test("응답 초안에만 사용자 말을 화면 문맥에 싣는다", () => {
    const run = { pageContext: { formId: "f1" } };
    expect(withUserAsk("form-response-draft", { userMessage: "결재자는 김부장" }, run).pageContext).toEqual({
      formId: "f1",
      userAsk: "결재자는 김부장",
    });
    expect(withUserAsk("activity-draft", { userMessage: "x" }, run)).toBe(run);
    expect(withUserAsk("form-response-draft", {}, run)).toBe(run);
  });
});
