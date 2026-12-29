import { createGoogleLogin, verifiedGoogleEmail } from "../../src/services/googleLogin.js";

const setup = ({
  academy = { academyId: "acad", isActivated: true },
  hasDb = true,
  payload = { email: "t@school.kr", email_verified: true },
  verifyError = null,
  user = { _id: "u1", isActive: true },
} = {}) => {
  const deps = {
    findAcademy: jest.fn().mockResolvedValue(academy),
    hasAcademyDb: jest.fn().mockReturnValue(hasDb),
    verifyCredential: verifyError
      ? jest.fn().mockRejectedValue(verifyError)
      : jest.fn().mockResolvedValue(payload),
    findUserByGoogleEmail: jest.fn().mockResolvedValue(user),
  };
  return { deps, login: createGoogleLogin(deps) };
};

const body = (overrides = {}) => ({ academyId: "acad", credential: "x".repeat(1200), ...overrides });

const failsWith = async (promise, message) => {
  const err = await promise.then(
    () => null,
    (e) => e
  );
  expect(err).not.toBeNull();
  expect(err.isLoginFailure).toBe(true);
  expect(err.message).toBe(message);
};

describe("구글 로그인", () => {
  test("확인된 이메일이면 그 학원의 사용자로 로그인", async () => {
    const { login, deps } = setup();
    const { user, academyId } = await login(body());
    expect(academyId).toBe("acad");
    expect(user._id).toBe("u1");
    expect(deps.findUserByGoogleEmail).toHaveBeenCalledWith("acad", "t@school.kr");
  });

  test.each([[{ $ne: null }], [["acad"]], [""], [null], [7]])(
    "academyId=%p 는 ACADEMYID_INVALID, 학원·구글을 묻지 않는다",
    async (academyId) => {
      const { login, deps } = setup();
      await failsWith(login(body({ academyId })), "ACADEMYID_INVALID");
      expect(deps.findAcademy).not.toHaveBeenCalled();
      expect(deps.verifyCredential).not.toHaveBeenCalled();
    }
  );

  test.each([[{ a: 1 }], [""], ["x".repeat(9000)]])("credential=%p 형식이 틀리면 CREDENTIAL_INVALID", async (credential) => {
    const { login, deps } = setup();
    await failsWith(login(body({ credential })), "CREDENTIAL_INVALID");
    expect(deps.verifyCredential).not.toHaveBeenCalled();
  });

  test("학원 DB 연결이 없으면(constructor 같은 이름) 사용자 찾기까지 가지 않는다", async () => {
    const { login, deps } = setup({ hasDb: false });
    await failsWith(login(body({ academyId: "constructor" })), "ACADEMY_NOT_FOUND");
    expect(deps.findUserByGoogleEmail).not.toHaveBeenCalled();
  });

  test("꺼진 학원은 ACADEMY_INACTIVATED", async () => {
    const { login } = setup({ academy: { isActivated: false } });
    await failsWith(login(body()), "ACADEMY_INACTIVATED");
  });

  test("구글 토큰 확인이 실패하면 내부 메시지 없이 CREDENTIAL_INVALID", async () => {
    const { login } = setup({ verifyError: new Error("Wrong number of segments in token") });
    await failsWith(login(body()), "CREDENTIAL_INVALID");
  });

  test.each([
    [{ email: "t@school.kr" }],
    [{ email: "t@school.kr", email_verified: false }],
    [{ email: "t@school.kr", email_verified: "true" }],
    [{ email_verified: true }],
  ])("구글이 확인하지 않은 이메일(%p)은 CREDENTIAL_INVALID", async (payload) => {
    const { login, deps } = setup({ payload });
    await failsWith(login(body()), "CREDENTIAL_INVALID");
    expect(deps.findUserByGoogleEmail).not.toHaveBeenCalled();
  });

  test("없는 사용자·꺼진 계정", async () => {
    await failsWith(setup({ user: null }).login(body()), "USER_NOT_FOUND");
    await failsWith(setup({ user: { isActive: false } }).login(body()), "USER_INACTIVATED");
  });

  test("verifiedGoogleEmail", () => {
    expect(verifiedGoogleEmail({ email: "a@b.co", email_verified: true })).toBe("a@b.co");
    expect(verifiedGoogleEmail(null)).toBeNull();
  });
});
