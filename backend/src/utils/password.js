import crypto from "crypto";
import bcrypt from "bcrypt";
import { logger } from "../log/logger.js";

export const generatePassword = function () {
  const chars =
    "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ";
  const specialChars = "!@#$%^&*()";
  const allChars = chars + specialChars;

  const randomIndex = (max) => {
    const bytes = crypto.randomBytes(4);
    return bytes.readUInt32BE(0) % max;
  };

  // 첫 글자는 특수문자 보장
  let password = specialChars[randomIndex(specialChars.length)];
  for (let i = 0; i < 15; i++) {
    password += allChars[randomIndex(allChars.length)];
  }
  return password;
};

/** 로그인에 쓰는 아이디·비밀번호 값의 최대 길이. bcrypt는 72바이트까지만 보지만 그 이상은 받을 이유가 없다. */
export const MAX_CREDENTIAL_LENGTH = 200;

/**
 * 로그인 입력이 비어 있지 않은 문자열인지 본다.
 * JSON 본문은 null·숫자·배열·객체({ "$ne": null } 같은 Mongo 연산자)도 실어 오므로,
 * 쿼리나 bcrypt에 넘기기 전에 여기서 걸러야 한다.
 */
export const isCredentialString = (value) =>
  typeof value === "string" &&
  value.length > 0 &&
  value.length <= MAX_CREDENTIAL_LENGTH;

/**
 * 평문 비밀번호가 저장된 bcrypt 해시와 맞는지 확인한다.
 *
 * 실패하면 항상 false를 돌려준다(fail-closed). 입력이 문자열이 아니거나,
 * 저장된 해시가 없거나(구글 로그인만 쓰는 계정 등), bcrypt가 예외를 던져도
 * 모두 "맞지 않음"이다. 결과가 정확히 true일 때만 통과시킨다.
 *
 * @param {unknown} plainPassword
 * @param {unknown} hash
 * @param {(plain: string, hash: string) => Promise<boolean>} [compare] 테스트에서만 넘긴다.
 * @returns {Promise<boolean>}
 */
export const verifyPassword = async (
  plainPassword,
  hash,
  compare = bcrypt.compare
) => {
  if (!isCredentialString(plainPassword)) return false;
  if (typeof hash !== "string" || hash.length === 0) return false;
  try {
    return (await compare(plainPassword, hash)) === true;
  } catch (err) {
    // 저장된 해시가 깨졌을 때 등. 실패로 보고 원인은 로그에만 남긴다(비밀번호는 남기지 않는다).
    logger.warn(`verifyPassword: compare failed: ${err?.message || err}`);
    return false;
  }
};
