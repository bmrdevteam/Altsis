import { changePassword } from "../../src/services/passwordChange.js";

const ME = "65f000000000000000000001";
const OTHER = "65f000000000000000000002";

const actor = (id = ME, auth = "member") => ({ _id: { toString: () => id }, auth });

const storedUser = (overrides = {}) => ({
  _id: ME,
  password: "$2b$hash",
  authVersion: 0,
  save: jest.fn().mockResolvedValue(undefined),
  ...overrides,
});

const run = ({ by = actor(), target = ME, body, user = storedUser(), verify, endConnections = jest.fn() } = {}) =>
  changePassword({
    actor: by,
    targetId: target,
    body,
    findUserWithPassword: jest.fn().mockResolvedValue(user),
    endConnections,
    verify: verify || jest.fn().mockResolvedValue(true),
  });

describe("비밀번호 바꾸기", () => {
  test("본인: 현재 비밀번호가 맞으면 바꾸고 인증 버전을 올린다", async () => {
    const user = storedUser();
    const verify = jest.fn().mockResolvedValue(true);
    const result = await run({ body: { password: "New!pass12", currentPassword: "Old!pass12" }, user, verify });
    expect(result).toMatchObject({ ok: true, isSelf: true });
    expect(verify).toHaveBeenCalledWith("Old!pass12", "$2b$hash");
    expect(user.authVersion).toBe(1);
    expect(user.save).toHaveBeenCalled();
    expect(user.password).toBeUndefined();
  });

  test("바꾸면 AI 앱 연결을 끊고, 거절되면 끊지 않는다", async () => {
    const user = storedUser();
    const endConnections = jest.fn();
    await run({ body: { password: "New!pass12" }, user, endConnections });
    expect(endConnections).not.toHaveBeenCalled();
    await run({ body: { password: "New!pass12", currentPassword: "Old!pass12" }, user, endConnections });
    expect(endConnections).toHaveBeenCalledWith(user);
  });

  test("본인: 현재 비밀번호가 없으면 400 CURRENTPASSWORD_REQUIRED, 저장하지 않는다", async () => {
    const user = storedUser();
    const result = await run({ body: { password: "New!pass12" }, user });
    expect(result).toEqual({ ok: false, status: 400, message: "CURRENTPASSWORD_REQUIRED" });
    expect(user.save).not.toHaveBeenCalled();
  });

  test.each([[{ $ne: null }], [["Old!pass12"]], [12345678]])(
    "본인: 현재 비밀번호가 글자가 아니면(%p) 확인하지 않고 거부",
    async (currentPassword) => {
      const verify = jest.fn();
      const result = await run({ body: { password: "New!pass12", currentPassword }, verify });
      expect(result.ok).toBe(false);
      expect(verify).not.toHaveBeenCalled();
    }
  );

  test("본인: 현재 비밀번호가 틀리면 PASSWORD_INCORRECT", async () => {
    const user = storedUser();
    const result = await run({
      body: { password: "New!pass12", currentPassword: "Wrong!pw12" },
      user,
      verify: jest.fn().mockResolvedValue(false),
    });
    expect(result).toEqual({ ok: false, status: 400, message: "PASSWORD_INCORRECT" });
    expect(user.save).not.toHaveBeenCalled();
  });

  test("본인: 비밀번호가 없는 계정(구글 로그인만)은 처음 정하는 것이라 묻지 않는다", async () => {
    const user = storedUser({ password: undefined });
    const result = await run({ body: { password: "New!pass12" }, user });
    expect(result.ok).toBe(true);
  });

  test("관리자가 다른 사람의 비밀번호를 정해 주면 현재 비밀번호를 묻지 않고, 그 사람의 세션은 끊긴다", async () => {
    const user = storedUser({ _id: OTHER, authVersion: 3 });
    const verify = jest.fn();
    const result = await run({ by: actor(ME, "admin"), target: OTHER, body: { password: "New!pass12" }, user, verify });
    expect(result).toMatchObject({ ok: true, isSelf: false });
    expect(verify).not.toHaveBeenCalled();
    expect(user.authVersion).toBe(4);
  });

  test("관리자도 본인 비밀번호는 현재 비밀번호를 확인한다", async () => {
    const result = await run({ by: actor(ME, "admin"), body: { password: "New!pass12" } });
    expect(result.message).toBe("CURRENTPASSWORD_REQUIRED");
  });

  test("관리자가 아니면 다른 사람 비밀번호는 403", async () => {
    const result = await run({ target: OTHER, body: { password: "New!pass12" } });
    expect(result).toEqual({ ok: false, status: 403, message: "PERMISSION_DENIED" });
  });

  test.each([[undefined, "PASSWORD_REQUIRED"], [["New!pass12"], "PASSWORD_INVALID"], ["short", "PASSWORD_INVALID"]])(
    "새 비밀번호 %p → %s",
    async (password, message) => {
      const result = await run({ body: { password, currentPassword: "Old!pass12" } });
      expect(result).toMatchObject({ ok: false, status: 400, message });
    }
  );

  test("없는 사용자는 404", async () => {
    const result = await run({ by: actor(ME, "admin"), target: OTHER, body: { password: "New!pass12" }, user: null });
    expect(result).toEqual({ ok: false, status: 404, message: "USER_NOT_FOUND" });
  });
});
