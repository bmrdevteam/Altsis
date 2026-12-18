import { readPostPermission } from "./postPermission";

describe("readPostPermission", () => {
  test("permissionRead가 있으면 그대로 쓴다", () => {
    const permissionRead = {
      groups: { manager: true, teacher: false, student: false },
      users: [],
    };
    expect(readPostPermission({ permissionRead } as any)).toEqual({
      useSpecific: true,
      permissionRead,
    });
  });

  test("예전 targetAudience를 바꿔 쓴다", () => {
    expect(
      readPostPermission({ targetAudience: { type: "teacher" } } as any)
    ).toEqual({
      useSpecific: true,
      permissionRead: {
        groups: { manager: false, teacher: true, student: false },
        users: [],
      },
    });
    expect(
      readPostPermission({
        targetAudience: {
          type: "custom",
          users: [{ user: "u1", userId: "id1", userName: "가", extra: 1 }],
        },
      } as any).permissionRead.users
    ).toEqual([{ user: "u1", userId: "id1", userName: "가" }]);
  });

  test("둘 다 없거나 전체면 특정 대상이 아니다", () => {
    expect(readPostPermission({} as any).useSpecific).toBe(false);
    expect(
      readPostPermission({ targetAudience: { type: "all" } } as any).useSpecific
    ).toBe(false);
  });
});
