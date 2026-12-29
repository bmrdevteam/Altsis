/**
 * 아이디·비밀번호 로그인 판정. passport 전략(_passport/localStrategy2.js)이 부르고,
 * DB 함수는 주입받아 테스트에서 바꿔 끼운다.
 *
 * 규칙
 * - academyId, userId, password는 비어 있지 않은 문자열만 받는다. null·숫자·객체
 *   ({ "$ne": null } 같은 Mongo 연산자)는 쿼리나 bcrypt에 닿기 전에 막는다.
 * - 비밀번호 확인은 verifyPassword가 정확히 true일 때만 통과한다.
 * - 비활성 계정은 비밀번호가 맞을 때만 알려 준다(계정 상태를 추측할 수 없도록).
 */
import { PASSWORD_INCORRECT, USER_INACTIVATED, __NOT_FOUND } from "../messages/index.js";
import { verifyPassword } from "../utils/password.js";
import { assertCredentialFields, assertLoginAcademy, loginFailure as fail } from "./loginChecks.js";

/**
 * @param {{
 *   findAcademy: (academyId: string) => Promise<{ isActivated?: boolean } | null>,
 *   hasAcademyDb: (academyId: string) => boolean,
 *   findUserWithPassword: (academyId: string, userId: string) => Promise<any>,
 *   verify?: (plain: string, hash: unknown) => Promise<boolean>,
 * }} deps
 */
export const createLocalLogin = ({
  findAcademy,
  hasAcademyDb,
  findUserWithPassword,
  verify = verifyPassword,
}) =>
  /**
   * @param {Object} body req.body
   * @returns {Promise<{ user: any, academyId: string }>} 실패하면 메시지를 담은 Error를 던진다.
   */
  async (body) => {
    const { academyId, userId, password } = body || {};
    assertCredentialFields({ academyId, userId, password });
    await assertLoginAcademy(academyId, { findAcademy, hasAcademyDb });

    const user = await findUserWithPassword(academyId, userId);
    if (!user) throw fail(__NOT_FOUND("user"));

    if ((await verify(password, user.password)) !== true) {
      throw fail(PASSWORD_INCORRECT);
    }
    if (user.isActive === false) throw fail(USER_INACTIVATED);

    user.password = undefined;
    return { user, academyId };
  };
