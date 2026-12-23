import { postTargetCheck } from "./postPermission";

// #2668: 「대상」은 서버(validatePostPermission)가 받는 사람만 고르게 한다.
const groups = { manager: false, teacher: false, student: false };

test("기본 보드는 누구나, 그 밖에는 만든 사람·멤버·작성자·보드 역할", () => {
  expect(postTargetCheck({ isDefault: true } as any)({ userId: "x" })).toBe(true);
  const can = postTargetCheck({ isDefault: false, creatorId: "maker", members: { groups, users: [{ user: "o1", userId: "m1", userName: "멤버" }] }, writers: { groups, users: [{ user: "o2", userId: "w1", userName: "작성자" }] }, altBoardRole: { o9: "respondent" } } as any);
  expect(["maker", "m1", "w1"].map((userId) => can({ userId }))).toEqual([true, true, true]);
  expect(can({ _id: "o9", userId: "r1" })).toBe(true);
  expect(can({ _id: "o5", userId: "outsider" })).toBe(false);
});

test("예전 보드(members 없음)는 permissionRead·permissionWrite의 허용 예외", () => {
  const can = postTargetCheck({ isDefault: false, permissionRead: { ...groups, exceptions: [{ user: "o1", userId: "old", userName: "", isAllowed: true }, { user: "o2", userId: "no", userName: "", isAllowed: false }] } } as any);
  expect(can({ userId: "old" })).toBe(true);
  expect(can({ userId: "no" })).toBe(false);
});
