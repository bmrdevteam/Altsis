/**
 * 스트림 턴은 조용한 동안 연결 유지 줄을 보내고, 대화 id를 먼저 알린다.
 * 2026-12-11 5차 측정: 긴 표·양식을 쓰는 동안 앞단이 연결을 끊어 화면은 network error,
 * 서버는 답을 저장해 둠. 화면이 저장된 답을 찾으려면 대화 id를 먼저 알아야 한다.
 */
const mockRun = jest.fn();
const mockTouch = jest.fn(async () => ({}));
const mockCarried = jest.fn(async () => []);
const mockAppend = jest.fn();
const mockNextAsks = jest.fn(async () => []);

jest.mock("../../src/services/aiSkills.js", () => ({
  SKILL_IDS: { AGENT: "agent", CHAT: "chat", SEARCH: "school-search" },
  SKILL_CATALOG: { chat: {}, agent: {} },
  assertSeasonAiAccess: async () => ({}),
  runAlterSkill: (...args) => mockRun(...args),
  studentModeTurn: () => true,
}));
jest.mock("../../src/services/alterConversations.js", () => ({
  appendAlterTurnOrStartNew: async () => ({ conversation: { _id: "c9" } }),
  appendAlterTurn: async (...args) => (await mockAppend(...args)) || { conversation: { _id: "c9" } },
  setAlterConversationStatus: jest.fn(),
  touchAlterConversationWorking: (...args) => mockTouch(...args),
}));
jest.mock("../../src/services/alterCarriedAttachments.js", () => ({
  carriedTextAttachments: async (...args) => (await mockCarried(...args)) || [],
  carriedImageAttachments: async () => [],
  recentTextAttachmentKeys: async () => [],
  readTextAttachments: async () => [],
  carriedFormDraft: async () => null,
  carriedWebApp: async () => null, carriedSources: async () => null,
  carriedDressed: async () => "",
  carriedOpenCard: async () => null,
  carriedNextAsks: async (...args) => (await mockNextAsks(...args)) || [],
}));
jest.mock("../../src/alter/policy/chipScope.js", () => ({ lockedChipRefusal: async () => null }));
jest.mock("../../src/alter/skills/dispatch.js", () => ({ attachApplyConfirmation: jest.fn() }));
jest.mock("../../src/routes/alterTurnSkill.js", () => ({
  codeOnlyTurn: () => null, quickFirst: async () => ({ result: null, spent: null }),
  filingFirst: (run) => run, chatOrRead: async (_run, _turn, _args, result) => result, openAsked: (result) => result,
  turnMessage: (_runAs, message) => message,
  resolveTurnSkill: () => ({ skill: "agent", chipSkill: null, customSkillId: null, runAs: "agent" }),
  isKnownTurnSkill: () => true,
}));
jest.mock("../../src/log/logger.js", () => ({ logger: { error: jest.fn(), info: jest.fn() } }));

const { runAlter, stopAlter, SSE_HEARTBEAT_MS } = require("../../src/routes/alterTurnHandler.js");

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

test("앞 답의 추천 글은 서버가 저장한 것으로만 넘기고, 이번 추천은 저장했을 때만 화면에 보낸다", async () => {
  mockNextAsks.mockImplementation(async () => ["제출 현황을 보여 줘"]);
  mockRun.mockImplementation(async () => ({ skill: "agent", text: "세 명이 냈어요.", links: [], nextAsk: "안 낸 사람도 보여 줘" }));
  const turn = async (body = {}) => {
    const res = stream();
    await runAlter(
      {
        user: { _id: "u1", academyId: "a1", auth: "teacher" },
        body: { season: "64b0000000000000000000a1", skill: "agent", message: "제출 현황을 보여 줘", conversationId: "64b0000000000000000000c9", context: { borrowedAsks: ["화면이 지어낸 값"] }, ...body },
      },
      res
    );
    return res.writes.find((w) => w.startsWith("event: done"));
  };
  expect(await turn()).toContain('"nextAsk":"안 낸 사람도 보여 줘"');
  expect(mockNextAsks).toHaveBeenLastCalledWith({ academyId: "a1", userId: "u1", conversationId: "64b0000000000000000000c9" });
  expect(mockRun.mock.calls.at(-1)[0].context.borrowedAsks).toEqual(["제출 현황을 보여 줘"]);
  expect(mockAppend.mock.calls.at(-1)[0].nextAsk).toBe("안 낸 사람도 보여 줘");
  expect(await turn({ persist: false })).not.toContain("nextAsk");
  mockAppend.mockImplementationOnce(async () => { throw new Error("db"); });
  expect(await turn()).not.toContain("nextAsk");
});

