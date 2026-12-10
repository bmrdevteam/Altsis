/**
 * runAlter 컨트롤러 — 설정 카드 요약(setup) 배선
 * req.body.setup → normalizeAlterSetup → appendAlterTurn(시작 저장) / (시작 저장 실패 시에만) 완료 저장 → SSE done / JSON 응답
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
jest.mock("../../src/models/Academy.js", () => ({ Academy: {} }));
jest.mock("../../src/models/index.js", () => ({ Season: () => ({}), School: () => ({}) }));
jest.mock("../../src/services/aiProvider.js", () => ({
  generateText: () => {},
  listProviderModels: () => {},
  resolveProvider: () => {},
  resolveModel: () => {},
  isValidProvider: () => true,
  pickPreferredModel: () => {},
}));
jest.mock("../../src/services/aiPromptPolicy.js", () => ({
  AI_ERRORS: { GENERATION_FAILED: "AI_GENERATION_FAILED" },
  FEATURE_PROFILES: {},
  normalizeGuidelines: () => {},
  extractSyllabusInputFields: () => {},
  buildGuidelinesTemplatePrompt: () => {},
  buildGuidelinesTemplateRetryPrompt: () => {},
  parseGuidelinesTemplate: () => {},
  FALLBACK_GUIDELINES_TEMPLATE: "",
}));
jest.mock("../../src/services/aiSafety.js", () => ({ maskSensitiveText: (t) => t }));
jest.mock("../../src/services/aiUsage.js", () => ({ logAIUsage: () => {} }));
jest.mock("../../src/services/entitlement.js", () => ({ assertCtrlEnabled: () => {} }));
jest.mock("../../src/services/aiUsageQuota.js", () => ({
  assertAiUserQuota: () => {},
  getMyAiUsage: () => {},
}));
jest.mock("../../src/services/aiSkills.js", () => ({
  // 팩토리는 import 보다 먼저 실행되므로 값은 인라인으로 둔다
  SKILL_IDS: {
    CHAT: "chat",
    SYLLABUS_DRAFT: "syllabus-draft",
    SYLLABUS_REVIEW: "syllabus-draft",
    EVALUATION_DRAFT: "evaluation-draft",
    ARCHIVE_DRAFT: "archive-draft",
    DOCUMENT_DRAFT: "document-draft",
    DOCUMENT_REVIEW: "document-review",
    FORM_RESPONSE_DRAFT: "form-response-draft",
    ACTIVITY_DRAFT: "activity-draft",
    FORM_DRAFT: "form-draft",
    ASSESSMENT_GRADE: "assessment-grade",
    SEARCH: "search",
  },
  listSkills: () => [],
  assertSeasonAiAccess: () => {},
  executeSyllabusDraftSkill: () => {},
  runAlterSkill: (...a) => mockRunAlterSkill(...a),
  detectSkillFromMessage: (...a) => mockDetectSkill(...a),
  mergeTokenUsage: () => {},
  resolveSkillPrepSettings: () => {},
  resolveSkillId: (s) => s,
}));
jest.mock("../../src/services/aiLibraryAcl.js", () => ({ isStaffAuth: () => true }));
jest.mock("../../src/services/alterConversations.js", () => ({
  listAlterConversations: () => {},
  createAlterConversation: () => {},
  listAlterMessages: () => {},
  renameAlterConversation: () => {},
  deleteAlterConversation: () => {},
  bulkDeleteAlterConversations: () => {},
  appendAlterTurn: (...a) => mockAppendAlterTurn(...a),
  setAlterConversationStatus: (...a) => mockSetStatus(...a),
}));
jest.mock("../../src/services/alterAttachmentUpload.js", () => ({
  receiveAlterAttachment: () => {},
}));
jest.mock("../../src/services/refineAlterPrompt.js", () => ({
  refineAlterPrompt: () => {},
}));
jest.mock("../../src/services/alterSearchCatalog.js", () => ({
  buildSearchScopeOptions: () => {},
}));

import { runAlter } from "../../src/controllers/ai.js";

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
  res.flushHeaders = () => {};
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
        season: "season-1",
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
        season: "season-1",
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
        season: "season-1",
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
        season: "season-1",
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
        season: "season-1",
        skill: { toString: "not-callable" },
        message: "x",
        setup: validSyllabusSetup(),
      }),
      res,
    );
    expect(res.headers["Content-Type"]).toBeUndefined();
    expect(res.body).toHaveProperty("setup", null);
  });

  test("no setup sent → setup null everywhere, no warn log", async () => {
    const res = makeRes();
    await runAlter(
      makeReq({ season: "season-1", skill: "evaluation-draft", message: "x" }),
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
        season: "season-1",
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

describe("runAlter setup wiring (JSON chat skill)", () => {
  test("setup on chat skill is dropped; JSON response has setup:null", async () => {
    const res = makeRes();
    await runAlter(
      makeReq({
        season: "season-1",
        skill: "chat",
        message: "안녕",
        setup: { ...validSyllabusSetup(), skill: "chat" },
      }),
      res,
    );

    expect(res.headers["Content-Type"]).toBeUndefined();
    expect(res.statusCode).toBe(200);
    expect(res.body).toHaveProperty("setup", null);
    expect(mockAppendAlterTurn.mock.calls[0][0].setup).toBeNull();
    expect(mockWarn).toHaveBeenCalled();
  });

  test("JSON response for chat without setup includes setup:null key", async () => {
    const res = makeRes();
    await runAlter(makeReq({ season: "season-1", message: "안녕" }), res);
    expect(res.statusCode).toBe(200);
    expect(res.body.setup).toBeNull();
    expect(res.body.conversationId).toBe(CONV_ID);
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
        season: "season-1",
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
