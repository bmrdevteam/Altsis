/**
 * /ai/alter 턴은 접근 검사를 통과한 뒤에만 대화를 저장한다.
 * 저장하는 첨부도 이 학원의 Alter 첨부 이미지로 거른다.
 */
const mockAssert = jest.fn();
const mockRun = jest.fn();
const mockAppend = jest.fn();

jest.mock("../../src/services/aiSkills.js", () => ({
  SKILL_IDS: { AGENT: "agent", CHAT: "chat", SEARCH: "school-search" },
  SKILL_CATALOG: { chat: {}, agent: {} },
  assertSeasonAiAccess: (...args) => mockAssert(...args),
  runAlterSkill: (...args) => mockRun(...args),
  studentModeTurn: ({ skill, customSkillId } = {}) => skill === "agent" && !customSkillId,
}));
jest.mock("../../src/services/alterConversations.js", () => ({
  appendAlterTurn: (...args) => mockAppend(...args),
  setAlterConversationStatus: jest.fn(),
}));
jest.mock("../../src/alter/policy/chipScope.js", () => ({ lockedChipRefusal: async () => null }));
jest.mock("../../src/alter/skills/dispatch.js", () => ({ attachApplyConfirmation: jest.fn() }));
jest.mock("../../src/routes/alterTurnSkill.js", () => ({
  codeOnlyTurn: () => null, quickFirst: async () => ({ result: null, spent: null }),
  filingFirst: (run) => run, chatOrRead: async (_run, _turn, _args, result) => result, openAsked: (result) => result,
  turnMessage: (_runAs, message) => message,
  resolveTurnSkill: () => ({ skill: "chat", chipSkill: null, customSkillId: null, runAs: "chat" }),
  isKnownTurnSkill: (skill) => ["chat", "agent"].includes(skill),
}));
jest.mock("../../src/log/logger.js", () => ({ logger: { error: jest.fn(), info: jest.fn() } }));

const { runAlter } = require("../../src/routes/alterTurnHandler.js");

const reply = () => {
  const res = { statusCode: 200 };
  res.status = (code) => {
    res.statusCode = code;
    return res;
  };
  res.send = (body) => {
    res.body = body;
    return res;
  };
  // 챗봇도 SSE로 답한다
  res.setHeader = () => {};
  res.flushHeaders = () => {
    res.headersSent = true;
  };
  res.events = [];
  res.write = (chunk) => res.events.push(String(chunk));
  res.end = () => res;
  return res;
};

const SEASON = "64b0000000000000000000a1";

const request = (context = {}) => ({
  user: { _id: "u1", academyId: "a1", auth: "member" },
  body: { season: SEASON, skill: "chat", message: "안녕", autoDetectSkill: false, context },
});

test("a user who cannot use Alter in that season gets the refusal and nothing is saved", async () => {
  mockAssert.mockRejectedValue(
    Object.assign(new Error("권한이 없습니다."), { code: "PERMISSION_DENIED", status: 403 })
  );
  const res = reply();
  await runAlter(request(), res);
  expect(res.statusCode).toBe(403);
  expect(mockAppend).not.toHaveBeenCalled();
  expect(mockRun).not.toHaveBeenCalled();
});

test("an allowed turn is saved with only this academy's Alter image attachments", async () => {
  mockAssert.mockResolvedValue({});
  mockAppend.mockResolvedValue({ conversation: { _id: "c1" } });
  mockRun.mockResolvedValue({ skill: "chat", text: "네", links: [] });
  const own = { kind: "image", key: "a1/alter/s1/1_x.png" };
  const res = reply();
  await runAlter(request({ attachments: [own, { kind: "image", key: "b2/alter/s1/1_y.png" }] }), res);
  expect(res.events.join("")).toContain('event: done\ndata: {');
  expect(mockAssert.mock.invocationCallOrder[0]).toBeLessThan(mockAppend.mock.invocationCallOrder[0]);
  expect(mockAppend.mock.calls[0][0].attachments).toEqual([own]);
});
