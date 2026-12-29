import { asksInsteadOfDrafting, copiesActivity, resolveSendSkill } from "./resolveSendSkill";

describe("resolveSendSkill", () => {
  test("chat mode stays the chatbot, never document-review (server offers 「에이전트로」 for work)", () => {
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

  test("old search mode is sent to the agent, which has the school search tool", () => {
    expect(
      resolveSendSkill({
        selectedSkill: "search",
        pageType: "calendar",
        text: "미평가 학생 명단",
      })
    ).toBe("agent");
  });

  test("a restored school-work chip goes to the agent", () => {
    expect(
      resolveSendSkill({
        selectedSkill: "student-support",
        pageType: "archive",
        text: "기록 초안 작성해 줘",
      })
    ).toBe("agent");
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

describe("#776 묻기만 한 말은 작성·점검 칩이어도 대화로", () => {
  const ask =
    "홍길동03의 이번 학기 출결(결석·지각·조퇴)을 알려줘. 출결 기록이 없으면 없다고, 읽을 수 없으면 왜 읽을 수 없는지 구분해서 알려줘.";

  test("질문은 에이전트, 초안 지시는 그대로", () => {
    expect(asksInsteadOfDrafting(ask)).toBe(true);
    expect(asksInsteadOfDrafting("이 학생 결석 몇 번이야?")).toBe(true);
    expect(asksInsteadOfDrafting("협력 중심으로 다시 써 줘")).toBe(false);
    expect(asksInsteadOfDrafting("세특 초안 좀 더 짧게 줄여 줄래?")).toBe(false);
    expect(asksInsteadOfDrafting("관찰 기록을 근거로")).toBe(false);
    expect(asksInsteadOfDrafting("/평가 초안")).toBe(false);
  });

  test("평가 칩에서 출결 질문은 에이전트로 보낸다", () => {
    expect(
      resolveSendSkill({ selectedSkill: "evaluation-draft", pageType: "evaluation", text: ask })
    ).toBe("agent");
    expect(
      resolveSendSkill({
        selectedSkill: "evaluation-draft",
        pageType: "evaluation",
        text: "탐구 과정이 드러나게 써 줘",
      })
    ).toBe("evaluation-draft");
  });
});

describe("활동 복사 말은 작성·점검 칩이어도 대화로(#1423)", () => {
  const copy = "지금 연 '30R 활동 A' 양식을 복사해서 복사본 이름을 '30R 사본 검증'으로 해 줘.";
  it("activity-draft 칩에서 복사 요청은 agent", () => {
    expect(resolveSendSkill({ selectedSkill: "activity-draft", pageType: "activity", text: copy })).toBe("agent");
  });
  it("복사하지 말라는 말이나 다듬기 요청은 그대로 초안", () => {
    expect(resolveSendSkill({ selectedSkill: "activity-draft", pageType: "activity", text: "복사하지 말고 문항 순서만 바꿔 줘" })).toBe("activity-draft");
    expect(resolveSendSkill({ selectedSkill: "activity-draft", pageType: "activity", text: "문항 하나 더 추가해 줘" })).toBe("activity-draft");
  });
  it("copiesActivity는 띄어 쓴 말도 본다", () => {
    expect(copiesActivity("사본 하나 만들어 줘")).toBe(true);
    expect(copiesActivity("복사본에서만 순서를 바꿔")).toBe(false);
  });
});
