import { turnReply } from "../../src/routes/alterTurnReply.js";

describe("turnReply (2026-12-11 측정: 되묻기 카드가 화면에 안 보임)", () => {
  test("되묻기·확인·초안을 함께 싣고 이미지는 주소와 설명, 파일을 받을 이름만", () => {
    const ask = { id: "a1", question: "누구에게 열까요?", options: [{ label: "교사" }, { label: "학생" }] };
    const reply = turnReply(
      {
        skill: "agent",
        text: "누구에게 열까요?",
        ask,
        images: [{ url: "https://x/y.png", key: "k", alt: "", size: 10 }],
      },
      "c1"
    );
    expect(reply).toMatchObject({ skill: "agent", message: "누구에게 열까요?", ask, conversationId: "c1" });
    expect(reply.images).toEqual([{ key: "k", url: "https://x/y.png", alt: "생성된 이미지" }]);
    expect(reply).toMatchObject({ draft: null, confirmation: null, scheduleProposal: null, links: [] });
  });
  test("an AI task request rides on the reply for the request card", () => {
    const aiTask = { code: "K7Q2M", kind: "document", title: "안내", text: "t", files: [], messageId: "m1" };
    expect(turnReply({ skill: "agent", text: "AI 작업 요청을 만들었어요.", aiTask }, "c1").aiTask).toEqual(aiTask);
    expect(turnReply({ skill: "agent", text: "x" }, "c1").aiTask).toBeUndefined();
  });

  test("토큰 수는 JSON 답(챗봇)에도 실린다: 측정이 Alt를 센다", () => {
    const usage = { totalTokens: 1234 };
    expect(turnReply({ skill: "chat", text: "답", tokenUsage: usage }, "c1").tokenUsage).toEqual(usage);
    expect(turnReply({ skill: "chat", text: "답" }, "c1").tokenUsage).toBeUndefined();
  });
});
