/**
 * runAlter 핸들러(routes/alterTurnHandler.js) — 설정 카드 요약(setup) 배선
 * req.body.setup → normalizeAlterSetup → appendAlterTurn(시작 저장) / (시작 저장 실패 시에만) 완료 저장 → SSE done
 * normalizeAlterSetup 은 실제 구현을 사용한다.
 */
const mockAppendAlterTurn = jest.fn();
const mockSetStatus = jest.fn();
const mockRunAlterSkill = jest.fn();
const mockDetectSkill = jest.fn();
const mockWarn = jest.fn();


jest.mock("../../src/log/logger.js", () => ({
  logger: {
    info: () => {},
    error: () => {},
    debug: () => {},
    warn: (...a) => mockWarn(...a),
  },
}));
jest.mock("../../src/alter/policy/chipScope.js", () => ({
  lockedChipRefusal: async () => null,
}));
jest.mock("../../src/alter/skills/dispatch.js", () => ({
  attachApplyConfirmation: async ({ draft }) => ({ draft, confirmation: null }),
}));
jest.mock("../../src/routes/alterTurnSkill.js", () => ({
  // 칩·사용자 스킬 없이 요청 스킬(없으면 자동 판별, 그래도 없으면 chat)을 그대로 쓴다
  // 핸들러가 입력 검사에서 쓰는 스킬 확인(alter-feature-sweep 병합 뒤). 알려진 스킬만 통과한다.
  isKnownTurnSkill: (skill) => ["chat", "agent", "syllabus-draft", "evaluation-draft", "document-draft", "search"].includes(skill),
  codeOnlyTurn: () => null, chatOrRead: async (_run, _turn, _args, result) => result, openAsked: (result) => result,
  quickFirst: async () => ({ result: null, spent: null }),
  filingFirst: (run) => run,
  turnMessage: (_runAs, message) => message,
  resolveTurnSkill: ({ rawSkill, message, autoDetectSkill }) => {
    const skill = rawSkill || (autoDetectSkill ? mockDetectSkill(message) : null) || "chat";
    return { skill, chipSkill: null, customSkillId: null, runAs: skill };
  },
}));
jest.mock("../../src/services/aiSkills.js", () => ({
  // 팩토리는 import 보다 먼저 실행되므로 값은 인라인으로 둔다
  SKILL_IDS: {
    CHAT: "chat",
    SYLLABUS_DRAFT: "syllabus-draft",
    EVALUATION_DRAFT: "evaluation-draft",
    ARCHIVE_DRAFT: "archive-draft",
    DOCUMENT_DRAFT: "document-draft",
    DOCUMENT_REVIEW: "document-review",
    FORM_RESPONSE_DRAFT: "form-response-draft",
    ACTIVITY_DRAFT: "activity-draft",
    FORM_DRAFT: "form-draft",
    ASSESSMENT_GRADE: "assessment-grade",
    SEARCH: "search",
    AGENT: "agent",
  },
  assertSeasonAiAccess: async () => {},
  studentModeTurn: () => false,
  runAlterSkill: (...a) => mockRunAlterSkill(...a),
}));
jest.mock("../../src/services/alterAttachments.js", () => ({
  scopeAlterAttachments: (a) => a,
}));
jest.mock("../../src/services/alterConversations.js", () => ({
  appendAlterTurn: (...a) => mockAppendAlterTurn(...a),
  appendAlterTurnOrStartNew: (...a) => mockAppendAlterTurn(...a),
  setAlterConversationStatus: (...a) => mockSetStatus(...a),
}));

import { runAlter } from "../../src/routes/alterTurnHandler.js";

const CONV_ID = "507f1f77bcf86cd799439011";
const GUIDELINE_ID = "507f1f77bcf86cd799439055";

const makeRes = () => {
  const res = {
    headers: {},
    writes: [],
    statusCode: null,
    body: undefined,
    ended: false,
  };
  res.setHeader = (k, v) => {
    res.headers[k] = v;
  };
  // Express처럼 헤더를 보내면 headersSent가 참이 된다(핸들러가 이 값으로 SSE 쓰기를 판단한다).
  res.flushHeaders = () => {
    res.headersSent = true;
  };
  res.write = (chunk) => {
    res.writes.push(chunk);
    return true;
  };
  res.end = () => {
    res.ended = true;
    return res;
  };
  res.status = (code) => {
    res.statusCode = code;
    return res;
  };
  res.send = (body) => {
    res.body = body;
    return res;
  };
  return res;
};

/** SSE 기록에서 이벤트 파싱 */
const sseEvents = (res) =>
  res.writes.map((w) => {
    const m = /^event: (.+)\ndata: (.*)\n\n$/s.exec(w);
    return { event: m[1], data: JSON.parse(m[2]) };
  });

