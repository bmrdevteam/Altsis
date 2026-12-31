/** 활동마다 정하는 AI 사용 범위(utils/formAiUse.js)를 저장할 모양으로 다듬는다. */
import { aiUseOf, isAiForbidden } from "../../src/utils/formAiUse.js";

test.each([
  ["정하지 않음", undefined, undefined],
  ["지우기", null, undefined],
  ["모르는 단계", { level: "all" }, undefined],
  ["허용이면 일부의 값은 버린다", { level: "free", can: ["ideas"], own: "글" }, { level: "free" }],
  ["일부는 정해 둔 곳만, 정해 둔 차례로", { level: "part", can: ["translate", "ideas", "homework"], own: " 느낀 점 " }, { level: "part", can: ["ideas", "translate"], own: "느낀 점" }],
  ["일부인데 고른 곳이 없음", { level: "part", can: "ideas" }, { level: "part", can: [], own: "" }],
])("%s", (_name, raw, clean) => {
  expect(aiUseOf(raw)).toEqual(clean);
});

test("스스로 하는 곳은 200자까지 둔다", () => {
  expect(aiUseOf({ level: "part", own: "가".repeat(300) }).own).toHaveLength(200);
});

test("불허로 정한 활동만 학생의 AI를 닫는다", () => {
  expect(isAiForbidden({ settings: { aiUse: { level: "none" } } })).toBe(true);
  expect(isAiForbidden({ settings: { aiUse: { level: "part" } } })).toBe(false);
  expect(isAiForbidden({ settings: {} })).toBe(false);
});
