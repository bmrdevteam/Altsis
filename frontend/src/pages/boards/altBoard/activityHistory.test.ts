import {
  ACTIVITY_HISTORY_STATE,
  cameFromActivityList,
  getActivityBackNav,
  getActivityOpenNav,
  isActivityListUrl,
  removeHiddenActivityParams,
  ACTIVITY_PARAMS,
  removeParams,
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

  describe("removeHiddenActivityParams", () => {
    const hidden = new Set(["app1"]);
    it("숨은 양식을 가리키면 form·mode·row를 지우고 true", () => {
      const p = new URLSearchParams("form=app1&mode=respond&row=r1");
      expect(removeHiddenActivityParams(p, hidden)).toBe(true);
      expect(p.toString()).toBe("");
    });
    it("숨은 시트를 가리키면 sheet·row·edit를 지우고 true", () => {
      const p = new URLSearchParams("sheet=app1&row=r1&edit=1");
      expect(removeHiddenActivityParams(p, hidden)).toBe(true);
      expect(p.toString()).toBe("");
    });
    it("보이는 양식이나 목록이면 그대로 두고 false", () => {
      const p = new URLSearchParams("form=form1&mode=respond");
      expect(removeHiddenActivityParams(p, hidden)).toBe(false);
      expect(p.toString()).toBe("form=form1&mode=respond");
      expect(removeHiddenActivityParams(new URLSearchParams(""), hidden)).toBe(
        false
      );
    });
  });
});

describe("removeParams (#2574)", () => {
  test("있는 파라미터만 지우고, 지운 것이 있을 때만 true", () => {
    const params = new URLSearchParams("form=f1&mode=respond&mKind=pdf");
    expect(removeParams(params, ACTIVITY_PARAMS)).toBe(true);
    expect(params.toString()).toBe("mKind=pdf");
    expect(removeParams(params, ACTIVITY_PARAMS)).toBe(false);
    expect(params.toString()).toBe("mKind=pdf");
  });
});
