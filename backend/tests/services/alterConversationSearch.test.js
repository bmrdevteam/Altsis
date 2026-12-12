/**
 * 대화 목록 검색 (#746): 제목·화면 이름·본문에서 찾고, 본문에서 걸린 곳을 미리보기로 보인다.
 */
const mockFind = jest.fn();
const mockAggregate = jest.fn();

jest.mock("../../src/models/AlterConversation.js", () => ({
  AlterConversation: () => ({ find: mockFind }),
}));

jest.mock("../../src/models/AlterMessage.js", () => ({
  AlterMessage: () => ({ aggregate: mockAggregate }),
}));

jest.mock("../../src/models/index.js", () => ({
  Season: () => ({
    find: () => ({ select: () => ({ lean: async () => [] }), lean: async () => [] }),
    distinct: async () => [],
  }),
}));

jest.mock("../../src/_s3/fileBucket.js", () => ({
  signUrlForView: () => "",
}));

import {
  conversationSearchPattern,
  listAlterConversations,
  searchMatchSnippet,
} from "../../src/services/alterConversations.js";

const SCHOOL = "507f1f77bcf86cd799439099";
const chain = (rows) => {
  const query = {
    sort: () => query,
    limit: () => query,
    select: () => query,
    lean: async () => rows,
  };
  return query;
};

describe("대화 목록 검색 (#746)", () => {
  test("검색어는 글자 그대로 찾는다", () => {
    const pattern = conversationSearchPattern("  1~8주차 (강의계획서) ");
    expect(pattern.test("1~8주차 (강의계획서) 양식")).toBe(true);
    expect(pattern.test("1~8주차 강의계획서")).toBe(false);
    expect(conversationSearchPattern("   ")).toBeNull();
  });

  test("본문에서 찾은 곳 앞뒤를 짧게 보인다", () => {
    const text = `${"가".repeat(80)} 노트북 대여 신청 건을 정리했습니다 ${"나".repeat(80)}`;
    const snippet = searchMatchSnippet(text, conversationSearchPattern("노트북 대여"));
    expect(snippet).toContain("노트북 대여");
    expect(snippet.startsWith("…")).toBe(true);
    expect(snippet.length).toBeLessThan(70);
  });

  test("제목·화면 이름·본문 걸린 대화를 함께 찾고 본문 줄을 붙인다", async () => {
    const hitId = "507f1f77bcf86cd799439011";
    mockFind.mockReset();
    mockAggregate.mockReset();
    mockFind
      .mockImplementationOnce(() => chain([{ _id: hitId }, { _id: "507f1f77bcf86cd799439012" }]))
      .mockImplementationOnce(() => chain([{ _id: hitId, title: "캘린더", school: SCHOOL }]));
    mockAggregate.mockResolvedValue([{ _id: hitId, content: "기말고사 감독 일정을 추가했습니다." }]);

    const out = await listAlterConversations({ academyId: "a", userId: "u", schoolId: SCHOOL, q: "감독" });
    const filter = mockFind.mock.calls[1][0];
    const search = filter.$and.find((part) => part.$or);
    expect(search.$or.map((part) => Object.keys(part)[0])).toEqual(["title", "contextLabel", "_id"]);
    expect(mockAggregate.mock.calls[0][0][0].$match.conversation.$in).toHaveLength(2);
    expect(out.conversations[0].matchPreview).toContain("감독 일정");
  });

  test("검색어가 없으면 본문을 훑지 않는다", async () => {
    mockFind.mockReset();
    mockAggregate.mockReset();
    mockFind.mockImplementation(() => chain([]));
    await listAlterConversations({ academyId: "a", userId: "u", schoolId: SCHOOL });
    expect(mockAggregate).not.toHaveBeenCalled();
    expect(mockFind.mock.calls[0][0].$and).toBeUndefined();
  });
});