test("생각 과정 단계 줄을 화면에 보낸 문구 그대로 답과 함께 저장한다", async () => {
  mockRun.mockImplementation(async ({ onEvent }) => {
    onEvent("step", { message: "요청 살피는 중..." });
    onEvent("tool", { name: "roster", label: "학생 명단", status: "running" });
    onEvent("tool", { name: "roster", label: "학생 명단", status: "done", summary: "12명" });
    return { skill: "agent", text: "명단을 확인했습니다.", links: [] };
  });
  const res = stream();
  await runAlter(
    {
      user: { _id: "u1", academyId: "a1", auth: "teacher" },
      body: { season: "64b0000000000000000000a1", skill: "agent", message: "우리 반 명단 보여 줘", context: {} },
    },
    res
  );
  // 도구 줄은 서버가 정한 문구(text)를 같이 보낸다. 화면과 저장본이 같은 문구가 된다.
  const toolDone = res.writes.find((w) => w.startsWith("event: tool") && w.includes('"done"'));
  expect(toolDone).toContain('"text":"학생 명단: 12명"');
  expect(mockAppend).toHaveBeenCalledTimes(1);
  // 진행 중 줄은 같은 도구의 결과 줄로 바뀌고, 잠깐 줄(설정 확인 중)은 다음 줄이 오면 빠진다.
  expect(mockAppend.mock.calls[0][0].thinking).toEqual(["요청 살피는 중...", "학생 명단: 12명"]);
});

test("멈춘 턴은 답을 저장하지 않고 대화를 바로 푼다", async () => {
  const { setAlterConversationStatus } = require("../../src/services/alterConversations.js");
  setAlterConversationStatus.mockClear().mockResolvedValue({});
  mockAppend.mockClear();
  const user = { _id: "u1", academyId: "a1", auth: "teacher" };
  const body = { season: "64b0000000000000000000a1", skill: "agent", message: "계획표 만들어 줘", context: {}, turnId: "turn-0009" };
  const said = { status: jest.fn(() => said), send: jest.fn() };
  mockRun.mockImplementation(async () => {
    await stopAlter({ user, body: { turnId: body.turnId } }, said);
    return { skill: "agent", text: "만들었습니다.", links: [] };
  });
  const res = stream();
  await runAlter({ user, body }, res);
  expect(said.send).toHaveBeenCalledWith({ stopped: true });
  expect(setAlterConversationStatus).toHaveBeenCalledWith({ academyId: "a1", userId: "u1", conversationId: "c9", status: "idle" });
  expect(setAlterConversationStatus).toHaveBeenCalledTimes(1);
  expect(mockAppend).not.toHaveBeenCalled();
  expect(res.writes.some((w) => w.startsWith("event: done") || w.startsWith("event: error"))).toBe(false);
  expect(res.ended).toBe(true);
});

test("쓰는 중인 글(delta)을 그대로 보내고, 멈추면 쓴 데까지를 대화에 남긴다", async () => {
  let reached;
  const begun = new Promise((resolve) => (reached = resolve));
  let release;
  mockRun.mockImplementation(async ({ onEvent }) => {
    onEvent("delta", { text: "첫째는" });
    onEvent("delta", { text: " 줄 세우기" });
    reached();
    await new Promise((resolve) => (release = resolve));
    return { skill: "agent", text: "첫째는 줄 세우기예요.", links: [] };
  });
  mockAppend.mockClear();
  const res = stream();
  const turnId = "turn-live-01";
  const turn = runAlter({ user: { _id: "u1", academyId: "a1", auth: "teacher" }, body: { season: "64b0000000000000000000a1", skill: "agent", message: "활동 추천", turnId, context: {} } }, res);
  await begun;
  const answer = { status: () => answer, send: (body) => body };
  expect(await stopAlter({ user: { _id: "u1" }, body: { turnId } }, answer)).toEqual({ stopped: true });
  release();
  await turn;
  expect(res.writes.filter((w) => w.startsWith("event: delta"))).toHaveLength(2);
  expect(res.writes.some((w) => w.startsWith("event: done"))).toBe(false);
  expect(mockAppend).toHaveBeenCalledTimes(1);
  expect(mockAppend.mock.calls[0][0]).toMatchObject({ conversationId: "c9", userMessage: null, assistantMessage: "첫째는 줄 세우기", outcome: { state: "stopped" }, markWorking: false });
});

test("답을 만들며 남긴 사용 기록의 Alt를 모두 더해 답과 함께 저장하고 화면에 보낸다", async () => {
  const { addTurnAlts } = require("../../src/services/turnAlts.js");
  mockRun.mockImplementation(async ({ message }) => {
    message.split(",").forEach(addTurnAlts);
    return { skill: "agent", text: "답", links: [] };
  });
  const turn = async (message) => {
    const res = stream();
    await runAlter({ user: { _id: "u1", academyId: "a1", auth: "teacher" }, body: { season: "64b0000000000000000000a1", skill: "agent", message, context: {} } }, res);
    const done = res.writes.find((w) => w.startsWith("event: done"));
    return JSON.parse(done.split("data: ")[1]).altTokens;
  };
  // 동시에 도는 두 턴이 서로의 양을 세지 않는다.
  expect(await Promise.all([turn("3000,1300"), turn("500")])).toEqual([4300, 500]);
  expect(await turn("700")).toBe(700);
  expect(mockAppend.mock.calls.at(-1)[0].altTokens).toBe(700);
  expect(await turn("0")).toBe(0); // 모델을 부르지 않은 답
});
