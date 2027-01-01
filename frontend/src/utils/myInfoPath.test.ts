import { myInfoPath } from "./myInfoPath";

test("등록한 학기가 없으면 「내 정보」는 설정을 연다", () => {
  expect(myInfoPath("u1", { season: "t1" })).toBe("/search/u1");
  expect(myInfoPath("u1", undefined)).toBe("/settings");
});
