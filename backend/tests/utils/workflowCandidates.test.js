jest.mock("../../src/models/index.js", () => ({
  Registration: () => ({}),
  User: () => ({}),
}));

import { candidateMap } from "../../src/services/workflowCandidates.js";

describe("candidateMap", () => {
  test("merges lists by userId, first entry wins, names fall back to the id", () => {
    const map = candidateMap(
      [
        { user: "oid-kim", userId: "kim", userName: "김선생" },
        { userId: "" },
        null,
      ],
      [
        { user: "other", userId: "kim", userName: "다른 이름" },
        { user: "oid-lee", userId: 7 },
      ],
      undefined
    );
    expect([...map.keys()]).toEqual(["kim", "7"]);
    expect(map.get("kim")).toEqual({ user: "oid-kim", userId: "kim", userName: "김선생" });
    expect(map.get("7")).toEqual({ user: "oid-lee", userId: "7", userName: "7" });
  });
});
