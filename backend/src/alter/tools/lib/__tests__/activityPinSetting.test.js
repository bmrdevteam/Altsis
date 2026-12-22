import { getSetting, matchSettings } from "../settingsCatalog.js";

// 2026-12-19 피클 #1970: 활동 카드의 「상단에 고정」을 Alter가 없는 기능이라 했다.
describe("활동 상단에 고정(내 활동 목록)", () => {
  const setting = getSetting("activity.pinned");

  test("「상단에 고정」이라는 말로 찾고, 켜기·끄기로 받는다", () => {
    expect(matchSettings("64R 간식 신청 활동을 상단에 고정").map((s) => s.id)).toContain("activity.pinned");
    expect(setting.parse("켜기")).toEqual({ value: true });
  });

  test("활동을 고칠 권한이 없어도 공개 활동이면 고정할 수 있고, 남의 비공개 활동은 아니다", () => {
    const user = { _id: "u1" };
    expect(setting.canUse({ isDraft: false, creator: "u9" }, {}, user)).toBe(true);
    expect(setting.canUse({ isDraft: true, creator: "u1" }, {}, user)).toBe(true);
    expect(setting.canUse({ isDraft: true, creator: "u9" }, {}, user)).toBe(false);
  });

  test("고정은 내 즐겨찾기 한 줄을 넣고, 풀기는 지운다", async () => {
    const calls = [];
    const AltFormFavorite = {
      exists: async () => null,
      updateOne: async (...args) => calls.push(["up", ...args]),
      deleteOne: async (...args) => calls.push(["del", ...args]),
    };
    const ctx = { academyId: "a", user: { _id: "u1" }, deps: { AltFormFavorite } };
    const t = { form: { _id: "f1", school: "s1" }, board: { _id: "b1" } };
    expect(await setting.read(ctx, t)).toBe(false);
    await setting.apply(ctx, t, true);
    await setting.apply(ctx, t, false);
    expect(calls[0]).toEqual(["up", { user: "u1", form: "f1" }, { $setOnInsert: { user: "u1", form: "f1", board: "b1", school: "s1" } }, { upsert: true }]);
    expect(calls[1]).toEqual(["del", { user: "u1", form: "f1" }]);
  });
});
