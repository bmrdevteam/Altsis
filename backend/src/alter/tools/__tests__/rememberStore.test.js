jest.mock("../../../services/alterMemories.js", () => ({
  MEMORY_LIMITS: { perUser: 50, content: 500, prompt: 2000 },
  checkMemoryContent: async ({ content }) => String(content).trim(),
  assertMemoryNotDuplicate: async () => {},
  assertMemoryRoom: async () => {},
  createMemory: async ({ content }) => ({ _id: "m1", content }),
}));
jest.mock("../../../services/alterSchoolMemories.js", () => ({
  assertNotInSchoolContext: async () => {},
  canWriteSchoolMemory: (user) => user?.manager === true,
  createSchoolMemory: async ({ content }) => ({ _id: "s1", content, kind: "school" }),
}));

import remember from "../defs/remember.tool.js";

const ask = "우리 학교 맥락에 '[피클 시험] 23R 학교 맥락: 금요일 오전 9시 조회' 저장해 줘";
const ctx = (manager) => ({ academyId: "a", user: { _id: "u1", manager }, school: { _id: "507f1f77bcf86cd799439011" }, userMessage: ask });

describe("remember 저장소와 원문 (#1361)", () => {
  test("학교 맥락에 저장해 달라면 카드가 학교 맥락과 따옴표 글 원문을 보인다", async () => {
    const out = await remember.propose(ctx(true), { content: "금요일 오전 9시 조회" });
    expect(out.error).toBeUndefined();
    expect(out.input).toEqual(expect.objectContaining({ store: "school", content: "[피클 시험] 23R 학교 맥락: 금요일 오전 9시 조회" }));
    expect(out.summary).toContain("학교 맥락에 저장합니다");
    expect(out.card.fields[0].value).toContain("학교 맥락");
  });

  test("학교 관리자가 아니면 학교 맥락 카드를 만들지 않고 까닭을 돌려준다", async () => {
    const out = await remember.propose(ctx(false), { content: "금요일 오전 9시 조회" });
    expect(out.error).toBe("PERMISSION_DENIED");
  });

  test("학교 맥락 저장은 학교 맥락 저장소로 간다", async () => {
    const done = await remember.commit(ctx(true), { store: "school", content: "[피클 시험] 금요일 조회" });
    expect(done.expect).toEqual(expect.objectContaining({ id: "s1", store: "school" }));
    expect(done.summary).toContain("학교 맥락에 저장했습니다");
  });
});
