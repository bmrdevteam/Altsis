/**
 * 계정 인증 버전. 비밀번호가 바뀌면 올리고, 세션에는 로그인할 때의 값을 적어 둔다.
 * 세션을 복원할 때(deserializeUser) 두 값이 다르면 그 세션은 끝난다.
 * 그래서 비밀번호를 바꾸면 다른 기기의 로그인이 모두 끊기고, 바꾼 세션만 새 값으로 이어진다.
 * 예전 세션과 예전 계정 문서에는 값이 없으므로 둘 다 0으로 읽는다(배포해도 아무도 로그아웃되지 않음).
 */

const asVersion = (value) => (Number.isInteger(value) && value >= 0 ? value : 0);

/** @param {{ authVersion?: number } | null | undefined} user */
export const authVersionOf = (user) => asVersion(user?.authVersion);

/** 세션에 적힌 값이 계정의 지금 값과 같은가. */
export const sessionMatchesUser = (sessionStamp, user) =>
  asVersion(sessionStamp) === authVersionOf(user);

/** 비밀번호를 바꿀 때 부른다. 저장은 부르는 쪽이 한다. */
export const bumpAuthVersion = (user) => {
  user.authVersion = authVersionOf(user) + 1;
};

/** 지금 요청의 세션은 새 값으로 바꿔 계속 쓰게 한다(express-session이 응답 끝에 저장). */
export const keepSessionCurrent = (req, user) => {
  const stamp = req?.session?.passport?.user;
  if (stamp && typeof stamp === "object") stamp.authVersion = authVersionOf(user);
};
