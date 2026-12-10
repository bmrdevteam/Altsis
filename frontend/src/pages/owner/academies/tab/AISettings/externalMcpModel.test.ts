import { serverDetail } from "./externalMcpModel";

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
