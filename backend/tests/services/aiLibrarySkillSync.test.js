jest.mock("../../src/models/index.js", () => ({ AiLibraryItem: () => ({}), School: () => ({}) }));
jest.mock("../../src/services/aiLibraryChunks.js", () => ({ deleteChunksForItem: jest.fn(), rebuildChunksForItem: jest.fn() }));
jest.mock("../../src/_s3/fileBucket.js", () => ({ fileS3: {}, fileBucket: "", signUrl: jest.fn() }));

import { syncLibraryItemToSkills } from "../../src/services/aiLibrary.js";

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
});
