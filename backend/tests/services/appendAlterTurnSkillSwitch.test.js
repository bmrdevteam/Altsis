/**
 * 한 대화에서 스킬을 바꿔도 ALTER_SKILL_LOCKED 없이 append 되는지 검증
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
const mockUpdateMany = jest.fn(async () => ({ modifiedCount: 0 }));
const mockFindOne = jest.fn(async () => mockConversation);

jest.mock("../../src/models/AlterConversation.js", () => ({
  AlterConversation: () => ({
    findOne: (...args) => mockFindOne(...args),
    create: jest.fn(),
    updateMany: (...args) => mockUpdateMany(...args),
  }),
}));

jest.mock("../../src/models/AlterMessage.js", () => ({
  AlterMessage: () => ({
    create: (...args) => mockMessageCreate(...args),
    findOne: () => ({ sort: () => ({ lean: async () => null }) }), // 이어 쓸 줄 찾기(alterRepeatedAsk.js)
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
  appendAlterTurnOrStartNew,
  normalizeCustomSkillLabel,
} from "../../src/services/alterConversations.js";

describe("appendAlterTurn multi-skill", () => {
  beforeEach(() => {
    mockSave.mockClear();
    mockMessageCreate.mockReset();
    mockMessageCreate.mockImplementation(async (doc) => {
      const row = { ...doc, _id: "msg1", createdAt: new Date() };
      return { ...row, toObject: () => ({ ...row }) };
    });
    mockConversation.messageCount = 2;
    mockConversation.lastSkill = "chat";
    mockConversation.active = false;
    delete mockConversation.lastOpenedAt;
    mockUpdateMany.mockClear();
    mockUpdateMany.mockImplementation(async () => ({ modifiedCount: 0 }));
    mockFindOne.mockClear();
    mockFindOne.mockImplementation(async () => mockConversation);
  });

  test("chat 대화에 form-response-draft를 이어서 저장할 수 있다", async () => {
    const result = await appendAlterTurn({
      academyId: "academy1",
      userId: "507f1f77bcf86cd799439099",
      seasonId: "507f1f77bcf86cd799439077",
      conversationId: "507f1f77bcf86cd799439011",
      userMessage: "응답 초안을 작성해 주세요",
      assistantMessage: "초안을 만들었습니다.",
      skill: "form-response-draft",
      pageType: "form-response",
      contextLabel: "양식",
    });

    expect(result.conversation.lastSkill).toBe("form-response-draft");
    expect(mockConversation.lastSkill).toBe("form-response-draft");
    expect(mockSave).toHaveBeenCalled();
    expect(mockMessageCreate).toHaveBeenCalled();
  });

  test("화면을 옮겨도 대화 제목은 바뀌지 않는다 (#707)", async () => {
    mockConversation.title = "이번 주 수업 시간표 정리해 줘";
    await appendAlterTurn({
      academyId: "academy1",
      userId: mockConversation.user,
      seasonId: mockConversation.season,
      conversationId: mockConversation._id,
      userMessage: "월요일 1교시는?",
      assistantMessage: "국어입니다.",
      skill: "agent",
      contextLabel: "캘린더",
    });
    expect(mockConversation.title).toBe("이번 주 수업 시간표 정리해 줘");
    expect(mockConversation.contextLabel).toBe("캘린더");
  });

  test("stores the custom skill label on the answer only", async () => {
    await appendAlterTurn({
      academyId: "academy1",
      userId: mockConversation.user,
      seasonId: mockConversation.season,
      conversationId: mockConversation._id,
      userMessage: "이번 주 정리해 줘",
      assistantMessage: "정리했습니다.",
      skill: "agent",
      customSkill: { id: "64b000000000000000000001", name: " 주간 정리 ", extra: "x" },
    });
    const [userDoc, aiDoc] = mockMessageCreate.mock.calls.map(([doc]) => doc);
    expect(userDoc.customSkill).toBeUndefined();
    expect(aiDoc.customSkill).toEqual({ id: "64b000000000000000000001", name: "주간 정리" });
  });

  test("a chat turn makes its conversation the active one and switches the others off", async () => {
    await appendAlterTurn({
      academyId: "academy1",
      userId: mockConversation.user,
      seasonId: mockConversation.season,
      conversationId: mockConversation._id,
      userMessage: "안녕",
      assistantMessage: "안녕하세요.",
      skill: "chat",
    });
    expect(mockConversation.active).toBe(true);
    expect(mockConversation.lastOpenedAt).toBeInstanceOf(Date);
    expect(mockUpdateMany).toHaveBeenCalledWith(
      {
        user: mockConversation.user,
        active: true,
        school: mockConversation.school,
        _id: { $ne: mockConversation._id },
      },
      { $set: { active: false } }
    );
  });

  test("an unattended run saves its turn without taking over the active conversation", async () => {
    // 예약·이벤트 실행의 결과 대화가 활성이 되면, 사용자가 보던 대화 대신 그 대화가 복원된다.
    await appendAlterTurn({
      academyId: "academy1",
      userId: mockConversation.user,
      seasonId: mockConversation.season,
      conversationId: mockConversation._id,
      userMessage: "이번 주 할 일을 정리해 줘",
      assistantMessage: "정리했습니다.",
      skill: "agent",
      activate: false,
    });
    expect(mockUpdateMany).not.toHaveBeenCalled();
    expect(mockConversation.active).toBe(false);
    expect(mockConversation.lastOpenedAt).toBeUndefined();
    expect(mockSave).toHaveBeenCalled();
  });

  test("a conversation id that is not an id is answered as not found without a lookup", async () => {
    await expect(
      appendAlterTurn({
        academyId: "academy1",
        userId: mockConversation.user,
        seasonId: mockConversation.season,
        conversationId: "zzz",
        userMessage: "안녕",
        assistantMessage: null,
      })
    ).rejects.toMatchObject({ status: 404 });
    expect(mockFindOne).not.toHaveBeenCalled();
  });

  test("a season id that is not an id is refused as a missing season", async () => {
    await expect(
      appendAlterTurn({
        academyId: "academy1",
        userId: mockConversation.user,
        seasonId: "zzz",
        userMessage: "안녕",
        assistantMessage: null,
      })
    ).rejects.toMatchObject({ status: 400 });
  });

  test("drops a malformed custom skill label", () => {
    expect(normalizeCustomSkillLabel(null)).toBeNull();
    expect(normalizeCustomSkillLabel({ id: "abc", name: "x" })).toBeNull();
    expect(normalizeCustomSkillLabel({ id: "64b000000000000000000001", name: { $ne: 1 } })).toBeNull();
    expect(normalizeCustomSkillLabel({ id: "64b000000000000000000001", name: "가".repeat(50) }).name).toHaveLength(40);
  });
});

describe("appendAlterTurnOrStartNew", () => {
  const args = { academyId: "academy1", conversationId: "507f1f77bcf86cd799439011", userMessage: "안녕" };
  const notFound = () => Object.assign(new Error("conversation not found"), { status: 404 });

  test("a turn sent to a conversation that was deleted meanwhile is kept in a new conversation", async () => {
    const calls = [];
    const append = async (input) => {
      calls.push(input.conversationId);
      if (input.conversationId) throw notFound();
      return { conversation: { _id: "new" } };
    };
    const saved = await appendAlterTurnOrStartNew(args, append);
    expect(saved.conversation._id).toBe("new");
    expect(calls).toEqual([args.conversationId, null]);
  });

  test("an existing conversation is used as it is", async () => {
    const append = jest.fn(async () => ({ conversation: { _id: args.conversationId } }));
    await appendAlterTurnOrStartNew(args, append);
    expect(append).toHaveBeenCalledTimes(1);
  });

  test("other failures are not retried", async () => {
    const failing = jest.fn(async () => {
      throw Object.assign(new Error("season required"), { status: 400 });
    });
    await expect(appendAlterTurnOrStartNew(args, failing)).rejects.toMatchObject({ status: 400 });
    expect(failing).toHaveBeenCalledTimes(1);
    const noId = jest.fn(async () => {
      throw notFound();
    });
    await expect(
      appendAlterTurnOrStartNew({ ...args, conversationId: null }, noId)
    ).rejects.toMatchObject({ status: 404 });
    expect(noId).toHaveBeenCalledTimes(1);
  });
});
