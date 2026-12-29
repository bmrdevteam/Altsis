import { fieldNote, missingRequired, nextAllowedFields, serverDetail } from "./externalMcpModel";

describe("serverDetail", () => {
  it("허용 도구 수와 오류를 적는다", () => {
    expect(
      serverDetail({
        _id: "1",
        name: "docs",
        url: "https://mcp.example.com/mcp",
        hasToken: true,
        enabled: false,
        serverName: "",
        lastSyncedAt: null,
        lastError: "연결 실패",
        tools: [
          { name: "a", title: "", description: "", readOnlyHint: true, allowed: true },
          { name: "b", title: "", description: "", readOnlyHint: false, allowed: false },
        ],
      }),
    ).toBe("https://mcp.example.com/mcp · 꺼짐 · 도구 2개 중 1개 허용 · 토큰 있음 · 마지막 오류: 연결 실패");
  });
});

describe("보낼 인자 고르기(#880)", () => {
  const tool = {
    name: "search",
    title: "",
    description: "",
    readOnlyHint: true,
    allowed: true,
    fields: [
      { key: "query", required: true, sensitive: false, allowed: false },
      { key: "limit", required: false, sensitive: false, allowed: true },
      { key: "studentName", required: false, sensitive: true, allowed: false },
    ],
  };

  it("인자를 켜고 끄며 보낼 수 없는 인자는 넣지 않는다", () => {
    expect(nextAllowedFields(tool, "query", true)).toEqual(["query", "limit"]);
    expect(nextAllowedFields(tool, "limit", false)).toEqual([]);
    expect(nextAllowedFields(tool, "studentName", true)).toEqual(["limit"]);
  });

  it("필수·보낼 수 없음을 적고, 필수 인자가 빠진 허용 도구를 알린다", () => {
    expect(fieldNote(tool.fields[0])).toBe("필수");
    expect(fieldNote(tool.fields[1])).toBe("");
    expect(fieldNote(tool.fields[2])).toBe("학생 정보일 수 있어 보낼 수 없음");
    expect(missingRequired(tool)).toContain("query");
    expect(missingRequired({ ...tool, allowed: false })).toBe("");
    expect(missingRequired({ ...tool, fields: undefined })).toBe("");
  });
});
