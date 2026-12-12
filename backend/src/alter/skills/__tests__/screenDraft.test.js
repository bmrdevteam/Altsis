import { screenDraftSkill } from "../screenDraft.js";

describe("열린 편집기가 초안 종류를 정한다(#814)", () => {
  test("활동 편집 화면의 양식 초안은 활동 초안으로", () => {
    expect(screenDraftSkill({ skillId: "form-draft", request: "설문에 문항 추가" }, { pageType: "activity" })).toEqual({
      skillId: "activity-draft",
      request: "설문에 문항 추가",
    });
  });
  test("다른 화면·다른 스킬은 그대로", () => {
    expect(screenDraftSkill({ skillId: "form-draft" }, { pageType: "form-editor" }).skillId).toBe("form-draft");
    expect(screenDraftSkill({ skillId: "activity-draft" }, { pageType: "form-editor" }).skillId).toBe("activity-draft");
    expect(screenDraftSkill({ skillId: "document-draft" }, { pageType: "activity" }).skillId).toBe("document-draft");
    expect(screenDraftSkill({ skillId: "form-draft" }, null).skillId).toBe("form-draft");
  });
});
