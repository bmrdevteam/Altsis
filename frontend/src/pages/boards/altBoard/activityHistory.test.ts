import {
  ACTIVITY_HISTORY_STATE,
  cameFromActivityList,
  getActivityBackNav,
  getActivityOpenNav,
  isActivityListUrl,
} from "./activityHistory";

describe("activityHistory", () => {
  describe("cameFromActivityList", () => {
    it("표시가 있을 때만 true", () => {
      expect(cameFromActivityList({ fromActivityList: true })).toBe(true);
      expect(cameFromActivityList({ fromActivityList: "true" })).toBe(false);
      expect(cameFromActivityList({})).toBe(false);
      expect(cameFromActivityList(null)).toBe(false);
      expect(cameFromActivityList(undefined)).toBe(false);
      expect(cameFromActivityList("fromActivityList")).toBe(false);
    });
  });

  describe("isActivityListUrl", () => {
    it("form·sheet 파라미터가 없으면 목록", () => {
      expect(isActivityListUrl(new URLSearchParams(""))).toBe(true);
      expect(isActivityListUrl(new URLSearchParams("approval=1"))).toBe(true);
    });
    it("form 또는 sheet가 있으면 상세 화면", () => {
      expect(
        isActivityListUrl(new URLSearchParams("form=a&mode=respond"))
      ).toBe(false);
      expect(isActivityListUrl(new URLSearchParams("sheet=a"))).toBe(false);
    });
  });

  describe("getActivityOpenNav", () => {
    it("목록에서 열면 기록을 쌓고 표시를 단다", () => {
      expect(getActivityOpenNav(true, null)).toEqual({
        replace: false,
        state: ACTIVITY_HISTORY_STATE,
      });
    });
    it("상세 화면 안에서는 바꿔 끼우고 표시를 넘긴다", () => {
      expect(getActivityOpenNav(false, { fromActivityList: true })).toEqual({
        replace: true,
        state: ACTIVITY_HISTORY_STATE,
      });
    });
    it("딥링크로 들어온 상세 화면에서는 표시 없이 바꿔 끼운다", () => {
      expect(getActivityOpenNav(false, null)).toEqual({
        replace: true,
        state: undefined,
      });
    });
  });

  describe("getActivityBackNav", () => {
    it("목록에서 들어왔으면 기록을 되돌린다", () => {
      expect(getActivityBackNav({ fromActivityList: true })).toBe("pop");
    });
    it("딥링크면 목록 주소로 바꿔 끼운다", () => {
      expect(getActivityBackNav(null)).toBe("replace");
      expect(getActivityBackNav(undefined)).toBe("replace");
    });
  });
});
