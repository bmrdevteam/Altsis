import { prepareAlterAgentCall } from "../../src/services/alterAgent.js";

const base = { academyId: "acad", user: { _id: "u1" }, academy: {}, season: { _id: "s".repeat(24) }, message: "일정 추가해 줘", loadImages: async () => [] };

describe("#1306 에이전트 턴은 저장되는 대화 id를 안다", () => {
  test("서버가 정한 대화 id가 ctx에 실려 확인 카드·작업 사본이 대화에 묶인다", () => {
    const id = "c".repeat(24);
    expect(prepareAlterAgentCall({ ...base, context: { conversationId: id } }).ctx.conversationId).toBe(id);
    expect(prepareAlterAgentCall({ ...base, context: { conversationId: "엉뚱한 값" } }).ctx.conversationId).toBe("");
    expect(prepareAlterAgentCall({ ...base, context: {} }).ctx.conversationId).toBe("");
  });
});
