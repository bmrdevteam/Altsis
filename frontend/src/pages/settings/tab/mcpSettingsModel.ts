import i18n from "i18n";
import { intlLocale } from "i18n/format";
import { TAlterAccessToken } from "types/alterAccessTokens";
import { TAlterOAuthApp } from "types/alterOAuthApps";

/** MCP 서버 주소. 서버 주소 끝의 / 는 뗀다. */
export const mcpEndpoint = (serverUrl = "") =>
  `${String(serverUrl).replace(/\/+$/, "")}/api/ai/mcp`;

/** Claude Code에 붙이는 명령. 토큰은 사용자 화면에만 있다. */
export const claudeCodeCommand = (endpoint: string, token: string) =>
  `claude mcp add --transport http altsis ${endpoint} --header "Authorization: Bearer ${token}"`;

/** 토큰 상태 키(비교용). 이름은 tokenStatus가 사전에서 찾는다. */
export const tokenState = (token: TAlterAccessToken, now = new Date()): "off" | "expired" | "active" =>
  token.revokedAt ? "off" : new Date(token.expiresAt) <= now ? "expired" : "active";

export const tokenStatus = (token: TAlterAccessToken, now = new Date()) =>
  i18n.t(`settings:mcp.status.${tokenState(token, now)}` as const);

const day = (value?: string | null) =>
  value
    ? new Date(value).toLocaleDateString(intlLocale(), {
        year: "numeric",
        month: "short",
        day: "numeric",
      })
    : "";

/** 상태를 뺀 토큰 설명(끝 네 글자·만료일·마지막 사용). 상태는 목록에서 표로 따로 보인다. */
export const tokenMeta = (token: TAlterAccessToken) => {
  const parts = [`…${token.hint}`];
  if (token.active) parts.push(i18n.t("settings:mcp.until", { date: day(token.expiresAt) }));
  parts.push(
    token.lastUsedAt
      ? i18n.t("settings:mcp.lastUsed", { date: day(token.lastUsedAt) })
      : i18n.t("settings:mcp.neverUsed"),
  );
  return parts.join(" · ");
};

/** 연결된 AI 앱(OAuth)의 상태. */
export const oauthAppStatus = (app: TAlterOAuthApp, now = new Date()) => {
  if (app.active) return i18n.t("settings:oauth.status.connected");
  if (app.revokedAt) return i18n.t("settings:oauth.status.revoked");
  return new Date(app.expiresAt) <= now ? i18n.t("settings:oauth.status.expired") : i18n.t("settings:oauth.status.lost");
};

/** 돌아간 곳·만료일·마지막 사용. */
export const oauthAppMeta = (app: TAlterOAuthApp) => {
  const parts = [app.host];
  if (app.active) parts.push(i18n.t("settings:mcp.until", { date: day(app.expiresAt) }));
  parts.push(app.lastUsedAt ? i18n.t("settings:mcp.lastUsed", { date: day(app.lastUsedAt) }) : i18n.t("settings:mcp.neverUsed"));
  return parts.filter(Boolean).join(" · ");
};
