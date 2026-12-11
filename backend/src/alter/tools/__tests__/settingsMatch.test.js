import { matchSettings } from "../lib/settingsCatalog.js";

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
