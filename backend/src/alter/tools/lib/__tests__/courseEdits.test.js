import { leftOutEdits, otherEdits, otherEditsNote } from "../courseEdits.js";

describe("manage_course 한 호출에 함께 온 다른 칸(#1968)", () => {
  const data = { course: "61R 수업", action: "time", periods: ["수 4교시"], limit: 15 };

  test("action 말고 값이 온 칸을 찾는다", () => {
    expect(otherEdits(data)).toEqual(["limit"]);
    expect(otherEdits({ action: "limit", limit: 15 })).toEqual([]);
    expect(otherEdits({ action: "invite", students: ["가"], limit: 3 })).toEqual([]);
    expect(otherEdits({ action: "classroom", classroom: "과학실", periods: [] })).toEqual([]);
  });

  test("모델에게 그 칸으로 한 번 더 부르라고 알리고, 카드에 없는 칸을 남긴다", () => {
    const ctx = { writeTurn: { items: [{ toolName: "manage_course", target: "c1:time" }] } };
    const note = otherEditsNote(ctx, data, "c1");
    expect(note).toContain("이 카드는 한 칸(수업 시간)만 바꿉니다");
    expect(note).toContain("action limit(limit)");
    expect(leftOutEdits(ctx.writeTurn)).toEqual(["수강정원 15명"]);
  });

  test("모델이 그 칸으로 다시 부르면 답에 밝히지 않는다", () => {
    const ctx = { writeTurn: { items: [{ target: "c1:time" }] } };
    otherEditsNote(ctx, data, "c1");
    ctx.writeTurn.items.push({ target: "c1:limit" });
    expect(leftOutEdits(ctx.writeTurn)).toEqual([]);
    expect(otherEditsNote({}, { action: "limit", limit: 3 }, "c1")).toBe("");
  });
});
