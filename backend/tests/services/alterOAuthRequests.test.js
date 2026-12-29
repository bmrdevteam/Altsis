/**
 * 인가 요청 검사: 믿을 수 없는 앱·주소는 그 자리에서 멈추고, 나머지 오류는 앱으로 돌려보낸다.
 * 동의 요청은 서명된 10분짜리 값이다.
 */
import { registerClient } from "../../src/services/alterOAuthClients.js";
import {
  checkAuthorizeRequest,
  consentRedirect,
  consentView,
  readConsentRequest,
} from "../../src/services/alterOAuthRequests.js";

const env = { URL: "https://next.altsis.org", session_key: "test-session-key" };
const now = new Date("2026-12-19T00:00:00Z");
const client = registerClient(
  { client_name: "Claude", redirect_uris: ["https://claude.ai/api/mcp/auth_callback"], token_endpoint_auth_method: "none" },
  { env, now }
);
const base = {
  client_id: client.client_id,
  redirect_uri: "https://claude.ai/api/mcp/auth_callback",
  response_type: "code",
  code_challenge: "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM",
  code_challenge_method: "S256",
  state: "st1",
  scope: "altsis.read offline_access",
  resource: "https://next.altsis.org/api/ai/mcp",
};
const check = (query, at = now) => checkAuthorizeRequest(query, { now: at, env });
const requestOf = (url) => new URL(url).searchParams.get("request");

describe("checkAuthorizeRequest", () => {
  test("a good request goes to the Altsis consent screen", () => {
    const out = check(base);
    expect(out.kind).toBe("consent");
    expect(out.url.startsWith("https://next.altsis.org/oauth/consent?request=")).toBe(true);
    const request = readConsentRequest(requestOf(out.url), { now, env });
    expect(request).toMatchObject({
      clientName: "Claude",
      redirectUri: base.redirect_uri,
      state: "st1",
      scope: "altsis.read offline_access",
      resource: "https://next.altsis.org/api/ai/mcp",
    });
    expect(consentView(request)).toEqual({
      clientName: "Claude",
      redirectHost: "claude.ai",
      loopbackOnly: false,
      scope: "altsis.read offline_access",
    });
  });

  test("an unknown client or a different redirect stops here (no open redirect)", () => {
    expect(check({ ...base, client_id: "nope" }).kind).toBe("fatal");
    expect(check({ ...base, redirect_uri: "https://evil.example/cb" }).kind).toBe("fatal");
    expect(check({ ...base, redirect_uri: [base.redirect_uri, base.redirect_uri] }).kind).toBe("fatal");
  });

  test.each([
    [{ response_type: "token" }, "unsupported_response_type"],
    [{ code_challenge: undefined }, "invalid_request"],
    [{ code_challenge_method: "plain" }, "invalid_request"],
    [{ resource: "https://other.example/mcp" }, "invalid_target"],
  ])("other errors go back to the app with state and iss: %j", (change, error) => {
    const out = check({ ...base, ...change });
    expect(out.kind).toBe("redirect");
    const url = new URL(out.url);
    expect(url.origin + url.pathname).toBe(base.redirect_uri);
    expect(url.searchParams.get("error")).toBe(error);
    expect(url.searchParams.get("state")).toBe("st1");
    expect(url.searchParams.get("iss")).toBe("https://next.altsis.org/api/oauth");
  });

  test("the consent request expires after 10 minutes and cannot be forged", () => {
    const sealed = requestOf(check(base).url);
    expect(readConsentRequest(sealed, { now: new Date(now.getTime() + 9 * 60 * 1000), env })).toBeTruthy();
    expect(readConsentRequest(sealed, { now: new Date(now.getTime() + 11 * 60 * 1000), env })).toBeNull();
    expect(readConsentRequest(`${sealed}x`, { now, env })).toBeNull();
    expect(readConsentRequest(client.client_id, { now, env })).toBeNull();
  });

  test("the way back carries code or error with state and iss", () => {
    const request = readConsentRequest(requestOf(check(base).url), { now, env });
    const url = new URL(consentRedirect(request, { code: "c1" }, env));
    expect(url.searchParams.get("code")).toBe("c1");
    expect(url.searchParams.get("state")).toBe("st1");
    expect(url.searchParams.get("iss")).toBe("https://next.altsis.org/api/oauth");
  });
});
