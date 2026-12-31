/** 에이전트를 쓰지 않는 턴: 학원이 껐거나 사용자가 거절했다(routes/alterTurnAgentSwitch.js). */
import { agentStop, askedBefore, declinedAgent, refusalText, withoutAgent, withoutMark } from "../../src/routes/alterTurnAgentSwitch.js";
import { chatHandoff, handoffAsk, resolveTurnSkill } from "../../src/routes/alterTurnSkill.js";
import { chatBoundary } from "../../src/services/alterChatBoundary.js";

const CARD = "에이전트로 이어서 할까요?";
const STAY = "챗봇으로 답하기";
const user = (content) => ({ role: "user", content });
const alter = (content) => ({ role: "assistant", content });
const asked = [user("진로 수업에 활동 하나 만들어 줘"), alter(CARD)];

describe("넘김 카드의 거절", () => {
  test("챗봇이 묻는 카드에는 쓰지 않는 보기가 있다", () => {
    const { ask } = chatHandoff({ runAs: "chat", message: "진로 수업에 활동 하나 만들어 줘" });
    expect(ask.options.map((one) => one.label)).toEqual(["에이전트로", STAY]);
  });

  test.each([STAY, "아니", "아니요, 여기서 해 줘", "괜찮아요"])("「%s」는 거절이다", (message) => {
    expect(declinedAgent(message, asked)).toBe(true);
  });

  test("한 번 거절하면 그 대화에서는 다시 묻지 않는다", () => {
    const later = [...asked, user("아니"), alter("활동 초안입니다")];
    expect(declinedAgent("보드에 올려 줘", later)).toBe(true);
    const stop = agentStop({ academy: {}, runAs: "chat", message: "보드에 올려 줘", history: later });
    expect(chatHandoff({ runAs: "chat", message: "보드에 올려 줘", stop })).toBeNull();
  });

  test("카드를 두고 새 일을 시키거나 카드가 없던 대화는 거절이 아니다", () => {
    expect(declinedAgent("결재 목록을 보여 주고 승인해 줘", asked)).toBe(false);
    expect(declinedAgent("아니", [user("안녕"), alter("안녕하세요")])).toBe(false);
    expect(declinedAgent("에이전트로", asked) && resolveTurnSkill({ rawSkill: "chat", message: "에이전트로", history: asked }).runAs).not.toBe("chat");
  });

  test("단추를 누르면 카드 앞의 부탁에 챗봇이 답한다", () => {
    expect(askedBefore(STAY, asked)).toBe("진로 수업에 활동 하나 만들어 줘");
    expect(askedBefore("아니", asked)).toBe("아니");
    const turn = resolveTurnSkill({ rawSkill: "agent", message: STAY, history: asked });
    const stop = agentStop({ academy: {}, runAs: turn.runAs, message: STAY, history: asked });
    expect(withoutAgent(turn, stop).runAs).toBe("chat");
  });
});

describe("학원이 에이전트를 끔", () => {
  const academy = { alterAgentEnabled: false };

  test("저장하지 않은 학원은 켜진 것이다", () => {
    expect(agentStop({ academy: {}, runAs: "agent", message: "해 줘", history: [] })).toBe("");
  });

  test("학생 모드와 허락받은 남은 단계는 그대로 한다", () => {
    expect(agentStop({ academy, registration: { role: "student" }, runAs: "agent" })).toBe("");
    expect(agentStop({ academy, resume: { label: "이어 하기" }, runAs: "agent" })).toBe("");
    expect(agentStop({ academy, registration: { role: "teacher" }, runAs: "agent" })).toBe("off");
  });

  test.each([
    [{ rawSkill: "agent", message: "활동 만들어 줘" }, "chat", "chat"],
    [{ rawSkill: "agent", message: "해 줘", rawCustomSkillId: "a".repeat(24) }, "chat", "chat"],
    [{ rawSkill: "image-draft", message: "운동회 그림" }, "image-draft", "agent"],
    [{ rawSkill: "document-draft", message: "안내문" }, "document-draft", "document-draft"],
    [{ rawSkill: "form-response-draft", message: "채워 줘" }, "form-response-draft", "form-response-draft"],
  ])("%j → %s", (input, skill, runAs) => {
    expect(withoutAgent(resolveTurnSkill(input), "off")).toMatchObject({ skill, runAs, customSkillId: "" });
  });

  test("칩의 거절도 에이전트를 권하지 않는다", () => {
    expect(handoffAsk(null, { agent: false })).toBeNull();
    expect(handoffAsk({ id: "document-draft", title: "문서" }, { agent: false }).options).toEqual([{ label: "문서", skill: "document-draft" }]);
    expect(refusalText(`이 칩은 못 합니다. ${CARD}`, "off")).not.toContain(CARD);
    expect(refusalText(`이 칩은 못 합니다. ${CARD}`, "")).toContain(CARD);
  });
});

test("챗봇이 넘김 표시를 적어도 표시는 나가지 않는다", () => {
  expect(withoutMark({ text: "[[에이전트]]" }, "off").text).toContain("에이전트를 꺼 두었습니다");
  expect(withoutMark({ text: "초안입니다\n[[에이전트]]" }, "declined").text).toBe("초안입니다");
  expect(withoutMark({ text: "[[에이전트]]" }, "").text).toBe("[[에이전트]]");
  expect(chatBoundary({ noAgent: "off" })).not.toContain("[[에이전트]]");
  expect(chatBoundary({})).toContain("[[에이전트]]");
});
