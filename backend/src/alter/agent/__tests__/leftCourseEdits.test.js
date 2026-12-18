import { withLeftOut } from "../leftSteps.js";

test("한 호출에 함께 왔지만 카드에 없는 수업 칸을 답에 밝힌다(#1968)", () => {
  const writeTurn = { items: [{ target: "c1:time" }], leftOut: [{ target: "c1:limit", text: "수강정원 15명" }] };
  const result = withLeftOut({ confirmation: { id: "x" }, text: "카드를 확인해 주세요." }, { ctx: {}, input: { message: "" }, writeTurn });
  expect(result.text).toContain("확인 카드에 들어 있지 않은 것: 수강정원 15명.");
  writeTurn.items.push({ target: "c1:limit" });
  const later = withLeftOut({ confirmation: { id: "x" }, text: "카드를 확인해 주세요." }, { ctx: {}, input: { message: "" }, writeTurn });
  expect(later.text).toBe("카드를 확인해 주세요.");
});
