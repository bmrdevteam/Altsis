import {
  authVersionOf,
  bumpAuthVersion,
  keepSessionCurrent,
  sessionMatchesUser,
} from "../../src/utils/authVersion.js";

describe("authVersion (비밀번호를 바꾸면 다른 세션 끊기)", () => {
  test("값이 없는 예전 세션과 예전 계정은 0으로 맞는다(배포해도 로그아웃 없음)", () => {
    expect(sessionMatchesUser(undefined, {})).toBe(true);
    expect(sessionMatchesUser(0, { authVersion: undefined })).toBe(true);
  });

  test("비밀번호를 바꾸면 예전 세션은 맞지 않는다", () => {
    const user = { authVersion: 0 };
    bumpAuthVersion(user);
    expect(user.authVersion).toBe(1);
    expect(sessionMatchesUser(0, user)).toBe(false);
    expect(sessionMatchesUser(undefined, user)).toBe(false);
    expect(sessionMatchesUser(1, user)).toBe(true);
  });

  test("바꾼 세션은 새 값으로 이어진다", () => {
    const req = { session: { passport: { user: { _id: "u1", academyId: "acad", authVersion: 0 } } } };
    keepSessionCurrent(req, { authVersion: 2 });
    expect(req.session.passport.user.authVersion).toBe(2);
    expect(() => keepSessionCurrent({}, { authVersion: 2 })).not.toThrow();
  });

  test("이상한 값은 0으로 읽는다", () => {
    expect(authVersionOf({ authVersion: -1 })).toBe(0);
    expect(authVersionOf({ authVersion: "3" })).toBe(0);
    expect(authVersionOf(null)).toBe(0);
  });
});
