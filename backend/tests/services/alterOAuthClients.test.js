/**
 * 동적 클라이언트 등록: 저장하지 않고 서명한 client_id. 앱 인증(공개 앱·비밀값 앱).
 */
import { authenticateClient, readClient, registerClient } from "../../src/services/alterOAuthClients.js";

const env = { URL: "https://next.altsis.org", session_key: "test-session-key" };
const basic = (id, secret) => `Basic ${Buffer.from(`${encodeURIComponent(id)}:${encodeURIComponent(secret)}`).toString("base64")}`;
const register = (body) => registerClient(body, { env, now: new Date("2026-12-19T00:00:00Z") });

describe("registerClient", () => {
  test("a public client gets a signed id and no secret", () => {
    const out = register({
      client_name: "Claude <b>",
      redirect_uris: ["https://claude.ai/api/mcp/auth_callback"],
      token_endpoint_auth_method: "none",
    });
    expect(out.client_secret).toBeUndefined();
    expect(out.client_name).toBe("Claude b");
    expect(readClient(out.client_id, env)).toMatchObject({
      name: "Claude b",
      authMethod: "none",
      redirectUris: ["https://claude.ai/api/mcp/auth_callback"],
      loopbackOnly: false,
    });
  });

  test("defaults to a confidential client with a secret", () => {
    const out = register({ redirect_uris: ["http://localhost:9999/cb"] });
    expect(out.token_endpoint_auth_method).toBe("client_secret_basic");
    expect(out.client_secret).toEqual(expect.any(String));
    expect(readClient(out.client_id, env).loopbackOnly).toBe(true);
  });

  test.each([
    [{}, "invalid_redirect_uri"],
    [{ redirect_uris: ["http://evil.example/cb"] }, "invalid_redirect_uri"],
    [{ redirect_uris: Array(6).fill("https://a.example/cb") }, "invalid_redirect_uri"],
    [{ redirect_uris: ["https://a.example/cb"], token_endpoint_auth_method: "private_key_jwt" }, "invalid_client_metadata"],
    [{ redirect_uris: ["https://a.example/cb"], grant_types: ["client_credentials"] }, "invalid_client_metadata"],
    [{ redirect_uris: ["https://a.example/cb"], response_types: ["token"] }, "invalid_client_metadata"],
  ])("rejects %j", (body, error) => {
    expect(() => register(body)).toThrow(expect.objectContaining({ oauthError: error }));
  });

  test("a forged or foreign id is not a client", () => {
    const { client_id: id } = register({ redirect_uris: ["https://a.example/cb"] });
    expect(readClient(id, { ...env, session_key: "other" })).toBeNull();
    expect(readClient(`${id}x`, env)).toBeNull();
    expect(readClient(undefined, env)).toBeNull();
  });
});

describe("authenticateClient", () => {
  const pub = register({ redirect_uris: ["https://a.example/cb"], token_endpoint_auth_method: "none" });
  const conf = register({ redirect_uris: ["https://a.example/cb"] });

  test("public clients send only their id", () => {
    expect(authenticateClient({ body: { client_id: pub.client_id } }, env)?.client.authMethod).toBe("none");
    expect(authenticateClient({ body: { client_id: pub.client_id, client_secret: "x" } }, env)).toBeNull();
  });

  test("confidential clients may use Basic or the body, with the right secret", () => {
    expect(authenticateClient({ authorization: basic(conf.client_id, conf.client_secret) }, env)).toBeTruthy();
    expect(authenticateClient({ body: { client_id: conf.client_id, client_secret: conf.client_secret } }, env)).toBeTruthy();
    expect(authenticateClient({ authorization: basic(conf.client_id, "wrong") }, env)).toBeNull();
    expect(authenticateClient({ body: { client_id: conf.client_id } }, env)).toBeNull();
    expect(authenticateClient({ authorization: "Basic !!!" }, env)).toBeNull();
  });
});
