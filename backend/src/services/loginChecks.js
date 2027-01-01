/**
 * 로그인 방식(아이디·비밀번호, 구글)이 함께 쓰는 판정. 한쪽에만 검사가 있으면 다른 쪽이 샌다
 * (구글 로그인에 학원 아이디 형식·DB 연결 확인이 빠져 있었다, 2026-12-21 점검).
 */
import { ACADEMY_INACTIVATED, FIELD_INVALID, __NOT_FOUND } from "../messages/index.js";
import { isCredentialString } from "../utils/password.js";

/** 사용자에게 그대로 보여도 되는 로그인 실패. 그 밖의 오류는 전략이 LOGIN_FAILED로 바꾼다. */
export const loginFailure = (message) => {
  const err = new Error(message);
  err.isLoginFailure = true;
  return err;
};

/** 잇달아 틀려 잠시 막힌 로그인. 화면에는 틀린 비밀번호가 아니라 기다리라는 말이 간다. */
export const loginBlocked = () => Object.assign(loginFailure("LOGIN_RATE_LIMITED"), { isRateLimited: true });

/** 입력 칸이 모두 비어 있지 않은 글자인지. 아니면 그 칸의 *_INVALID로 실패한다. */
export const assertCredentialFields = (fields) => {
  for (const [field, value] of Object.entries(fields)) {
    if (!isCredentialString(value)) throw loginFailure(FIELD_INVALID(field));
  }
};

/**
 * 로그인할 학원이 있고, 그 학원 DB에 연결돼 있고, 켜져 있는지.
 * DB 연결을 먼저 보지 않으면 conn["constructor"] 같은 값이 모델 호출까지 간다.
 */
export const assertLoginAcademy = async (academyId, { findAcademy, hasAcademyDb }) => {
  const academy = await findAcademy(academyId);
  if (!academy || !hasAcademyDb(academyId)) throw loginFailure(__NOT_FOUND("academy"));
  if (!academy.isActivated) throw loginFailure(ACADEMY_INACTIVATED);
  return academy;
};
