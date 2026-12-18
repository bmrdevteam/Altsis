/**
 * MCP OAuth HTTP: 메타데이터, 앱 등록, 인가 시작, 토큰·폐기 오류 모양, 동의 거절,
 * 그리고 MCP 401이 로그인 시작점(resource_metadata)을 알려 주는지.
 */
import { createMcpHandler, resetMcpSlots } from "../../src/routes/alterMcpHandler.js";
import * as oauth from "../../src/routes/alterOAuthHandlers.js";
import { registerClient } from "../../src/services/alterOAuthClients.js";
import { checkAuthorizeRequest } from "../../src/services/alterOAuthRequests.js";
import { sanitizeLogBody } from "../../src/utils/sanitizeLogBody.js";

const response = () => {
  const res = { statusCode: 0, headers: {}, body: undefined, location: "" };
  res.status = (code) => {
    res.statusCode = code;
    return res;
  };
  res.set = (key, value) => {
    if (typeof key === "object") Object.assign(res.headers, key);
    else res.headers[key] = value;
    return res;
  };
  res.type = () => res;
  res.send = (body) => {
    res.body = body;
    return res;
  };
  res.json = res.send;
  res.end = () => res;
  res.redirect = (code, url) => {
    res.statusCode = code;
    res.location = url;
    return res;
  };
  return res;
};
const call = async (handler, req) => {
  const res = response();
  await handler({ ip: "1.2.3.4", headers: {}, query: {}, body: {}, ...req }, res);
  return res;
};

beforeEach(() => {
  process.env.URL = "http://localhost:3030";
  process.env.session_key = process.env.session_key || "test-session-key";
  resetMcpSlots();
});

describe("metadata endpoints", () => {
  test("serve the resource and server metadata", async () => {
    expect((await call(oauth.protectedResource, {})).body.resource).toBe("http://localhost:3030/api/ai/mcp");
    expect((await call(oauth.serverMetadata, {})).body.token_endpoint).toBe("http://localhost:3030/api/oauth/token");
  });
});

describe("register", () => {
  test("returns 201 with a client id and is not cached", async () => {
    const res = await call(oauth.register, { body: { redirect_uris: ["https://claude.ai/api/mcp/auth_callback"] } });
    expect(res.statusCode).toBe(201);
    expect(res.body.client_id).toEqual(expect.any(String));
    expect(res.headers["Cache-Control"]).toBe("no-store");
  });

  test("bad metadata is an RFC 7591 error", async () => {
    const res = await call(oauth.register, { body: { redirect_uris: ["http://evil.example/cb"] } });
    expect(res.statusCode).toBe(400);
    expect(res.body.error).toBe("invalid_redirect_uri");
  });

  test("is rate limited per address", async () => {
    let last;
    for (let i = 0; i <= oauth.OAUTH_REGISTER_PER_MINUTE; i += 1) {
      last = await call(oauth.register, { body: { redirect_uris: ["https://a.example/cb"] } });
    }
    expect(last.statusCode).toBe(429);
  });
});

describe("authorize", () => {
  const client = () =>
    registerClient({ redirect_uris: ["https://claude.ai/api/mcp/auth_callback"], token_endpoint_auth_method: "none" });

  test("an unknown client gets an error page, not a redirect", async () => {
    const res = await call(oauth.authorize, { query: { client_id: "x", redirect_uri: "https://evil.example/" } });
    expect(res.statusCode).toBe(400);
    expect(res.location).toBe("");
    expect(String(res.body)).not.toContain("<script");
  });

  test("a good request goes to the Altsis consent screen", async () => {
    const res = await call(oauth.authorize, {
      query: {
        client_id: client().client_id,
        redirect_uri: "https://claude.ai/api/mcp/auth_callback",
        response_type: "code",
        code_challenge: "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM",
        code_challenge_method: "S256",
        state: "s",
      },
    });
    expect(res.statusCode).toBe(302);
    expect(res.location.startsWith("http://localhost:3030/oauth/consent?request=")).toBe(true);
  });
});

