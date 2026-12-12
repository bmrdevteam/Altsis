/**
 * 스트림 턴은 조용한 동안 연결 유지 줄을 보내고, 대화 id를 먼저 알린다.
 * 2026-12-11 5차 측정: 긴 표·양식을 쓰는 동안 앞단이 연결을 끊어 화면은 network error,
 * 서버는 답을 저장해 둠. 화면이 저장된 답을 찾으려면 대화 id를 먼저 알아야 한다.
 */
const mockRun = jest.fn();
const mockTouch = jest.fn(async () => ({}));
const mockCarried = jest.fn(async () => []);

jest.mock("../../src/services/aiSkills.js", () => ({
  SKILL_IDS: { AGENT: "agent", CHAT: "chat", SEARCH: "school-search" },
  SKILL_CATALOG: { chat: {}, agent: {} },
  assertSeasonAiAccess: async () => ({}),
  runAlterSkill: (...args) => mockRun(...args),
  studentModeTurn: () => true,
}));
jest.mock("../../src/services/alterConversations.js", () => ({
  appendAlterTurnOrStartNew: async () => ({ conversation: { _id: "c9" } }),
  appendAlterTurn: async () => ({ conversation: { _id: "c9" } }),
  setAlterConversationStatus: jest.fn(),
  touchAlterConversationWorking: (...args) => mockTouch(...args),
}));
jest.mock("../../src/services/alterCarriedAttachments.js", () => ({
  carriedTextAttachments: async (...args) => (await mockCarried(...args)) || [],
  carriedImageAttachments: async () => [],
  carriedFormDraft: async () => null,
}));
jest.mock("../../src/alter/policy/chipScope.js", () => ({ lockedChipRefusal: async () => null }));
jest.mock("../../src/alter/skills/dispatch.js", () => ({ attachApplyConfirmation: jest.fn() }));
jest.mock("../../src/routes/alterTurnSkill.js", () => ({
  resolveTurnSkill: () => ({ skill: "agent", chipSkill: null, customSkillId: null, runAs: "agent" }),
  isKnownTurnSkill: () => true,
}));
jest.mock("../../src/log/logger.js", () => ({ logger: { error: jest.fn(), info: jest.fn() } }));

const { runAlter, SSE_HEARTBEAT_MS } = require("../../src/routes/alterTurnHandler.js");

const stream = () => {
  const res = { headersSent: false, writes: [], closers: [] };
  res.setHeader = () => {};
  res.flushHeaders = () => {
    res.headersSent = true;
  };
  res.write = (chunk) => res.writes.push(chunk);
  res.on = (event, fn) => event === "close" && res.closers.push(fn);
  res.end = () => {
    res.ended = true;
  };
  return res;
};

test("조용한 동안 연결 유지 줄을 보내고, 대화 id를 먼저 알리고, 끝나면 멈춘다", async () => {
  jest.useFakeTimers();
  let finish;
  mockRun.mockImplementation(() => new Promise((resolve) => (finish = resolve)));
  const res = stream();
  const turn = runAlter(
    {
      user: { _id: "u1", academyId: "a1", auth: "teacher" },
      body: { season: "64b0000000000000000000a1", skill: "agent", message: "주간 계획표 양식 만들어 줘", context: {} },
    },
    res
  );
  for (let i = 0; i < 5 && !finish; i += 1) await Promise.resolve();
  await jest.advanceTimersByTimeAsync(SSE_HEARTBEAT_MS * 4 + 10);
  const pings = res.writes.filter((w) => w.startsWith(": keep-alive"));
  expect(pings.length).toBe(4);
  expect(res.writes.some((w) => w.startsWith("event: conversation") && w.includes('"c9"'))).toBe(true);
  finish({ skill: "agent", text: "만들었습니다.", links: [] });
  await turn;
  // 도는 동안 대화가 살아 있다고 찍고(60초에 2번), 끝나면 멈춘다(core/workingLease.js).
  expect(mockTouch).toHaveBeenCalledTimes(2);
  expect(mockTouch).toHaveBeenCalledWith({ academyId: "a1", userId: "u1", conversationId: "c9" });
  const after = res.writes.length;
  await jest.advanceTimersByTimeAsync(SSE_HEARTBEAT_MS * 4);
  expect(res.writes.length).toBe(after);
  expect(mockTouch).toHaveBeenCalledTimes(2);
  expect(res.ended).toBe(true);
  jest.useRealTimers();
});

test("응답 객체에 이벤트 연결(on)이 없어도 턴은 끝까지 돈다", async () => {
  mockRun.mockImplementation(async () => ({ skill: "agent", text: "됐습니다.", links: [] }));
  const res = stream();
  delete res.on;
  await runAlter(
    {
      user: { _id: "u1", academyId: "a1", auth: "teacher" },
      body: { season: "64b0000000000000000000a1", skill: "agent", message: "안내문 써 줘", context: {} },
    },
    res
  );
  expect(res.writes.some((w) => w.startsWith("event: done"))).toBe(true);
  expect(res.ended).toBe(true);
});

test("이어지는 대화에서 앞 턴의 글 첨부를 다시 읽어 이번 턴 문맥(carriedAttachments)으로 넘긴다", async () => {
  const carried = [{ kind: "text", name: "성취도.csv", text: "이름,성취도\n김하늘,A", carried: true }];
  mockCarried.mockImplementationOnce(async () => carried);
  mockRun.mockImplementation(async () => ({ skill: "agent", text: "어느 항목에 넣을까요?", links: [] }));
  const res = stream();
  await runAlter(
    {
      user: { _id: "u1", academyId: "a1", auth: "teacher" },
      body: { season: "64b0000000000000000000a1", skill: "agent", message: "수행평가", conversationId: "64b0000000000000000000c9", context: { attachments: [] } },
    },
    res
  );
  expect(mockCarried).toHaveBeenLastCalledWith({ academyId: "a1", userId: "u1", conversationId: "64b0000000000000000000c9", attachments: [] });
  expect(mockRun.mock.calls.at(-1)[0].context.carriedAttachments).toEqual(carried);
});