const makeReq = (body) => ({
  body,
  user: { _id: "507f1f77bcf86cd799439099", academyId: "test-academy" },
});

const validSyllabusSetup = () => ({
  skill: "syllabus-draft",
  prepKind: "syllabus",
  title: "  강의계획서 작성  ",
  parts: ["수업 목표", 123, "평가 계획"],
  options: [
    { key: "writeMode", label: "작성 방식", value: "새 작성" },
    { key: "studentNames", label: "학생", value: "홍길동" },
    { key: "studentCount", label: "학생 수", value: "홍길동" },
  ],
  guidelineIds: [GUIDELINE_ID, "not-an-id"],
});

const expectedNormalized = {
  skill: "syllabus-draft",
  prepKind: "syllabus",
  title: "강의계획서 작성",
  parts: ["수업 목표", "평가 계획"],
  options: [{ key: "writeMode", label: "작성 방식", value: "새 작성" }],
  guidelineIds: [GUIDELINE_ID],
};

beforeEach(() => {
  mockAppendAlterTurn.mockImplementation(async () => ({
    conversation: { _id: CONV_ID },
  }));
  mockSetStatus.mockImplementation(async () => ({}));
  mockDetectSkill.mockImplementation(() => "chat");
  mockRunAlterSkill.mockImplementation(async ({ skill }) => ({
    skill,
    text: "완료",
    review: null,
    draft: { ok: true },
    links: [],
    tokenUsage: { total: 1 },
  }));
});

describe("runAlter setup wiring (SSE prep skill)", () => {
  test("normalized setup goes to start save, end save gets setup:null, SSE done includes setup", async () => {
    const res = makeRes();
    await runAlter(
      makeReq({
        season: "507f1f77bcf86cd799439022",
        skill: "syllabus-draft",
        message: "작성해줘",
        setup: validSyllabusSetup(),
      }),
      res,
    );

    expect(res.headers["Content-Type"]).toBe("text/event-stream");
    expect(mockAppendAlterTurn).toHaveBeenCalledTimes(2);

    const startArgs = mockAppendAlterTurn.mock.calls[0][0];
    expect(startArgs.markWorking).toBe(true);
    expect(startArgs.userMessage).toBe("작성해줘");
    expect(startArgs.assistantMessage).toBeNull();
    expect(startArgs.setup).toEqual(expectedNormalized);

    const endArgs = mockAppendAlterTurn.mock.calls[1][0];
    expect(endArgs.markWorking).toBe(false);
    expect(endArgs.userMessage).toBeNull();
    expect(endArgs.setup).toBeNull();

    const done = sseEvents(res).find((e) => e.event === "done");
    expect(done).toBeDefined();
    expect(done.data.setup).toEqual(expectedNormalized);
    expect(done.data.conversationId).toBe(CONV_ID);
    expect(res.ended).toBe(true);
  });

  test("start save failure → end save carries user message and setup", async () => {
    mockAppendAlterTurn
      .mockImplementationOnce(async () => {
        throw new Error("db down");
      })
      .mockImplementationOnce(async () => ({ conversation: { _id: CONV_ID } }));

    const res = makeRes();
    await runAlter(
      makeReq({
        season: "507f1f77bcf86cd799439022",
        skill: "syllabus-draft",
        message: "작성해줘",
        setup: validSyllabusSetup(),
      }),
      res,
    );

    expect(mockAppendAlterTurn).toHaveBeenCalledTimes(2);
    const endArgs = mockAppendAlterTurn.mock.calls[1][0];
    expect(endArgs.userMessage).toBe("작성해줘");
    expect(endArgs.setup).toEqual(expectedNormalized);

    const done = sseEvents(res).find((e) => e.event === "done");
    expect(done.data.setup).toEqual(expectedNormalized);
    expect(done.data.conversationId).toBe(CONV_ID);
  });

  test("setup/skill mismatch is dropped to null; run still succeeds", async () => {
    const res = makeRes();
    await runAlter(
      makeReq({
        season: "507f1f77bcf86cd799439022",
        skill: "syllabus-draft",
        message: "x",
        setup: { ...validSyllabusSetup(), skill: "evaluation-draft" },
      }),
      res,
    );

    expect(mockRunAlterSkill).toHaveBeenCalledTimes(1);
    expect(mockAppendAlterTurn.mock.calls[0][0].setup).toBeNull();
    const done = sseEvents(res).find((e) => e.event === "done");
    expect(done.data.setup).toBeNull();
    expect(sseEvents(res).some((e) => e.event === "error")).toBe(false);
    expect(mockWarn).toHaveBeenCalled();
  });

  test("normalizeAlterSetup throwing never breaks the run → setup null + warn", async () => {
    const res = makeRes();
    const throwingSetup = {
      prepKind: "syllabus",
      get skill() {
        throw new Error("getter\nboom");
      },
    };
    await runAlter(
      makeReq({
        season: "507f1f77bcf86cd799439022",
        skill: "syllabus-draft",
        message: "x",
        setup: throwingSetup,
      }),
      res,
    );
    expect(mockRunAlterSkill).toHaveBeenCalled();
    expect(mockAppendAlterTurn.mock.calls[0][0].setup).toBeNull();
    const done = sseEvents(res).find((e) => e.event === "done");
    expect(done.data.setup).toBeNull();
    expect(sseEvents(res).some((e) => e.event === "error")).toBe(false);
    expect(mockWarn).toHaveBeenCalledWith(
      expect.stringContaining("normalize failed: getter boom"),
    );
  });

  test("non-string skill object does not throw before the try block", async () => {
    const res = makeRes();
    await runAlter(
      makeReq({
        season: "507f1f77bcf86cd799439022",
        skill: { toString: "not-callable" },
        message: "x",
        setup: validSyllabusSetup(),
      }),
      res,
    );
    // 입력 검사(alter-feature-sweep): 글자가 아닌 skill은 예외 없이 400 JSON으로 끝난다. SSE는 열지 않는다.
    expect(res.headers["Content-Type"]).toBeUndefined();
    expect(res.statusCode).toBe(400);
    expect(res.body).toHaveProperty("code");
    expect(mockRunAlterSkill).not.toHaveBeenCalled();
  });

  test("no setup sent → setup null everywhere, no warn log", async () => {
    const res = makeRes();
    await runAlter(
      makeReq({ season: "507f1f77bcf86cd799439022", skill: "evaluation-draft", message: "x" }),
      res,
    );
    expect(mockAppendAlterTurn.mock.calls[0][0].setup).toBeNull();
    const done = sseEvents(res).find((e) => e.event === "done");
    expect(done.data.setup).toBeNull();
    expect(mockWarn).not.toHaveBeenCalled();
  });

  test("persist:false → no appendAlterTurn, done still includes normalized setup", async () => {
    const res = makeRes();
    await runAlter(
      makeReq({
        season: "507f1f77bcf86cd799439022",
        skill: "syllabus-draft",
        message: "x",
        persist: false,
        setup: validSyllabusSetup(),
      }),
      res,
    );
    expect(mockAppendAlterTurn).not.toHaveBeenCalled();
    const done = sseEvents(res).find((e) => e.event === "done");
    expect(done.data.setup).toEqual(expectedNormalized);
  });
});

