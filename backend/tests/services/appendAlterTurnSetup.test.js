/**
 * appendAlterTurn — 설정 카드 요약(setup)은 user 메시지에만 저장된다
 */
const mockSave = jest.fn(async function save() {
  return this;
});

const mockConversation = {
  _id: "507f1f77bcf86cd799439011",
  user: "507f1f77bcf86cd799439099",
  school: "507f1f77bcf86cd799439088",
  season: "507f1f77bcf86cd799439077",
  messageCount: 2,
  lastSkill: "chat",
  titleCustom: false,
  save: mockSave,
  toObject() {
    const { save, toObject, ...rest } = this;
    return { ...rest };
  },
};

const mockMessageCreate = jest.fn();
const mockMessageRows = [];

jest.mock("../../src/models/AlterConversation.js", () => ({
  AlterConversation: () => ({
    findOne: jest.fn(async () => mockConversation),
    create: jest.fn(),
    // 활성 대화 표시 갱신 (activate)
    updateMany: jest.fn(async () => ({})),
  }),
}));

jest.mock("../../src/models/AlterMessage.js", () => ({
  AlterMessage: () => ({
    create: (...args) => mockMessageCreate(...args),
    findOne: () => ({ sort: () => ({ lean: async () => null }) }), // 이어 쓸 줄 찾기(alterRepeatedAsk.js)
    find: () => ({
      sort: () => ({
        limit: () => ({
          lean: async () => mockMessageRows,
        }),
      }),
    }),
  }),
}));

jest.mock("../../src/models/index.js", () => ({
  Season: () => ({
    findById: () => ({
      select: () => ({
        lean: async () => ({
          _id: "507f1f77bcf86cd799439077",
          school: "507f1f77bcf86cd799439088",
          year: "2026",
          term: "1",
        }),
      }),
    }),
  }),
}));

jest.mock("../../src/_s3/fileBucket.js", () => ({
  signUrlForView: () => "",
}));

import {
  appendAlterTurn,
  listAlterMessages,
} from "../../src/services/alterConversations.js";

const SETUP = {
  skill: "evaluation-draft",
  prepKind: "evaluation",
  title: "평가 초안",
  parts: ["항목 3", "학생 8"],
  options: [{ key: "studentCount", label: "학생", value: "8" }],
  guidelineIds: ["6575a1b2c3d4e5f6a7b8c9d0"],
};

const baseArgs = {
  academyId: "academy1",
  userId: "507f1f77bcf86cd799439099",
  seasonId: "507f1f77bcf86cd799439077",
  conversationId: "507f1f77bcf86cd799439011",
  skill: "evaluation-draft",
  pageType: "evaluation",
  contextLabel: "평가",
};

const createdDocs = () => mockMessageCreate.mock.calls.map(([doc]) => doc);

describe("appendAlterTurn setup", () => {
  beforeEach(() => {
    mockMessageCreate.mockReset();
    mockMessageCreate.mockImplementation(async (doc) => {
      const row = { ...doc, _id: "msg1", createdAt: new Date() };
      return { ...row, toObject: () => ({ ...row }) };
    });
    mockConversation.messageCount = 2;
    mockConversation.lastSkill = "chat";
  });

  test("시작 저장: user 메시지에 setup이 들어가고 working 상태가 된다", async () => {
    const result = await appendAlterTurn({
      ...baseArgs,
      userMessage: "평가 초안을 작성해 주세요",
      assistantMessage: null,
      setup: SETUP,
      markWorking: true,
    });

    const docs = createdDocs();
    expect(docs).toHaveLength(1);
    expect(docs[0].role).toBe("user");
    expect(docs[0].setup).toEqual(SETUP);
    expect(result.messages[0].setup).toEqual(SETUP);
    expect(mockConversation.status).toBe("working");
    expect(mockConversation.messageCount).toBe(3);
  });

  test("assistant 메시지에는 setup을 넣지 않는다", async () => {
    await appendAlterTurn({
      ...baseArgs,
      userMessage: "평가 초안을 작성해 주세요",
      assistantMessage: "초안을 만들었습니다.",
      setup: SETUP,
    });

    const docs = createdDocs();
    expect(docs.map((d) => d.role)).toEqual(["user", "assistant"]);
    expect(docs[0].setup).toEqual(SETUP);
    expect(docs[1]).not.toHaveProperty("setup");
    expect(mockConversation.messageCount).toBe(4);
  });

  test("setup을 생략하면 user 메시지에 setup: null", async () => {
    await appendAlterTurn({
      ...baseArgs,
      userMessage: "안녕",
      assistantMessage: null,
    });
    expect(createdDocs()[0].setup).toBeNull();
  });

  test("완료 저장(userMessage == null)이면 setup을 저장하지 않는다", async () => {
    await appendAlterTurn({
      ...baseArgs,
      userMessage: null,
      assistantMessage: "초안을 만들었습니다.",
      setup: SETUP,
    });
    const docs = createdDocs();
    expect(docs).toHaveLength(1);
    expect(docs[0].role).toBe("assistant");
    expect(docs[0]).not.toHaveProperty("setup");
    expect(mockConversation.messageCount).toBe(3);
  });

  test("메시지 조회 행에 setup이 그대로 유지된다", async () => {
    mockMessageRows.splice(0, mockMessageRows.length, {
      _id: "m1",
      role: "user",
      content: "평가 초안을 작성해 주세요",
      attachments: [],
      setup: SETUP,
    });
    const { messages: rows } = await listAlterMessages({
      academyId: "academy1",
      userId: baseArgs.userId,
      conversationId: baseArgs.conversationId,
    });
    expect(rows[0].setup).toEqual(SETUP);
  });
});
