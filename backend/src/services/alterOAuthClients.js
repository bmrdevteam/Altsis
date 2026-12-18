/**
 * 외부 AI 앱 등록(RFC 7591 동적 클라이언트 등록). 저장하지 않는다.
 *
 * client_id 자체가 앱 이름·돌아갈 주소·인증 방식을 담고 서버 키로 서명한 값이다.
 * 누구나 등록할 수 있는 입구라 DB에 쌓이지 않게 했고, 서명이 맞아야만 읽힌다.
 * 비밀값이 필요한 방식이면 client_secret도 client_id에서 서명으로 만든다(저장 없음).
 */
import crypto from "crypto";
import { AlterError } from "../alter/core/errors.js";
import {
  OAUTH_LIMITS,
  isAllowedRedirectUri,
  isLoopbackUri,
  openValue,
  safeEqual,
  sealValue,
} from "./alterOAuthCore.js";

const AUTH_METHODS = new Set(["none", "client_secret_post", "client_secret_basic"]);
const CLIENT = "client";

/** 등록 오류는 RFC 7591의 error 코드로 돌려준다. */
export class OAuthError extends AlterError {
  constructor(error, description, status = 400) {
    super("INVALID_INPUT", status, description);
    this.oauthError = error;
  }
}

const cleanName = (value) =>
  String(value || "")
    .normalize("NFC")
    .replace(/[\u0000-\u001f\u007f<>]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, OAUTH_LIMITS.clientName);

const clientSecretFor = (clientId, env = process.env) =>
  sealValue("client-secret", { c: crypto.createHash("sha256").update(clientId).digest("base64url") }, env).split(".")[1];

/**
 * 등록 요청을 검사하고 응답 본문을 만든다. 돌려주는 값 말고는 남기지 않는다.
 * @returns {object} RFC 7591 등록 응답
 */
export const registerClient = (body = {}, { now = new Date(), env = process.env } = {}) => {
  const uris = Array.isArray(body.redirect_uris) ? body.redirect_uris.map((uri) => String(uri || "")) : [];
  if (!uris.length || uris.length > OAUTH_LIMITS.redirectUris) {
    throw new OAuthError("invalid_redirect_uri", `돌아갈 주소(redirect_uris)는 1~${OAUTH_LIMITS.redirectUris}개여야 합니다.`);
  }
  if (!uris.every(isAllowedRedirectUri)) {
    throw new OAuthError("invalid_redirect_uri", "돌아갈 주소는 https 주소나 이 컴퓨터(localhost) 주소여야 합니다.");
  }
  // RFC 7591의 기본값은 client_secret_basic이다.
  const method = String(body.token_endpoint_auth_method || "client_secret_basic");
  if (!AUTH_METHODS.has(method)) {
    throw new OAuthError("invalid_client_metadata", "지원하지 않는 토큰 인증 방식입니다.");
  }
  const grantTypes = body.grant_types === undefined ? ["authorization_code"] : body.grant_types;
  if (!Array.isArray(grantTypes) || !grantTypes.includes("authorization_code")) {
    throw new OAuthError("invalid_client_metadata", "authorization_code 방식만 받습니다.");
  }
  if (grantTypes.some((type) => !["authorization_code", "refresh_token"].includes(type))) {
    throw new OAuthError("invalid_client_metadata", "authorization_code와 refresh_token만 받습니다.");
  }
  const responseTypes = body.response_types === undefined ? ["code"] : body.response_types;
  if (!Array.isArray(responseTypes) || responseTypes.some((type) => type !== "code")) {
    throw new OAuthError("invalid_client_metadata", "응답 방식은 code만 받습니다.");
  }
  const name = cleanName(body.client_name) || "이름 없는 AI 앱";
  const issuedAt = Math.floor(now.getTime() / 1000);
  const clientId = sealValue(CLIENT, { n: name, r: [...new Set(uris)], m: method, t: issuedAt }, env);
  return {
    client_id: clientId,
    client_id_issued_at: issuedAt,
    ...(method === "none" ? {} : { client_secret: clientSecretFor(clientId, env), client_secret_expires_at: 0 }),
    client_name: name,
    redirect_uris: [...new Set(uris)],
    token_endpoint_auth_method: method,
    grant_types: ["authorization_code", "refresh_token"],
    response_types: ["code"],
  };
};

/** 서명이 맞는 client_id만 읽는다. 아니면 null. */
export const readClient = (clientId, env = process.env) => {
  const value = openValue(CLIENT, clientId, env);
  if (!value || !Array.isArray(value.r) || !AUTH_METHODS.has(value.m)) return null;
  return {
    clientId: String(clientId),
    name: String(value.n || ""),
    redirectUris: value.r.map(String),
    authMethod: value.m,
    loopbackOnly: value.r.every(isLoopbackUri),
  };
};

/**
 * 토큰·폐기 요청의 클라이언트 인증. Basic 머리글이나 본문의 client_id·client_secret.
 * @returns {{ client: object } | null}
 */
export const authenticateClient = ({ authorization, body = {} }, env = process.env) => {
  let id = body.client_id;
  let secret = body.client_secret;
  const header = String(authorization || "");
  if (/^basic /i.test(header)) {
    const decoded = Buffer.from(header.slice(6).trim(), "base64").toString("utf8");
    const colon = decoded.indexOf(":");
    if (colon < 0) return null;
    try {
      id = decodeURIComponent(decoded.slice(0, colon));
      secret = decodeURIComponent(decoded.slice(colon + 1));
    } catch {
      return null;
    }
  }
  const client = readClient(id, env);
  if (!client) return null;
  if (client.authMethod === "none") return secret ? null : { client };
  // 비밀값을 받는 앱은 Basic 머리글이든 본문이든 받는다(앱마다 등록과 다르게 보내는 일이 흔하다).
  return safeEqual(secret, clientSecretFor(client.clientId, env)) ? { client } : null;
};

/** 클라이언트를 알아보는 짧은 값(DB에 client_id 원문 대신 둔다). */
export const clientKey = (clientId) => crypto.createHash("sha256").update(String(clientId)).digest("hex");