describe("runAlter setup wiring (chat skill)", () => {
  test("setup on chat skill is dropped; SSE done has setup:null", async () => {
    const res = makeRes();
    await runAlter(
      makeReq({
        season: "507f1f77bcf86cd799439022",
        skill: "chat",
        message: "안녕",
        setup: { ...validSyllabusSetup(), skill: "chat" },
      }),
      res,
    );

    expect(res.headers["Content-Type"]).toBe("text/event-stream");
    expect(sseEvents(res).find((e) => e.event === "done").data).toHaveProperty("setup", null);
    expect(mockAppendAlterTurn.mock.calls[0][0].setup).toBeNull();
    expect(mockWarn).toHaveBeenCalled();
  });

  test("chat without setup: SSE done includes setup:null key", async () => {
    const res = makeRes();
    await runAlter(makeReq({ season: "507f1f77bcf86cd799439022", message: "안녕" }), res);
    const done = sseEvents(res).find((e) => e.event === "done");
    expect(done.data.setup).toBeNull();
    expect(done.data.conversationId).toBe(CONV_ID);
  });
});

describe("runAlter setup wiring (error path)", () => {
  test("skill failure after start save → SSE error, status set to error", async () => {
    mockRunAlterSkill.mockImplementation(async () => {
      throw new Error("boom");
    });
    const res = makeRes();
    await runAlter(
      makeReq({
        season: "507f1f77bcf86cd799439022",
        skill: "syllabus-draft",
        message: "x",
        setup: validSyllabusSetup(),
      }),
      res,
    );
    expect(mockAppendAlterTurn).toHaveBeenCalledTimes(1);
    expect(mockAppendAlterTurn.mock.calls[0][0].setup).toEqual(expectedNormalized);
    expect(mockSetStatus).toHaveBeenCalledWith(
      expect.objectContaining({ conversationId: CONV_ID, status: "error" }),
    );
    expect(sseEvents(res).some((e) => e.event === "error")).toBe(true);
  });
});
