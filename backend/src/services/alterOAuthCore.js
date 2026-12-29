/**
 * 외부 AI 앱 로그인(MCP OAuth 2.1)의 순수 규칙: 주소, 메타데이터, 서명, PKCE, 돌아갈 주소 비교.
 *
 * - Altsis가 인가 서버이자 MCP 자원 서버다. 발급자는 `${URL}/api/oauth`, 자원은 `${URL}/api/ai/mcp`.
 *   CloudFront가 /api만 서버로 보내도 동작하도록 발급자를 /api 아래에 둔다.
 * - 클라이언트 등록과 동의 요청은 DB 없이 서명한 문자열로 주고받는다(루트 DB를 늘리지 않고, 등록이 쌓이지 않는다).
 * - DB·네트워크를 부르지 않는다. 저장은 alterOAuthGrants.js, HTTP는 routes/alterOAuthHandlers.js.
 */
import crypto from "crypto";

export const OAUTH_SCOPE = "altsis.read";
/** Claude는 인가 서버 메타데이터에 offline_access가 있으면 리프레시 토큰을 받으려고 덧붙인다. */
export const OAUTH_SCOPES_SUPPORTED = Object.freeze([OAUTH_SCOPE, "offline_access"]);
export const OAUTH_LIMITS = Object.freeze({
  /** 동의 화면 요청이 살아 있는 시간 */
  requestSec: 10 * 60,
  /** 인가 코드: 한 번만, 5분 */
  codeSec: 5 * 60,
  /** 접근 토큰: 짧게 */
  accessSec: 60 * 60,
  /** 리프레시 토큰: 쓸 때마다 바뀌고, 30일 안 쓰면 끝 */
  refreshDays: 30,
  /** 연결 하나가 다시 동의 없이 사는 최대 기간(개인 토큰과 같은 90일) */
  grantDays: 90,
  /** 한 사람이 켜 둘 수 있는 연결 수 */
  perUser: 10,
  redirectUris: 5,
  redirectUriLength: 300,
  clientName: 60,
});
export const OAUTH_PREFIX = Object.freeze({ code: "altsis_oac_", access: "altsis_oat_", refresh: "altsis_ort_" });
const ACADEMY_RE = /^[a-zA-Z0-9]{2,20}$/;
const SECRET_RE = /^[a-f0-9]{64}$/;
const LOOPBACK_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

const trimSlash = (value) => String(value || "").trim().replace(/\/+$/, "");
/** Altsis 화면·API의 바깥 주소(환경 변수 URL). 화면과 /api가 같은 출처다. */
export const publicBase = (env = process.env) => trimSlash(env.URL);
export const oauthIssuer = (env = process.env) => `${publicBase(env)}/api/oauth`;
export const mcpResource = (env = process.env) => `${publicBase(env)}/api/ai/mcp`;
/** 401의 WWW-Authenticate가 가리키는 보호 자원 메타데이터. /api 아래라 기반 설정 없이 닿는다. */
export const resourceMetadataUrl = (env = process.env) => `${oauthIssuer(env)}/protected-resource`;

/** RFC 8707: 비교용 정규형. 스킴·호스트 소문자, 끝 / 없음, 조각·검색어 있으면 null. */
export const canonicalResource = (value) => {
  let url;
  try {
    url = new URL(String(value || "").trim());
  } catch {
    return null;
  }
  if (url.hash || url.search || !["https:", "http:"].includes(url.protocol)) return null;
  return `${url.protocol}//${url.host.toLowerCase()}${url.pathname.replace(/\/+$/, "")}`;
};

export const protectedResourceMetadata = (env = process.env) => ({
  resource: mcpResource(env),
  authorization_servers: [oauthIssuer(env)],
  scopes_supported: [OAUTH_SCOPE],
  bearer_methods_supported: ["header"],
  resource_name: "Altsis",
});

export const authorizationServerMetadata = (env = process.env) => {
  const issuer = oauthIssuer(env);
  const authMethods = ["none", "client_secret_post", "client_secret_basic"];
  return {
    issuer,
    authorization_endpoint: `${issuer}/authorize`,
    token_endpoint: `${issuer}/token`,
    registration_endpoint: `${issuer}/register`,
    revocation_endpoint: `${issuer}/revoke`,
    response_types_supported: ["code"],
    response_modes_supported: ["query"],
    grant_types_supported: ["authorization_code", "refresh_token"],
    code_challenge_methods_supported: ["S256"],
    token_endpoint_auth_methods_supported: authMethods,
    revocation_endpoint_auth_methods_supported: authMethods,
    scopes_supported: [...OAUTH_SCOPES_SUPPORTED],
    authorization_response_iss_parameter_supported: true,
  };
};

/** 401 머리글. 토큰을 냈는데 틀렸으면 invalid_token을 붙인다(RFC 6750). */
export const bearerChallenge = ({ invalid = false } = {}, env = process.env) =>
  [
    'Bearer realm="altsis-mcp"',
    `resource_metadata="${resourceMetadataUrl(env)}"`,
    `scope="${OAUTH_SCOPE}"`,
    ...(invalid ? ['error="invalid_token"'] : []),
  ].join(", ");

