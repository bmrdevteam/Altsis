/**
 * 인가 요청(GET /api/oauth/authorize)을 검사해 동의 화면으로 넘길 서명된 요청을 만든다.
 *
 * - 앱이나 돌아갈 주소를 믿을 수 없으면 그 주소로 보내지 않고 오류 화면에서 멈춘다(열린 리다이렉트 방지).
 * - 그 밖의 오류는 OAuth 규칙대로 돌아갈 주소에 error·state·iss를 붙여 돌려보낸다.
 * - 동의 요청은 10분짜리 서명 값이다. 저장하지 않는다. 코드는 동의할 때 따로 한 번만 쓰게 만든다.
 */
import { clientKey, readClient } from "./alterOAuthClients.js";
import {
  OAUTH_LIMITS,
  canonicalResource,
  grantedScope,
  isPkceChallenge,
  mcpResource,
  oauthIssuer,
  openValue,
  publicBase,
  redirectHost,
  redirectMatches,
  sealValue,
  withParams,
} from "./alterOAuthCore.js";

const CONSENT = "consent";
const single = (value) => (Array.isArray(value) ? null : value === undefined ? "" : String(value));

/**
 * @returns {{ kind: "fatal", message: string }
 *   | { kind: "redirect", url: string }
 *   | { kind: "consent", url: string }}
 */
export const checkAuthorizeRequest = (query = {}, { now = new Date(), env = process.env } = {}) => {
  const fatal = (message) => ({ kind: "fatal", message });
  const clientId = single(query.client_id);
  const client = clientId ? readClient(clientId, env) : null;
  if (!client) return fatal("앱 등록을 확인할 수 없습니다. 앱에서 연결을 처음부터 다시 시작해 주세요.");
  let redirectUri = single(query.redirect_uri);
  if (redirectUri === null) return fatal("돌아갈 주소가 여러 개입니다.");
  if (!redirectUri && client.redirectUris.length === 1) [redirectUri] = client.redirectUris;
  if (!redirectMatches(client.redirectUris, redirectUri)) {
    return fatal("앱이 등록한 돌아갈 주소와 다릅니다. 앱에서 연결을 처음부터 다시 시작해 주세요.");
  }
  const state = single(query.state);
  const back = (error, description) => ({
    kind: "redirect",
    url: withParams(redirectUri, {
      error,
      error_description: description,
      state: state || undefined,
      iss: oauthIssuer(env),
    }),
  });
  if (state === null || state.length > 1000) return back("invalid_request", "state가 올바르지 않습니다.");
  if (single(query.response_type) !== "code") return back("unsupported_response_type", "code만 받습니다.");
  const challenge = single(query.code_challenge);
  if (!isPkceChallenge(challenge) || single(query.code_challenge_method) !== "S256") {
    return back("invalid_request", "PKCE(S256)가 필요합니다.");
  }
  const scope = single(query.scope);
  if (scope === null) return back("invalid_scope", "scope가 올바르지 않습니다.");
  const ours = canonicalResource(mcpResource(env));
  const resource = single(query.resource);
  if (resource === null || (resource && canonicalResource(resource) !== ours)) {
    return back("invalid_target", "이 서버의 MCP 주소용 토큰만 발급합니다.");
  }
  const request = sealValue(
    CONSENT,
    {
      k: clientKey(client.clientId),
      n: client.name,
      lo: client.loopbackOnly,
      r: redirectUri,
      cc: challenge,
      s: state,
      sc: grantedScope(scope),
      res: ours,
      exp: Math.floor(now.getTime() / 1000) + OAUTH_LIMITS.requestSec,
    },
    env
  );
  return { kind: "consent", url: `${publicBase(env)}/oauth/consent?request=${encodeURIComponent(request)}` };
};

/** 동의 화면이 보낸 요청을 연다. 서명이 틀리거나 10분이 지났으면 null. */
export const readConsentRequest = (sealed, { now = new Date(), env = process.env } = {}) => {
  const value = openValue(CONSENT, sealed, env);
  if (!value || typeof value.exp !== "number" || value.exp * 1000 <= now.getTime()) return null;
  return {
    clientKey: String(value.k || ""),
    clientName: String(value.n || ""),
    loopbackOnly: value.lo === true,
    redirectUri: String(value.r || ""),
    codeChallenge: String(value.cc || ""),
    state: String(value.s || ""),
    scope: String(value.sc || ""),
    resource: String(value.res || ""),
  };
};

/** 동의 화면에 보일 것: 앱 이름, 돌아갈 곳(호스트), 이 컴퓨터 주소만 있는지. */
export const consentView = (request) => ({
  clientName: request.clientName,
  redirectHost: redirectHost(request.redirectUri),
  loopbackOnly: request.loopbackOnly,
  scope: request.scope,
});

/** 동의·거절 뒤 앱으로 돌아갈 주소. */
export const consentRedirect = (request, params, env = process.env) =>
  withParams(request.redirectUri, { ...params, state: request.state || undefined, iss: oauthIssuer(env) });
