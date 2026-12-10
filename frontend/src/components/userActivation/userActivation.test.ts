import {
  applyActiveState,
  countUsersByActive,
  describeActivationResult,
  filterUsersByActive,
  isSelectableUser,
  isUserActive,
  selectableUsers,
  withActiveStatus,
} from "./userActivation";

const users = [
  { _id: "a" },
  { _id: "b", isActive: true },
  { _id: "c", isActive: false },
];

describe("userActivation helpers", () => {
  test("legacy users without the flag count as active", () => {
    expect(isUserActive({})).toBe(true);
    expect(isUserActive({ isActive: false })).toBe(false);
    expect(isUserActive(undefined)).toBe(true);
  });

  test("filterUsersByActive", () => {
    expect(filterUsersByActive(users, "all")).toHaveLength(3);
    expect(filterUsersByActive(users, "active").map((u) => u._id)).toEqual([
      "a",
      "b",
    ]);
    expect(filterUsersByActive(users, "inactive").map((u) => u._id)).toEqual([
      "c",
    ]);
  });

  test("countUsersByActive", () => {
    expect(countUsersByActive(users)).toEqual({ active: 2, inactive: 1 });
  });

  test("applyActiveState only touches updated users", () => {
    const next = applyActiveState(users, ["a"], false);
    expect(next[0].isActive).toBe(false);
    expect(next[1]).toBe(users[1]);
    expect(applyActiveState(next, ["a", "c"], true).every(isUserActive)).toBe(true);
  });

  test("withActiveStatus", () => {
    expect(withActiveStatus(users[2]).activeStatus).toBe("inactive");
    expect(withActiveStatus(users[0]).activeStatus).toBe("active");
  });

  test("describeActivationResult explains skipped accounts", () => {
    expect(
      describeActivationResult(false, 3, [
        { _id: "x", reason: "SELF" },
        { _id: "y", reason: "OWNER" },
      ])
    ).toBe(
      "3명을 비활성화했습니다.\n본인 계정 1명은 바꾸지 않았습니다.\n소유자 계정 1명은 바꾸지 않았습니다."
    );
    expect(describeActivationResult(true, 0, [])).toBe(
      "활성화할 사용자가 없습니다. (이미 활성화된 상태일 수 있습니다)"
    );
  });
});

describe("selectable users for class/board pickers", () => {
  const regs = [
    { user: "s1", userActive: true },
    { user: "s2", userActive: false },
    { user: "s3" },
  ];

  test("isSelectableUser covers users and registrations", () => {
    expect(isSelectableUser({ isActive: false })).toBe(false);
    expect(isSelectableUser({ userActive: false })).toBe(false);
    expect(isSelectableUser({})).toBe(true);
  });

  test("hides inactive accounts", () => {
    expect(selectableUsers(regs, (r) => r.user).map((r) => r.user)).toEqual([
      "s1",
      "s3",
    ]);
  });

  test("keeps inactive accounts that are already selected", () => {
    expect(
      selectableUsers(regs, (r) => r.user, ["s2"]).map((r) => r.user)
    ).toEqual(["s1", "s2", "s3"]);
  });
});
