import { TAlterAccessToken } from "types/alterAccessTokens";

/** MCP 서버 주소. 서버 주소 끝의 / 는 뗀다. */
export const mcpEndpoint = (serverUrl = "") =>
  `${String(serverUrl).replace(/\/+$/, "")}/api/ai/mcp`;

/** Claude Code에 붙이는 명령. 토큰은 사용자 화면에만 있다. */
export const claudeCodeCommand = (endpoint: string, token: string) =>
  `claude mcp add --transport http altsis ${endpoint} --header "Authorization: Bearer ${token}"`;

export const tokenStatus = (token: TAlterAccessToken, now = new Date()) => {
  if (token.revokedAt) return "끔";
  if (new Date(token.expiresAt) <= now) return "만료";
  return "사용 중";
};

const day = (value?: string | null) =>
  value
    ? new Date(value).toLocaleDateString("ko-KR", {
        year: "numeric",
        month: "short",
        day: "numeric",
      })
    : "";

/** 상태를 뺀 토큰 설명(끝 네 글자·만료일·마지막 사용). 상태는 목록에서 표로 따로 보인다. */
export const tokenMeta = (token: TAlterAccessToken) => {
  const parts = [`…${token.hint}`];
  if (token.active) parts.push(`${day(token.expiresAt)}까지`);
  parts.push(
    token.lastUsedAt
      ? `마지막 사용 ${day(token.lastUsedAt)}`
      : "아직 쓰지 않음",
  );
  return parts.join(" · ");
};
