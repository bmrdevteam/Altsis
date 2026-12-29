/**
 * 학원 비밀값(AI 키, SMTP 비밀번호)을 DB에 넣기 전에 AES-256-GCM으로 감싼다.
 * 키는 ENCKEY_S(32바이트 Base64). 저장 형식: "enc:v1:" + Base64(iv 12 | tag 16 | 본문).
 *
 * - 키가 없으면 감싸지 않고 그대로 둔다(예전 배포와 호환). 시작할 때 한 번 경고한다.
 * - 예전 평문 값은 그대로 읽힌다. scripts/encryptAcademySecrets.js가 한꺼번에 감싼다.
 * - 감싼 값을 풀지 못하면(키 없음·다른 키·손상) 빈 문자열을 돌려준다. 키가 없는 것으로 다뤄
 *   잘못된 값이 외부 API로 나가지 않게 한다.
 */
import crypto from "crypto";

export const SECRET_PREFIX = "enc:v1:";
const IV_BYTES = 12;
const TAG_BYTES = 16;

// 문구마다 한 번씩. 키가 없다는 경고 뒤에도 "풀지 못함" 경고는 따로 보인다.
const warned = new Set();
const warnOnce = (message) => {
  if (warned.has(message)) return;
  warned.add(message);
  // 값은 적지 않는다.
  console.warn(`[secretBox] ${message}`);
};

/** ENCKEY_S를 읽는다. 32바이트가 아니면 없는 것으로 본다. */
export const secretKey = (env = process.env) => {
  const raw = String(env.ENCKEY_S || "").trim();
  if (!raw) return null;
  const key = Buffer.from(raw, "base64");
  if (key.length !== 32) {
    warnOnce("ENCKEY_S는 32바이트 Base64여야 합니다. 비밀값을 감싸지 않습니다.");
    return null;
  }
  return key;
};

export const isSealed = (value) => typeof value === "string" && value.startsWith(SECRET_PREFIX);

/** 평문을 감싼다. 빈 값, 이미 감싼 값, 키가 없을 때는 그대로 돌려준다. */
export const sealSecret = (value, key = secretKey()) => {
  if (typeof value !== "string" || !value || isSealed(value)) return value;
  if (!key) {
    warnOnce("ENCKEY_S가 없어 학원 비밀값을 평문으로 저장합니다.");
    return value;
  }
  const iv = crypto.randomBytes(IV_BYTES);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const body = Buffer.concat([cipher.update(value, "utf8"), cipher.final()]);
  return SECRET_PREFIX + Buffer.concat([iv, cipher.getAuthTag(), body]).toString("base64");
};

/** 감싼 값을 푼다. 평문은 그대로, 풀 수 없으면 "". */
export const openSecret = (value, key = secretKey()) => {
  if (!isSealed(value)) return value;
  if (!key) {
    warnOnce("ENCKEY_S가 없어 감싼 학원 비밀값을 풀 수 없습니다.");
    return "";
  }
  try {
    const raw = Buffer.from(value.slice(SECRET_PREFIX.length), "base64");
    if (raw.length < IV_BYTES + TAG_BYTES) return "";
    const decipher = crypto.createDecipheriv("aes-256-gcm", key, raw.subarray(0, IV_BYTES));
    decipher.setAuthTag(raw.subarray(IV_BYTES, IV_BYTES + TAG_BYTES));
    return Buffer.concat([
      decipher.update(raw.subarray(IV_BYTES + TAG_BYTES)),
      decipher.final(),
    ]).toString("utf8");
  } catch {
    warnOnce("학원 비밀값을 풀지 못했습니다. ENCKEY_S가 저장할 때와 같은지 확인하세요.");
    return "";
  }
};

/** 테스트용: 경고를 다시 낼 수 있게 한다. */
export const resetSecretBoxWarnings = () => {
  warned.clear();
};
