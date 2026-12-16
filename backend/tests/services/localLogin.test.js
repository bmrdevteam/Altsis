import bcrypt from "bcrypt";
import { createLocalLogin } from "../../src/services/localLogin.js";

const HASH_ROUNDS = 4;

const setup = async ({
  academy = { academyId: "acad", isActivated: true },
  hasDb = true,
  user,
} = {}) => {
  const storedUser =
    user === undefined
      ? {
          _id: "u1",
          userId: "teacher01",
          isActive: true,
          password: await bcrypt.hash("Correct!pw1", HASH_ROUNDS),
        }
      : user;
  const deps = {
    findAcademy: jest.fn().mockResolvedValue(academy),
    hasAcademyDb: jest.fn().mockReturnValue(hasDb),
    findUserWithPassword: jest.fn().mockResolvedValue(storedUser),
  };
  return { deps, login: createLocalLogin(deps), storedUser };
};

const body = (overrides = {}) => ({
  academyId: "acad",
  userId: "teacher01",
  password: "Correct!pw1",
  ...overrides,
});

describe("로컬 로그인: 비밀번호가 맞을 때만 통과", () => {
  test("맞는 비밀번호면 사용자를 돌려주고 해시는 지운다", async () => {
    const { login } = await setup();
    const { user, academyId } = await login(body());
    expect(academyId).toBe("acad");
    expect(user.userId).toBe("teacher01");
    expect(user.password).toBeUndefined();
  });

  test("틀린 비밀번호는 PASSWORD_INCORRECT", async () => {
    const { login } = await setup();
    await expect(login(body({ password: "Wrong!pw1" }))).rejects.toThrow(
      "PASSWORD_INCORRECT"
    );
  });

  test.each([
    ["없음", undefined],
    ["null", null],
    ["빈 문자열", ""],
    ["숫자", 0],
    ["true", true],
    ["배열", []],
    ["객체", {}],
    ["연산자 객체", { $ne: null }],
  ])("비밀번호가 %s면 거절하고 DB를 보지 않는다", async (_label, password) => {
    const { login, deps } = await setup();
    await expect(login(body({ password }))).rejects.toThrow("PASSWORD_INVALID");
    expect(deps.findUserWithPassword).not.toHaveBeenCalled();
  });

  test.each([
    ["userId", { $ne: null }, "USERID_INVALID"],
    ["userId", { $regex: ".*" }, "USERID_INVALID"],
    ["userId", ["teacher01"], "USERID_INVALID"],
    ["academyId", { $ne: null }, "ACADEMYID_INVALID"],
    ["academyId", "", "ACADEMYID_INVALID"],
  ])("%s에 문자열이 아닌 값을 넣으면 쿼리 전에 막는다", async (field, value, message) => {
    const { login, deps } = await setup();
    await expect(login(body({ [field]: value }))).rejects.toThrow(message);
    expect(deps.findAcademy).not.toHaveBeenCalled();
    expect(deps.findUserWithPassword).not.toHaveBeenCalled();
  });

  test("저장된 비밀번호가 없는 계정(구글 전용)은 아무 비밀번호로도 못 들어간다", async () => {
    const { login } = await setup({
      user: { _id: "u2", userId: "google01", isActive: true },
    });
    await expect(login(body({ userId: "google01", password: "Anything!1" }))).rejects.toThrow(
      "PASSWORD_INCORRECT"
    );
  });

  test("비밀번호 확인이 예외를 던져도 통과하지 않는다", async () => {
    const { deps } = await setup();
    const login = createLocalLogin({
      ...deps,
      verify: jest.fn().mockRejectedValue(new Error("bcrypt failed")),
    });
    await expect(login(body())).rejects.toThrow("bcrypt failed");
  });

  test("비밀번호 확인이 true가 아닌 참값을 돌려줘도 통과하지 않는다", async () => {
    const { deps } = await setup();
    const login = createLocalLogin({
      ...deps,
      verify: jest.fn().mockResolvedValue(new Error("not a boolean")),
    });
    await expect(login(body())).rejects.toThrow("PASSWORD_INCORRECT");
  });

  test("아카데미가 없거나 DB 연결이 없으면 ACADEMY_NOT_FOUND", async () => {
    let { login } = await setup({ academy: null });
    await expect(login(body())).rejects.toThrow("ACADEMY_NOT_FOUND");
    ({ login } = await setup({ hasDb: false }));
    await expect(login(body())).rejects.toThrow("ACADEMY_NOT_FOUND");
  });

  test("비활성 아카데미는 ACADEMY_INACTIVATED", async () => {
    const { login } = await setup({ academy: { isActivated: false } });
    await expect(login(body())).rejects.toThrow("ACADEMY_INACTIVATED");
  });

  test("없는 사용자는 USER_NOT_FOUND", async () => {
    const { login } = await setup({ user: null });
    await expect(login(body())).rejects.toThrow("USER_NOT_FOUND");
  });

  test("비활성 계정은 비밀번호가 맞을 때만 USER_INACTIVATED를 알려 준다", async () => {
    const hash = await bcrypt.hash("Correct!pw1", HASH_ROUNDS);
    const { login } = await setup({
      user: { _id: "u3", userId: "teacher01", isActive: false, password: hash },
    });
    await expect(login(body({ password: "Wrong!pw1" }))).rejects.toThrow(
      "PASSWORD_INCORRECT"
    );
    await expect(login(body())).rejects.toThrow("USER_INACTIVATED");
  });

  test("로그인 실패 오류에는 표시가 붙는다(전략이 내부 오류와 구분)", async () => {
    const { login } = await setup();
    await expect(login(body({ password: "Wrong!pw1" }))).rejects.toMatchObject({
      isLoginFailure: true,
    });
  });
});
