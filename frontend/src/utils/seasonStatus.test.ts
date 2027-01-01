import { seasonStatus } from "./seasonStatus";

test("등록이 없는 것과 학기를 읽는 중을 가른다", () => {
  expect(seasonStatus(undefined, undefined)).toBe("none");
  expect(seasonStatus({ season: "t1" }, undefined)).toBe("loading");
  expect(seasonStatus({ season: "t2" }, { _id: "t1" })).toBe("loading"); // 학기를 바꾸는 동안 남은 전 학기
  expect(seasonStatus({ season: "t1" }, { _id: "t1" })).toBe("ready");
});
