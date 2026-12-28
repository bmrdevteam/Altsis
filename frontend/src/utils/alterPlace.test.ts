import { alterPlaceOf } from "./alterPlace";

describe("alterPlaceOf", () => {
  const open = { _id: "s1", aiRoleWithoutSeason: "member" };

  test("학기가 있으면 학기다", () => {
    expect(alterPlaceOf({ school: open, season: { _id: "season1" }, registration: { season: "season1" } })).toBe("season1");
  });

  test("등록은 있는데 학기를 아직 못 읽었으면 학교로 열지 않는다", () => {
    expect(alterPlaceOf({ school: open, registration: { season: "season1" } })).toBe("");
  });

  test("등록된 학기가 없으면 서버가 열어 준 학교만", () => {
    expect(alterPlaceOf({ school: open })).toBe("school-s1");
    expect(alterPlaceOf({ school: { _id: "s1", aiRoleWithoutSeason: "" } })).toBe("");
    expect(alterPlaceOf({ school: { _id: "s1" } })).toBe("");
    expect(alterPlaceOf({})).toBe("");
  });
});
