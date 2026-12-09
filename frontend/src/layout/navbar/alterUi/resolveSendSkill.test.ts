import { resolveSendSkill } from "./resolveSendSkill";

describe("resolveSendSkill", () => {
  test("chat on docs page never upgrades to document-review", () => {
    const phrases = [
      "문서를 지침에 맞게 점검해 주세요",
      "문서 점검이 아니라 챗봇으로서 평가해 주세요",
      "생활기록부 검토",
    ];
    for (const text of phrases) {
      expect(
        resolveSendSkill({
          selectedSkill: "chat",
          pageType: "docs",
          text,
        })
      ).toBe("chat");
    }
  });

  test("document-review chip on docs still runs document-review", () => {
    expect(
      resolveSendSkill({
        selectedSkill: "document-review",
        pageType: "docs",
        text: "문서를 지침에 맞게 점검해 주세요",
      })
    ).toBe("document-review");
    expect(
      resolveSendSkill({
        selectedSkill: "document-review",
        pageType: "docs",
        text: "생활기록부 검토",
      })
    ).toBe("document-review");
  });

  test("agent chip stays on agent from any page", () => {
    expect(
      resolveSendSkill({
        selectedSkill: "agent",
        pageType: "calendar",
        text: "오늘 할 일과 결재 안내",
      })
    ).toBe("agent");
  });

  test("a form chip on the calendar stays on form-draft", () => {
    expect(
      resolveSendSkill({
        selectedSkill: "form-draft",
        pageType: "calendar",
        text: "10학년 주간 시간표 양식 초안을 만들어줘",
      })
    ).toBe("form-draft");
    expect(
      resolveSendSkill({
        selectedSkill: "form-draft",
        pageType: "calendar",
        text: "오늘 서울 날씨 검색해줘",
      })
    ).toBe("form-draft");
  });

  test("search chip stays on search from any page", () => {
    expect(
      resolveSendSkill({
        selectedSkill: "search",
        pageType: "calendar",
        text: "미평가 학생 명단",
      })
    ).toBe("search");
  });

  test("a school-work chip is sent as itself even when the words look like a draft request", () => {
    expect(
      resolveSendSkill({
        selectedSkill: "student-support",
        pageType: "archive",
        text: "기록 초안 작성해 줘",
      })
    ).toBe("student-support");
  });

  it("sends a restored school-work chip as agent when it is not allowed", () => {
    expect(
      resolveSendSkill({
        selectedSkill: "class-review",
        text: "이번 주 수업 점검해 줘",
        schoolWorkAllowed: false,
      })
    ).toBe("agent");
  });
});
