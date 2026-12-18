import { TAlterAccessToken } from "types/alterAccessTokens";
import { TAlterOAuthApp } from "types/alterOAuthApps";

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

/** 연결된 AI 앱(OAuth)의 상태. */
export const oauthAppStatus = (app: TAlterOAuthApp, now = new Date()) => {
  if (app.active) return "연결됨";
  if (app.revokedAt) return "끊음";
  return new Date(app.expiresAt) <= now ? "만료" : "끊김";
};

/** 돌아간 곳·만료일·마지막 사용. */
export const oauthAppMeta = (app: TAlterOAuthApp) => {
  const parts = [app.host];
  if (app.active) parts.push(`${day(app.expiresAt)}까지`);
  parts.push(app.lastUsedAt ? `마지막 사용 ${day(app.lastUsedAt)}` : "아직 쓰지 않음");
  return parts.filter(Boolean).join(" · ");
};
