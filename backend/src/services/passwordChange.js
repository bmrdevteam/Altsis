/**
 * 비밀번호 바꾸기 판정. 컨트롤러(users.updatePassword)가 부르고, 사용자 찾기는 주입받는다.
 *
 * 규칙
 * - 새 비밀번호는 형식 검사(validate)를 통과한 글자여야 한다.
 * - 본인 계정이면 현재 비밀번호를 확인한다. 열린 세션만 가진 사람이 비밀번호를 바꿔
 *   계정을 빼앗을 수 없게 하려는 것이다. 비밀번호가 없는 계정(구글 로그인만 쓰는 계정)은
 *   처음 정하는 것이라 묻지 않는다.
 * - 관리자가 다른 사람의 비밀번호를 정해 주는 흐름(관리자 화면)은 현재 비밀번호를 묻지 않는다.
 * - 바꾸면 인증 버전을 올려 다른 기기의 로그인을 모두 끊고(utils/authVersion.js), AI 앱 연결도 모두 끊는다.
 *   비밀번호가 새어 바꾸는 사람에게, 그 비밀번호로 맺은 연결이 남으면 안 되기 때문이다.
 */
import {
  FIELD_INVALID,
  FIELD_REQUIRED,
  PASSWORD_INCORRECT,
  PERMISSION_DENIED,
  __NOT_FOUND,
} from "../messages/index.js";
import { validate } from "../utils/validate.js";
import { isCredentialString, verifyPassword } from "../utils/password.js";
import { bumpAuthVersion } from "../utils/authVersion.js";

const refuse = (status, message) => ({ ok: false, status, message });

/**
 * @param {{
 *   actor: { _id: { toString(): string }, auth: string },
 *   targetId: string,
 *   body: { password?: unknown, currentPassword?: unknown },
 *   findUserWithPassword: (id: string) => Promise<any>,
 *   endConnections: (user: any) => Promise<unknown>,
 *   verify?: (plain: string, hash: unknown) => Promise<boolean>,
 * }} input
 * @returns {Promise<{ ok: true, user: any, isSelf: boolean } | { ok: false, status: number, message: string }>}
 */
export async function changePassword({
  actor,
  targetId,
  body,
  findUserWithPassword,
  endConnections,
  verify = verifyPassword,
}) {
  const { password, currentPassword } = body || {};
  if (password === undefined) return refuse(400, FIELD_REQUIRED("password"));
  if (!validate("password", password)) return refuse(400, FIELD_INVALID("password"));

  const isSelf = actor._id.toString() === String(targetId);
  if (!isSelf && actor.auth !== "admin") return refuse(403, PERMISSION_DENIED);

  const user = await findUserWithPassword(targetId);
  if (!user) return refuse(404, __NOT_FOUND("user"));

  if (isSelf && user.password) {
    if (!isCredentialString(currentPassword)) {
      return refuse(400, FIELD_REQUIRED("currentPassword"));
    }
    if ((await verify(currentPassword, user.password)) !== true) {
      return refuse(400, PASSWORD_INCORRECT);
    }
  }

  // 저장보다 먼저 끊는다. 끊지 못했는데 비밀번호만 바뀌면 연결이 남은 것을 아무도 모른다.
  await endConnections(user);
  user.password = password;
  bumpAuthVersion(user);
  await user.save();
  user.password = undefined;
  return { ok: true, user, isSelf };
}
