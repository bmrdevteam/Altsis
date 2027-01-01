import { typeGroupsFor } from "./notificationSettingGroups";

test("학부모 전용 계정에는 수업 알림 묶음이 없고, 나머지는 같다", () => {
  const ids = (user?: { isParent?: boolean }) => typeGroupsFor(user).map(({ id }) => id);
  expect(ids({})).toEqual(["class", "schedule", "board", "altForm", "chat"]);
  expect(ids({ isParent: true })).toEqual(["schedule", "board", "altForm", "chat"]);
});
