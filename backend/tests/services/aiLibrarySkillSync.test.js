jest.mock("../../src/models/index.js", () => ({ AiLibraryItem: () => ({}), School: () => ({}) }));
jest.mock("../../src/services/aiLibraryChunks.js", () => ({ deleteChunksForItem: jest.fn(), rebuildChunksForItem: jest.fn() }));
jest.mock("../../src/_s3/fileBucket.js", () => ({ fileS3: {}, fileBucket: "", signUrl: jest.fn() }));

import { assertSkillRoom, syncLibraryItemToSkills } from "../../src/services/aiLibrary.js";

const schoolWith = (ids) => ({
  aiConfig: { skills: { search: { libraryItemIds: [...ids] }, chat: { libraryItemIds: [...ids] } } },
  markModified: jest.fn(),
});

describe("라이브러리 항목과 스킬 연결 (#2569)", () => {
  test("공식이 아니게 되면 모든 스킬 연결을 푼다", () => {
    const school = schoolWith(["a1", "b2"]);
    expect(syncLibraryItemToSkills(school, { _id: "a1", visibility: "personal", skillTags: ["search"] }, "update", ["search"])).toBe(true);
    expect(school.aiConfig.skills.search.libraryItemIds).toEqual(["b2"]);
    expect(school.aiConfig.skills.chat.libraryItemIds).toEqual(["b2"]);
  });

  test("적용 스킬을 모두 비우면 전에 붙인 스킬에서 푼다", () => {
    const school = schoolWith(["a1"]);
    syncLibraryItemToSkills(school, { _id: "a1", visibility: "school", skillTags: [] }, "update", ["search"]);
    expect(school.aiConfig.skills.search.libraryItemIds).toEqual([]);
  });

  test("스킬에 자리가 없으면 말없이 빼지 않고 어느 스킬인지 알려 거절한다", () => {
    const school = schoolWith(Array.from({ length: 20 }, (_, i) => `i${i}`));
    const official = { _id: "new", visibility: "school" };
    expect(() => assertSkillRoom(school, official, ["search"])).toThrow(expect.objectContaining({ status: 400, code: "LIBRARY_SKILL_FULL", params: { n: 20 }, skill: "search" }));
    // 이미 붙어 있던 스킬, 공식이 아닌 항목, 자리가 있는 스킬은 막지 않는다.
    expect(() => assertSkillRoom(school, official, ["search"], ["search"])).not.toThrow();
    expect(() => assertSkillRoom(school, { ...official, visibility: "personal" }, ["search"])).not.toThrow();
    expect(() => assertSkillRoom(school, official, ["document-draft"])).not.toThrow();
  });

  test("내 자료를 학교 공식으로 바꾸면 태그한 스킬에 모두 붙는다", () => {
    const school = schoolWith([]);
    syncLibraryItemToSkills(school, { _id: "a1", visibility: "school", skillTags: ["search"] }, "update", []);
    expect(school.aiConfig.skills.search.libraryItemIds).toEqual(["a1"]);
  });
});
