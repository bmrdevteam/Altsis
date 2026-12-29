/**
 * 요청 로그에 남길 본문. 비밀값 이름의 필드는 깊이와 상관없이 가린다.
 * 너무 깊은 곳은 통째로 줄인다.
 */
const SENSITIVE = new Set([
  "password",
  "pass",
  "token",
  "secret",
  "apikey",
  "aiapikey",
  "client_secret",
  "access_token",
  "refresh_token",
  "code_verifier",
]);
const MAX_DEPTH = 4;

export const sanitizeLogBody = (body, depth = 0) => {
  if (!body || typeof body !== "object") return body;
  if (depth >= MAX_DEPTH) return "[…]";
  if (Array.isArray(body)) return body.map((item) => sanitizeLogBody(item, depth + 1));
  const out = {};
  for (const [key, value] of Object.entries(body)) {
    out[key] = SENSITIVE.has(key.toLowerCase()) ? "[REDACTED]" : sanitizeLogBody(value, depth + 1);
  }
  return out;
};
