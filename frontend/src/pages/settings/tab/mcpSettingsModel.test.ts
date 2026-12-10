import { claudeCodeCommand, mcpEndpoint, tokenDetail, tokenStatus } from "./mcpSettingsModel";

const token = (extra = {}) => ({
  _id: "t1",
  name: "데스크톱",
  hint: "ab12",
  season: "s1",
  expiresAt: "2027-03-01T00:00:00Z",
  active: true,
  ...extra,
});

describe("mcpSettingsModel", () => {
  it("builds the endpoint and the Claude Code command", () => {
    expect(mcpEndpoint("http://localhost:8080/")).toBe("http://localhost:8080/api/ai/mcp");
    expect(claudeCodeCommand("https://x/api/ai/mcp", "tok")).toBe(
      'claude mcp add --transport http altsis https://x/api/ai/mcp --header "Authorization: Bearer tok"'
    );
  });

  it("describes a token without its secret", () => {
    const now = new Date("2027-01-01T00:00:00Z");
    expect(tokenStatus(token(), now)).toBe("사용 중");
    expect(tokenStatus(token({ revokedAt: "2026-12-01T00:00:00Z", active: false }), now)).toBe("끔");
    expect(tokenStatus(token({ expiresAt: "2026-12-01T00:00:00Z", active: false }), now)).toBe("만료");
    expect(tokenDetail(token(), now)).toContain("…ab12 · 사용 중");
    expect(tokenDetail(token(), now)).toContain("아직 쓰지 않음");
  });
});
