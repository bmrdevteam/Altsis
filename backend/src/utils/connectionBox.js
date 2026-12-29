/**
 * 사용자 본인의 외부 연결 토큰(구글 캘린더·드라이브)을 DB에 넣기 전에 감싼다. 저장 형식은 secretBox와 같다.
 *
 * - ENCKEY_S가 있으면 그 키로, 없으면 session_key에서 떼어 낸 연결 전용 키로 감싼다(alterOAuthCore의 서명 키와 같은 방식).
 *   학원 비밀값(AI 키, SMTP 비밀번호)은 ENCKEY_S만 본다. DB를 같이 쓰는 서버 하나에만 ENCKEY_S를 넣으면 다른 서버가
 *   그 값을 못 읽으므로, 구글 연결을 켜려고 ENCKEY_S까지 넣지 않아도 되게 한다.
 * - 풀 때는 두 키를 차례로 써 본다. 나중에 ENCKEY_S를 더해도 이미 맺은 연결이 끊기지 않는다.
 * - session_key를 바꾸면 전용 키로 감싼 연결은 풀리지 않아 사용자가 다시 연결해야 한다.
 */
import crypto from "crypto";
import { isSealed, openSecret, sealSecret, secretKey } from "./secretBox.js";

const derivedKey = (env) => {
  const base = String(env.session_key || "").trim();
  return base ? crypto.createHmac("sha256", base).update("altsis-connections-v1").digest() : null;
};

const connectionKeys = (env) => [secretKey(env), derivedKey(env)].filter(Boolean);

/** 감쌀 때 쓰는 키. 둘 다 없으면 null이고, 부르는 쪽은 연결하지 않는다. */
export const connectionKey = (env = process.env) => connectionKeys(env)[0] || null;

/** 키가 없으면 평문으로 두지 않고 멈춘다(사용자 토큰을 평문으로 저장하지 않는다). */
export const sealConnectionSecret = (value, env = process.env) => {
  const key = connectionKey(env);
  if (!key) throw new Error("연결 토큰을 감쌀 키가 없습니다(session_key).");
  return sealSecret(value, key);
};

/** 감싼 값을 푼다. 평문은 그대로, 풀 수 없으면 "". */
export const openConnectionSecret = (value, env = process.env) => {
  if (!isSealed(value)) return value;
  for (const key of connectionKeys(env)) {
    const opened = openSecret(value, key);
    if (opened) return opened;
  }
  return "";
};
