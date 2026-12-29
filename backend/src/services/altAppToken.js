import crypto from "crypto";

export function splitPublicToken(token) {
  const raw = String(token || "");
  const dot = raw.indexOf(".");
  if (dot < 1) return null;
  const academyId = raw.slice(0, dot);
  const secret = raw.slice(dot + 1);
  if (!/^[A-Za-z0-9_-]{1,80}$/.test(academyId)) return null;
  if (!/^[a-f0-9]{64}$/.test(secret)) return null;
  return {
    academyId,
    secret,
    tokenHash: crypto.createHash("sha256").update(secret).digest("hex"),
  };
}

/** 공개 링크 방문자마다 다른 주체. 브라우저 localStorage에 둔 32자 hex. */
export function parseVisitorKey(raw) {
  const value = String(raw || "").trim().toLowerCase();
  if (!/^[a-f0-9]{32}$/.test(value)) return null;
  return value;
}

/**
 * 공개 주체. visitorKey가 있으면 링크+방문자, 없으면 링크만(읽기 전용 등).
 * 방문자 키는 그 방문자의 파일을 여는 비밀 값이라 그대로 넣지 않고 hash만 남긴다.
 * 기록·감사 로그에 적힌 주체를 알아도 그 방문자인 척할 수 없다.
 * @param {string} tokenHash
 * @param {string} [visitorKey]
 */
export function publicSubjectFromHash(tokenHash, visitorKey) {
  const link = String(tokenHash || "");
  const base = `public:${link.slice(0, 16)}`;
  const visitor = parseVisitorKey(visitorKey);
  return visitor ? `${base}:${hashSecret(`${link}:${visitor}`).slice(0, 32)}` : base;
}

export function hashSecret(secret) {
  return crypto.createHash("sha256").update(secret).digest("hex");
}
