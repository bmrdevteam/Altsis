/**
 * MCP OAuth의 순수 도우미: 메타데이터·401 머리글, 서명 값, PKCE, 토큰 모양, 돌아갈 주소 검사.
 */
import crypto from "crypto";
import {
  authorizationServerMetadata,
  bearerChallenge,
  canonicalResource,
  grantedScope,
  isAllowedRedirectUri,
  newSecretToken,
  openValue,
  parseSecretToken,
  protectedResourceMetadata,
  redirectMatches,
  sealValue,
  verifyPkce,
  withParams,
} from "../../src/services/alterOAuthCore.js";

const env = { URL: "https://next.altsis.org/", session_key: "test-session-key" };
const challengeOf = (verifier) => crypto.createHash("sha256").update(verifier).digest("base64url");

describe("metadata", () => {
  test("protected resource points at the issuer under /api", () => {
    expect(protectedResourceMetadata(env)).toMatchObject({
      resource: "https://next.altsis.org/api/ai/mcp",
      authorization_servers: ["https://next.altsis.org/api/oauth"],
    });
  });

  test("authorization server advertises PKCE S256, refresh and dynamic registration", () => {
    const meta = authorizationServerMetadata(env);
    expect(meta.issuer).toBe("https://next.altsis.org/api/oauth");
    expect(meta.registration_endpoint).toBe("https://next.altsis.org/api/oauth/register");
    expect(meta.code_challenge_methods_supported).toEqual(["S256"]);
    expect(meta.scopes_supported).toContain("offline_access");
    expect(meta.token_endpoint_auth_methods_supported).toContain("none");
  });

  test("401 challenge names the resource metadata and marks a bad token", () => {
    expect(bearerChallenge({}, env)).toContain('resource_metadata="https://next.altsis.org/api/oauth/protected-resource"');
    expect(bearerChallenge({}, env)).not.toContain("invalid_token");
    expect(bearerChallenge({ invalid: true }, env)).toContain('error="invalid_token"');
  });

  test("scope keeps only what we know and always reads", () => {
    expect(grantedScope("")).toBe("altsis.read");
    expect(grantedScope("offline_access admin")).toBe("altsis.read offline_access");
  });

  test("resource is compared in a canonical form", () => {
    expect(canonicalResource("HTTPS://Next.Altsis.org/api/ai/mcp/")).toBe("https://next.altsis.org/api/ai/mcp");
    expect(canonicalResource("https://next.altsis.org/api/ai/mcp#x")).toBeNull();
    expect(canonicalResource("not a url")).toBeNull();
  });
});

describe("sealed values", () => {
  test("open only with the same purpose and key, untampered", () => {
    const sealed = sealValue("consent", { a: 1 }, env);
    expect(openValue("consent", sealed, env)).toEqual({ a: 1 });
    expect(openValue("client", sealed, env)).toBeNull();
    expect(openValue("consent", sealed, { ...env, session_key: "other" })).toBeNull();
    const [body, mac] = sealed.split(".");
    const forged = Buffer.from(JSON.stringify({ a: 2 })).toString("base64url");
    expect(openValue("consent", `${forged}.${mac}`, env)).toBeNull();
    expect(openValue("consent", `${body}.x${mac.slice(1)}`, env)).toBeNull();
  });

  test("a missing key is an error, not an unsigned value", () => {
    expect(() => sealValue("consent", {}, { URL: env.URL })).toThrow();
  });
});

describe("PKCE and tokens", () => {
  test("S256 verifier must match and be well formed", () => {
    const verifier = "a".repeat(43);
    expect(verifyPkce(verifier, challengeOf(verifier))).toBe(true);
    expect(verifyPkce("b".repeat(43), challengeOf(verifier))).toBe(false);
    expect(verifyPkce("short", challengeOf("short"))).toBe(false);
  });

  test("tokens carry their kind and academy and nothing else parses", () => {
    const token = newSecretToken("refresh", "alt");
    expect(parseSecretToken("refresh", token)).toEqual({ academyId: "alt", token });
    expect(parseSecretToken("access", token)).toBeNull();
    expect(parseSecretToken("refresh", `${token}x`)).toBeNull();
    expect(parseSecretToken("refresh", "altsis_ort_../x." + "a".repeat(64))).toBeNull();
  });
});

describe("redirect uris", () => {
  test("https or this computer only", () => {
    expect(isAllowedRedirectUri("https://claude.ai/api/mcp/auth_callback")).toBe(true);
    expect(isAllowedRedirectUri("http://localhost:33418/callback")).toBe(true);
    expect(isAllowedRedirectUri("http://127.0.0.1/cb")).toBe(true);
    expect(isAllowedRedirectUri("http://evil.example/cb")).toBe(false);
    expect(isAllowedRedirectUri("https://a.example/cb#frag")).toBe(false);
    expect(isAllowedRedirectUri("https://user:pw@a.example/cb")).toBe(false);
    expect(isAllowedRedirectUri("javascript:alert(1)")).toBe(false);
  });

  test("exact match, except the port of a loopback address", () => {
    const registered = ["https://claude.ai/api/mcp/auth_callback", "http://localhost:1234/callback"];
    expect(redirectMatches(registered, "https://claude.ai/api/mcp/auth_callback")).toBe(true);
    expect(redirectMatches(registered, "https://claude.ai/api/mcp/auth_callback/")).toBe(false);
    expect(redirectMatches(registered, "http://localhost:5555/callback")).toBe(true);
    expect(redirectMatches(registered, "http://localhost:5555/other")).toBe(false);
    expect(redirectMatches(registered, "http://127.0.0.1:1234/callback")).toBe(false);
  });

  test("parameters are added without losing the uri's own query", () => {
    const url = new URL(withParams("https://a.example/cb?x=1", { code: "c", state: undefined }));
    expect(url.searchParams.get("x")).toBe("1");
    expect(url.searchParams.get("code")).toBe("c");
    expect(url.searchParams.has("state")).toBe(false);
  });
});