/** 요청한 범위 중 아는 것만 남긴다. 아무것도 없으면 기본 읽기 범위. */
export const grantedScope = (requested) => {
  const asked = String(requested || "")
    .split(/\s+/)
    .filter((scope) => OAUTH_SCOPES_SUPPORTED.includes(scope));
  const scopes = new Set([OAUTH_SCOPE, ...asked]);
  return [...scopes].join(" ");
};

/* ---- 서명: 세션 비밀값에서 떼어 낸 전용 키. 키를 바꾸면 등록과 진행 중인 동의가 무효가 된다. ---- */

const signingKey = (env = process.env) => {
  const base = String(env.ALTER_OAUTH_KEY || env.session_key || "").trim();
  if (!base) throw new Error("OAuth 서명 키가 없습니다(session_key).");
  return crypto.createHmac("sha256", base).update("altsis-oauth-v1").digest();
};
const b64 = (buf) => Buffer.from(buf).toString("base64url");
const mac = (purpose, body, env) => b64(crypto.createHmac("sha256", signingKey(env)).update(`${purpose}.${body}`).digest());

export const safeEqual = (a, b) => {
  const left = Buffer.from(String(a || ""));
  const right = Buffer.from(String(b || ""));
  return left.length === right.length && crypto.timingSafeEqual(left, right);
};

/** purpose가 다르면 같은 키로 서명한 다른 종류의 값으로 쓸 수 없다. */
export const sealValue = (purpose, payload, env = process.env) => {
  const body = b64(JSON.stringify(payload));
  return `${body}.${mac(purpose, body, env)}`;
};

export const openValue = (purpose, sealed, env = process.env) => {
  const text = String(sealed || "");
  if (text.length > 8000) return null;
  const dot = text.lastIndexOf(".");
  if (dot <= 0) return null;
  const body = text.slice(0, dot);
  if (!safeEqual(text.slice(dot + 1), mac(purpose, body, env))) return null;
  try {
    const value = JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
    return value && typeof value === "object" ? value : null;
  } catch {
    return null;
  }
};

/* ---- PKCE·토큰 ---- */

/** RFC 7636 S256. verifier는 43~128자 unreserved 글자만. */
export const verifyPkce = (verifier, challenge) => {
  const text = String(verifier || "");
  if (!/^[A-Za-z0-9\-._~]{43,128}$/.test(text)) return false;
  const expected = b64(crypto.createHash("sha256").update(text, "ascii").digest());
  return safeEqual(expected, challenge);
};
export const isPkceChallenge = (value) => /^[A-Za-z0-9\-_]{43}$/.test(String(value || ""));

export const hashSecret = (raw) => crypto.createHash("sha256").update(String(raw), "utf8").digest("hex");

export const newSecretToken = (kind, academyId) =>
  `${OAUTH_PREFIX[kind]}${academyId}.${crypto.randomBytes(32).toString("hex")}`;

/** "altsis_oa?_<학원>.<64 hex>"에서 학원을 꺼낸다. 종류나 모양이 다르면 null. */
export const parseSecretToken = (kind, raw) => {
  const text = typeof raw === "string" ? raw.trim() : "";
  const prefix = OAUTH_PREFIX[kind];
  if (!prefix || !text.startsWith(prefix)) return null;
  const rest = text.slice(prefix.length);
  const dot = rest.indexOf(".");
  if (dot < 0) return null;
  const academyId = rest.slice(0, dot);
  if (!ACADEMY_RE.test(academyId) || !SECRET_RE.test(rest.slice(dot + 1))) return null;
  return { academyId, token: text };
};

/* ---- 돌아갈 주소 ---- */

/** https 주소, 또는 이 컴퓨터(localhost·127.0.0.1·[::1])의 http 주소만. 조각(#)이나 사용자 정보는 안 된다. */
export const isAllowedRedirectUri = (value) => {
  const text = String(value || "");
  if (!text || text.length > OAUTH_LIMITS.redirectUriLength) return false;
  let url;
  try {
    url = new URL(text);
  } catch {
    return false;
  }
  if (url.hash || url.username || url.password) return false;
  if (url.protocol === "https:") return true;
  return url.protocol === "http:" && LOOPBACK_HOSTS.has(url.hostname);
};

export const isLoopbackUri = (value) => {
  try {
    const url = new URL(String(value || ""));
    return url.protocol === "http:" && LOOPBACK_HOSTS.has(url.hostname);
  } catch {
    return false;
  }
};

/**
 * 등록한 주소와 글자 그대로 같아야 한다. 이 컴퓨터 주소만 포트를 보지 않는다(RFC 8252 7.3, Claude Code는 포트가 바뀐다).
 */
export const redirectMatches = (registered, presented) => {
  const given = String(presented || "");
  return (registered || []).some((uri) => {
    if (uri === given) return true;
    if (!isLoopbackUri(uri) || !isLoopbackUri(given)) return false;
    const a = new URL(uri);
    const b = new URL(given);
    return a.hostname === b.hostname && a.pathname === b.pathname && a.search === b.search;
  });
};

/** 동의 화면에 크게 보일 돌아갈 곳(호스트). 피싱을 알아보게 한다. */
export const redirectHost = (uri) => {
  try {
    return new URL(uri).host;
  } catch {
    return "";
  }
};

/** 돌아갈 주소에 code·state·iss 같은 값을 붙인다. 원래 검색어는 지킨다. */
export const withParams = (uri, params) => {
  const url = new URL(uri);
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== "") url.searchParams.set(key, String(value));
  }
  return url.toString();
};
