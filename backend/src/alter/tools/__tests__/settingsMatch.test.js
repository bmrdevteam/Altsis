import { matchSettings, parseShownCategories, showCategories } from "../lib/settingsCatalog.js";

const ids = (text) => matchSettings(text).map((s) => s.id);

describe("설정 찾기는 이름 대신 쓰는 말로도 찾는다", () => {
  it("주말·요일 말로 표시 요일을 찾는다", () => {
    expect(ids("주말 안 보이게")).toContain("calendar.visibleDays");
    expect(ids("토요일 일요일 빼고")).toContain("calendar.visibleDays");
  });

  it("'몇 시부터 보이게'로 처음 보이는 시각을 찾는다", () => {
    expect(ids("아침 8시부터 보이게")).toContain("calendar.referenceTime");
  });

  it("두 가지를 한 문장에 말하면 둘 다 찾는다", () => {
    const found = ids("일정 화면에서 주말은 안 보이게 하고, 아침 8시부터 보이게 바꿔 줘");
    expect(found).toEqual(expect.arrayContaining(["calendar.visibleDays", "calendar.referenceTime"]));
  });
});

describe("일정 화면의 캘린더 종류도 설정으로 찾고 바꾼다(#770)", () => {
  it("'수업 일정만 보이게 필터'로 캘린더 종류 설정을 찾는다", () => {
    expect(ids("이번 주 캘린더에서 수업 일정만 보이게 필터를 바꿔줘")).toContain("calendar.shownCategories");
    expect(ids("주말 안 보이게")).not.toContain("calendar.shownCategories");
  });

  it("말을 보일 종류 목록으로 바꾼다", () => {
    expect(parseShownCategories("수업만").value).toEqual(["enrollments", "mentorings"]);
    expect(parseShownCategories("수강,담당").value).toEqual(["enrollments", "mentorings"]);
    expect(parseShownCategories("메모 빼고").value).toEqual(["schoolCalendar", "personalCalendar", "enrollments", "mentorings"]);
    expect(parseShownCategories("모두").value).toHaveLength(5);
    expect(parseShownCategories("개인 캘린더 숨기기").value).not.toContain("personalCalendar");
    expect(parseShownCategories("아무거나").error).toBeTruthy();
    expect(showCategories(["enrollments", "mentorings"])).toBe("수강 수업, 담당 수업만 보임(숨김: 학교 캘린더, 개인 캘린더, 메모)");
  });
});
