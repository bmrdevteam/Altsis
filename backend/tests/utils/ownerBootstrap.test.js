import {
  OWNER_INPUT_RULES,
  buildOwnerDoc,
  buildRootAcademyDoc,
  parseOwnerArgs,
  planOwnerAction,
  validateOwnerInput,
} from "../../src/utils/ownerBootstrap.js";

describe("validateOwnerInput", () => {
  const ok = { userId: "admin01", userName: "관리자", password: "Passw0rd!" };

  test("앱 회원 규칙을 통과하면 오류가 없다", () => {
    expect(validateOwnerInput(ok)).toEqual([]);
  });

  test("특수문자 없는 비밀번호는 거절한다", () => {
    expect(validateOwnerInput({ ...ok, password: "password1" })).toEqual([
      OWNER_INPUT_RULES.password,
    ]);
  });

  test("짧은 아이디와 공백 이름을 모두 알려 준다", () => {
    expect(validateOwnerInput({ ...ok, userId: "ab", userName: "관 리" })).toEqual([
      OWNER_INPUT_RULES.userId,
      OWNER_INPUT_RULES.userName,
    ]);
  });

  test("비밀번호만 바꿀 때는 이름을 묻지 않는다", () => {
    expect(
      validateOwnerInput({ ...ok, userName: "" }, { requireUserName: false })
    ).toEqual([]);
  });
});

describe("문서 모양", () => {
  const now = new Date("2026-01-01T00:00:00Z");

  test("root 아카데미는 root DB를 그대로 쓴다", () => {
    expect(buildRootAcademyDoc(now)).toMatchObject({
      academyId: "root",
      dbName: "root",
      isActivated: true,
    });
  });

  test("소유자 문서에는 해시만 들어간다", () => {
    const doc = buildOwnerDoc(
      { userId: "admin01", userName: "관리자", passwordHash: "$2b$10$hash" },
      now
    );
    expect(doc).toMatchObject({
      auth: "owner",
      userId: "admin01",
      password: "$2b$10$hash",
      academyId: "root",
      isActive: true,
    });
  });
});

describe("planOwnerAction", () => {
  test("없으면 만든다", () => {
    expect(planOwnerAction({ existingUser: null, resetPassword: false })).toEqual({
      action: "create",
    });
  });

  test("없는 계정의 비밀번호 재설정은 거절한다", () => {
    expect(
      planOwnerAction({ existingUser: null, resetPassword: true }).action
    ).toBe("refuse");
  });

  test("있는 소유자는 --reset-password 없이는 건드리지 않는다", () => {
    expect(
      planOwnerAction({ existingUser: { auth: "owner" }, resetPassword: false })
        .action
    ).toBe("refuse");
    expect(
      planOwnerAction({ existingUser: { auth: "owner" }, resetPassword: true })
    ).toEqual({ action: "resetPassword" });
  });

  test("소유자가 아닌 같은 아이디는 승격하지 않는다", () => {
    expect(
      planOwnerAction({ existingUser: { auth: "admin" }, resetPassword: true })
        .action
    ).toBe("refuse");
  });
});

describe("parseOwnerArgs", () => {
  test("공백·등호 형식 모두 읽는다", () => {
    expect(parseOwnerArgs(["--id", "admin01", "--name=관리자"])).toMatchObject({
      userId: "admin01",
      userName: "관리자",
      resetPassword: false,
    });
    expect(parseOwnerArgs(["--id=admin01", "--reset-password"])).toMatchObject({
      userId: "admin01",
      resetPassword: true,
    });
  });

  test("비밀번호 인자 같은 모르는 옵션은 거절한다", () => {
    expect(() => parseOwnerArgs(["--password", "x"])).toThrow("알 수 없는 옵션");
  });
});
