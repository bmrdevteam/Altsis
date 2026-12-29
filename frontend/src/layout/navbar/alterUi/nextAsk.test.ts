import i18n from "i18n";
import { nextAskOf } from "./nextAsk";

const ask = (over: Partial<Parameters<typeof nextAskOf>[0]> = {}) => nextAskOf({ messages: [], skill: "agent", student: false, ...over });

describe("추천 글 고르기", () => {
  afterEach(async () => {
    await i18n.changeLanguage("ko");
  });

  it("새 대화에서는 화면마다 정해 둔 부탁을 보인다", () => {
    expect(ask()).toBe("이번 주 일정을 정리해 줘");
    expect(ask({ pageType: "course-list" })).toBe("평가가 비어 있는 수업을 찾아 줘");
    expect(ask({ pageType: "archive" })).toBe("기록이 빠진 학생 수를 알려 줘");
    expect(ask({ pageType: "docs" })).toBe("가정통신문 초안을 써 줘");
    expect(ask({ pageType: "board" })).toBe("새로 올라온 글을 요약해 줘");
  });

  it("학생에게는 교사 일을 추천하지 않는다", () => {
    expect(ask({ student: true, pageType: "archive" })).toBe("이번 주 일정을 정리해 줘");
  });

  it("답을 받은 뒤에는 그 답과 함께 온 추천만 보인다", () => {
    const answered = { role: "assistant" as const, nextAsk: "다음 주 일정도 보여 줘" };
    expect(ask({ messages: [answered] })).toBe("다음 주 일정도 보여 줘");
    expect(ask({ messages: [answered], skill: "chat" })).toBe("다음 주 일정도 보여 줘");
    expect(ask({ messages: [answered, { role: "user" }] })).toBe("");
    expect(ask({ messages: [answered, { role: "assistant" }] })).toBe("");
  });

  it("설정 카드를 쓰는 스킬에는 보이지 않는다", () => {
    expect(ask({ skill: "document-draft", pageType: "calendar" })).toBe("");
  });

  it("새 챗봇 대화에는 열어 둔 화면으로 답할 수 있는 부탁만 보인다", () => {
    expect(ask({ skill: "chat", pageType: "calendar" })).toBe("이번 주 일정을 정리해 줘");
    expect(ask({ skill: "chat", pageType: "document" })).toBe("가정통신문 초안을 써 줘");
    expect(ask({ skill: "chat", pageType: "archive" })).toBe("");
    expect(ask({ skill: "chat" })).toBe("");
    expect(ask({ skill: "chat", student: true, pageType: "calendar" })).toBe("이번 주 일정을 정리해 줘");
    expect(ask({ skill: "chat", student: true, pageType: "document" })).toBe("");
  });

  it("영어 화면에는 영어 부탁만 보인다", async () => {
    await i18n.changeLanguage("en");
    expect(ask()).toBe("Summarize my schedule this week");
    expect(ask({ messages: [{ role: "assistant", nextAsk: "다음 주 일정도 보여 줘" }] })).toBe("");
  });
});
