/**
 * 구글 로그인 판정. passport 전략(_passport/googleStrategy2.js)이 부르고, DB·구글 확인 함수는
 * 주입받아 테스트에서 바꿔 끼운다. 학원·입력 검사는 아이디 로그인과 같은 loginChecks를 쓴다.
 *
 * 규칙
 * - academyId와 credential은 비어 있지 않은 글자만 받는다.
 * - 구글 토큰이 틀렸거나, 구글이 확인하지 않은 이메일이면 CREDENTIAL_INVALID.
 *   (email_verified가 없으면 확인되지 않은 주소로 계정을 찾을 수 있었다.)
 */
import { FIELD_INVALID, USER_INACTIVATED, __NOT_FOUND } from "../messages/index.js";
import { assertCredentialFields, assertLoginAcademy, loginFailure as fail } from "./loginChecks.js";

/** 구글 ID 토큰(JWT)은 수백~수천 자라 아이디·비밀번호 길이 한도와 따로 본다. */
const MAX_GOOGLE_CREDENTIAL_LENGTH = 8192;

const isGoogleCredential = (value) =>
  typeof value === "string" && value.length > 0 && value.length <= MAX_GOOGLE_CREDENTIAL_LENGTH;

/** 구글 토큰 확인 결과에서 로그인에 쓸 이메일. 확인되지 않았으면 null. */
export const verifiedGoogleEmail = (payload) =>
  payload?.email_verified === true && typeof payload.email === "string" && payload.email
    ? payload.email
    : null;

/**
 * @param {{
 *   findAcademy: (academyId: string) => Promise<{ isActivated?: boolean } | null>,
 *   hasAcademyDb: (academyId: string) => boolean,
 *   verifyCredential: (credential: string) => Promise<object>,
 *   findUserByGoogleEmail: (academyId: string, email: string) => Promise<any>,
 * }} deps
 */
export const createGoogleLogin = ({ findAcademy, hasAcademyDb, verifyCredential, findUserByGoogleEmail }) =>
  /**
   * @param {Object} body req.body
   * @returns {Promise<{ user: any, academyId: string }>} 실패하면 메시지를 담은 Error를 던진다.
   */
  async (body) => {
    const { academyId, credential } = body || {};
    assertCredentialFields({ academyId });
    if (!isGoogleCredential(credential)) throw fail(FIELD_INVALID("credential"));
    await assertLoginAcademy(academyId, { findAcademy, hasAcademyDb });

    let payload;
    try {
      payload = await verifyCredential(credential);
    } catch {
      throw fail(FIELD_INVALID("credential"));
    }
    const email = verifiedGoogleEmail(payload);
    if (!email) throw fail(FIELD_INVALID("credential"));

    const user = await findUserByGoogleEmail(academyId, email);
    if (!user) throw fail(__NOT_FOUND("user"));
    if (user.isActive === false) throw fail(USER_INACTIVATED);
    return { user, academyId };
  };
