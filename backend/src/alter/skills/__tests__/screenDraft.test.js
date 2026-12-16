import { copiesInsteadOfDraft, screenDraftSkill } from "../screenDraft.js";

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

describe("활동 복사는 활동 초안이 아니다(#1423)", () => {
  test("복사·복제하라는 말이면 복제 카드로", () => {
    expect(copiesInsteadOfDraft("activity-draft", "이 활동을 '[피클 시험] 28R 복사본'이라는 이름으로 복사해 줘")).toBe(true);
    expect(copiesInsteadOfDraft("activity-draft", "지금 연 양식을 복사해서 복사본 이름을 '복사본'으로 해 줘")).toBe(true);
    expect(copiesInsteadOfDraft("activity-draft", "이 설문 복제 해 줘")).toBe(true);
  });
  test("복사본을 고치라거나 복사하지 말라는 말, 다른 스킬은 그대로", () => {
    expect(copiesInsteadOfDraft("activity-draft", "복사본에서만 질문 순서를 '시간대, 이름'으로 바꿔 줘")).toBe(false);
    expect(copiesInsteadOfDraft("activity-draft", "복사하지 말고 이 활동 문항만 다듬어 줘")).toBe(false);
    expect(copiesInsteadOfDraft("document-draft", "이 문서 복사해 줘")).toBe(false);
  });
});