describe("token and revoke", () => {
  const pub = () => registerClient({ redirect_uris: ["https://a.example/cb"], token_endpoint_auth_method: "none" });

  test("an unknown client is invalid_client with 401", async () => {
    const res = await call(oauth.token, { body: { grant_type: "authorization_code", client_id: "nope" } });
    expect(res.statusCode).toBe(401);
    expect(res.body.error).toBe("invalid_client");
    expect(res.headers["Cache-Control"]).toBe("no-store");
  });

  test("other grant types are refused", async () => {
    const res = await call(oauth.token, { body: { grant_type: "password", client_id: pub().client_id } });
    expect(res.statusCode).toBe(400);
    expect(res.body.error).toBe("unsupported_grant_type");
  });

  test("a malformed code is invalid_grant without touching the database", async () => {
    const res = await call(oauth.token, {
      body: { grant_type: "authorization_code", client_id: pub().client_id, code: "nope", code_verifier: "v".repeat(43) },
    });
    expect(res.body.error).toBe("invalid_grant");
  });

  test("revoking an unknown token still succeeds", async () => {
    const res = await call(oauth.revoke, { body: { client_id: pub().client_id, token: "whatever" } });
    expect(res.statusCode).toBe(200);
  });
});

describe("consent", () => {
  const sealed = () => {
    const client = registerClient({ redirect_uris: ["https://a.example/cb"], token_endpoint_auth_method: "none" });
    const out = checkAuthorizeRequest({
      client_id: client.client_id,
      redirect_uri: "https://a.example/cb",
      response_type: "code",
      code_challenge: "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM",
      code_challenge_method: "S256",
      state: "s9",
    });
    return new URL(out.url).searchParams.get("request");
  };
  const user = { _id: "u1", academyId: "eval", auth: "member" };

  test("denying sends access_denied back to the app", async () => {
    const res = await call(oauth.consentDecision, { user, body: { request: sealed(), approve: false } });
    const url = new URL(res.body.redirect);
    expect(url.origin).toBe("https://a.example");
    expect(url.searchParams.get("error")).toBe("access_denied");
    expect(url.searchParams.get("state")).toBe("s9");
  });

  test("an expired or forged request is refused", async () => {
    const res = await call(oauth.consentDecision, { user, body: { request: "forged", approve: true } });
    expect(res.statusCode).toBe(400);
    expect(res.body.code).toBe("REQUEST_EXPIRED");
  });
});

describe("MCP 401", () => {
  const handler = createMcpHandler({ authenticate: async () => null });

  test("without a token it points to the OAuth metadata", async () => {
    const res = await call(handler, { body: { jsonrpc: "2.0", id: 1, method: "ping" } });
    expect(res.statusCode).toBe(401);
    expect(res.headers["WWW-Authenticate"]).toContain(
      'resource_metadata="http://localhost:3030/api/oauth/protected-resource"'
    );
    expect(res.headers["WWW-Authenticate"]).not.toContain("invalid_token");
  });

  test("with a bad token it says invalid_token", async () => {
    const res = await call(handler, {
      headers: { authorization: "Bearer altsis_oat_eval.nope" },
      body: { jsonrpc: "2.0", id: 1, method: "ping" },
    });
    expect(res.headers["WWW-Authenticate"]).toContain('error="invalid_token"');
  });
});

describe("logs", () => {
  test("OAuth secrets in a body are hidden", () => {
    const out = sanitizeLogBody({ client_secret: "a", refresh_token: "b", code_verifier: "c", access_token: "d", ok: 1 });
    expect(out).toEqual({
      client_secret: "[REDACTED]",
      refresh_token: "[REDACTED]",
      code_verifier: "[REDACTED]",
      access_token: "[REDACTED]",
      ok: 1,
    });
  });
});
