import { turnReply } from "../../src/routes/alterTurnHandler.js";

describe("turnReply (2026-12-11 측정: 되묻기 카드가 화면에 안 보임)", () => {
  test("되묻기·확인·초안을 함께 싣고 이미지는 주소와 설명만", () => {
    const ask = { id: "a1", question: "누구에게 열까요?", options: [{ label: "교사" }, { label: "학생" }] };
    const reply = turnReply(
      {
        skill: "agent",
        text: "누구에게 열까요?",
        ask,
        images: [{ url: "https://x/y.png", key: "k", alt: "" }],
      },
      "c1"
    );
    expect(reply).toMatchObject({ skill: "agent", message: "누구에게 열까요?", ask, conversationId: "c1" });
    expect(reply.images).toEqual([{ url: "https://x/y.png", alt: "생성된 이미지" }]);
    expect(reply).toMatchObject({ draft: null, confirmation: null, scheduleProposal: null, links: [] });
  });
  test("a handoff chosen before the work tells the screen to open its preview", () => {
    const reply = turnReply({ skill: "agent", text: "맡길 요청을 만들었어요.", handoff: { kind: "document", messageId: "m1", direct: true, request: "r" } }, "c1");
    expect(reply.handoff).toEqual({ kind: "document", messageId: "m1", direct: true });
    const after = turnReply({ skill: "agent", text: "초안", handoff: { kind: "document", messageId: "m2" } }, "c1");
    expect(after.handoff).toEqual({ kind: "document", messageId: "m2", direct: false });
  });
});
