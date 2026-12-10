const mockSave = jest.fn(async function save() {
  return this;
});
const SCHOOL = "507f1f77bcf86cd799439088";
const owned = {
  _id: "507f1f77bcf86cd799439011",
  user: "user1",
  school: SCHOOL,
  active: false,
  save: mockSave,
  toObject() {
    const { save, toObject, ...rest } = this;
    return { ...rest };
  },
};

const mockFindOne = jest.fn();
const mockUpdateMany = jest.fn(async () => ({ modifiedCount: 1 }));

jest.mock("../../src/models/AlterConversation.js", () => ({
  AlterConversation: () => ({
    findOne: (...args) => mockFindOne(...args),
    updateMany: (...args) => mockUpdateMany(...args),
  }),
}));

jest.mock("../../src/models/AlterMessage.js", () => ({
  AlterMessage: () => ({}),
}));

jest.mock("../../src/models/index.js", () => ({
  Season: () => ({}),
}));

jest.mock("../../src/_s3/fileBucket.js", () => ({
  signUrlForView: () => "",
}));

import {
  getActiveAlterConversation,
  setActiveAlterConversation,
} from "../../src/services/alterConversations.js";

describe("active alter conversation", () => {
  beforeEach(() => {
    mockSave.mockClear();
    mockUpdateMany.mockClear();
    mockFindOne.mockReset();
    owned.active = false;
  });

  test("returns the conversation marked active for this school", async () => {
    mockFindOne.mockReturnValue({
      lean: async () => ({ _id: owned._id, active: true }),
    });
    const found = await getActiveAlterConversation({
      academyId: "academy1",
      userId: "user1",
      schoolId: SCHOOL,
    });
    expect(found._id).toBe(owned._id);
    expect(mockFindOne).toHaveBeenCalledWith(
      expect.objectContaining({ user: "user1", school: SCHOOL, active: true, isDeleted: false })
    );
  });

  test("marks one conversation and clears the previous active row", async () => {
    mockFindOne.mockResolvedValue(owned);
    const result = await setActiveAlterConversation({
      academyId: "academy1",
      userId: "user1",
      schoolId: SCHOOL,
      conversationId: owned._id,
    });
    expect(mockUpdateMany).toHaveBeenCalledWith(
      expect.objectContaining({ user: "user1", school: SCHOOL, active: true }),
      { $set: { active: false } }
    );
    expect(owned.active).toBe(true);
    expect(result.conversation._id).toBe(owned._id);
    expect(mockSave).toHaveBeenCalled();
  });

  test("choosing the conversation that is already active does not switch it off", async () => {
    // 턴이 끝나면 그 대화가 활성이 되고, 화면이 같은 id로 한 번 더 고른다. 끄는 갱신이
    // 그 대화까지 건드리면 메모리의 값은 이미 true라 저장해도 DB에는 꺼진 채로 남는다.
    owned.active = true;
    mockFindOne.mockResolvedValue(owned);
    await setActiveAlterConversation({
      academyId: "academy1",
      userId: "user1",
      schoolId: SCHOOL,
      conversationId: owned._id,
    });
    expect(mockUpdateMany).toHaveBeenCalledTimes(1);
    expect(mockUpdateMany.mock.calls[0][0]).toEqual({
      user: "user1",
      school: SCHOOL,
      active: true,
      _id: { $ne: owned._id },
    });
    expect(owned.active).toBe(true);
  });

  test("ids that are not ids are treated as missing, without a lookup", async () => {
    expect(
      await getActiveAlterConversation({ academyId: "academy1", userId: "user1", schoolId: "zzz" })
    ).toBeNull();
    await expect(
      setActiveAlterConversation({
        academyId: "academy1",
        userId: "user1",
        schoolId: SCHOOL,
        conversationId: "zzz",
      })
    ).rejects.toMatchObject({ status: 404 });
    const cleared = await setActiveAlterConversation({
      academyId: "academy1",
      userId: "user1",
      schoolId: { $ne: null },
      conversationId: null,
    });
    expect(cleared.conversation).toBeNull();
    expect(mockFindOne).not.toHaveBeenCalled();
    expect(mockUpdateMany).not.toHaveBeenCalled();
  });

  test("an empty id clears the active conversation", async () => {
    const result = await setActiveAlterConversation({
      academyId: "academy1",
      userId: "user1",
      schoolId: SCHOOL,
      conversationId: null,
    });
    expect(result.conversation).toBeNull();
    expect(mockUpdateMany).toHaveBeenCalled();
    expect(mockSave).not.toHaveBeenCalled();
  });
});
