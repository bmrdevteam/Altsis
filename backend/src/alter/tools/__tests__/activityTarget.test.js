import copyActivity from "../defs/copyActivity.tool.js";
import { isPointingTarget, pointedActivity } from "../lib/activityTarget.js";

const NEW_ID = "a".repeat(24);
const SCREEN_ID = "c".repeat(24);
const newest = async () => ({ _id: NEW_ID, title: "[피클 시험] 14R 활동", createdAt: new Date("2026-12-15T19:51:00Z") });
const ctx = (extra = {}) => ({ user: { _id: "u1" }, academyId: "acad", school: { _id: "s1" }, pageContext: {}, ...extra, deps: { newestMyActivity: newest, ...(extra.deps || {}) } });

describe("#1317 이름 없이 가리킨 활동", () => {
  test("가리키는 말만 있으면 이름이 아니다. 이름이 섞이면 이름으로 찾는다", () => {
    for (const text of ["", "방금 만든 활동", "지금 열어 둔 이 활동", "이 활동을", "최근에 만든 퀴즈"]) expect(isPointingTarget(text)).toBe(true);
    for (const text of ["광합성 퀴즈", "이번 주 설문", "[피클 시험] 14R 활동"]) expect(isPointingTarget(text)).toBe(false);
  });

  test("화면에 연 활동이 먼저, 없으면 「방금·최근」일 때 내가 가장 최근에 만든 활동", async () => {
    expect(await pointedActivity(ctx({ pageContext: { formId: SCREEN_ID } }), "지금 열어 둔 이 활동")).toEqual({ text: SCREEN_ID, note: "지금 연 화면의 활동입니다." });
    const recent = await pointedActivity(ctx(), "방금 만든 활동");
    expect(recent.text).toBe(NEW_ID);
    expect(recent.note).toMatch(/내가 가장 최근에 만든 활동 「\[피클 시험\] 14R 활동」입니다\(2026년 12월 16일 \(수\) 04:51 만듦\)/);
    // target을 비웠어도 사용자 말이 「방금 만든」이면 같다.
    expect((await pointedActivity(ctx({ userMessage: "방금 만든 활동을 공개로 바꿔 줘." }), "")).text).toBe(NEW_ID);
    // 「이 활동」인데 화면에 활동이 없으면 아무 활동이나 이름으로 맞추지 않는다.
    expect(await pointedActivity(ctx(), "이 활동")).toEqual({ text: "" });
    expect(await pointedActivity(ctx(), "광합성")).toEqual({ text: "광합성" });
  });

  test("활동 도구는 가리킨 활동을 id로 찾고 어느 활동으로 정했는지 알린다", async () => {
    const seen = [];
    const form = { _id: NEW_ID, title: "[피클 시험] 14R 활동", board: "b".repeat(24), isDraft: true, updatedAt: new Date("2026-12-15T19:51:00Z") };
    const findEditableActivities = async (_ctx, text) => (seen.push(text), text === NEW_ID ? [{ form, board: { _id: "b".repeat(24), name: "14R 활동 보드" }, pick: "14R 활동 보드/[피클 시험] 14R 활동", state: "비공개" }] : []);
    const plan = await copyActivity.propose(ctx({ deps: { findEditableActivities } }), { activity: "방금 만든 활동" });
    expect(seen).toEqual([NEW_ID]);
    expect(plan.input).toEqual({ activity: NEW_ID });
    const none = await copyActivity.propose(ctx({ deps: { findEditableActivities } }), { activity: "이 활동" });
    expect(none.summary).toMatch(/활동 이름이 필요합니다/);
  });
});

describe("이번 턴 카드가 지을 이름(#1222 45R)", () => {
  const writeTurn = { items: [{ toolName: "copy_activity", title: "활동 복제", input: { activity: "a".repeat(24), name: "[Muse 시험] 14시 복사본" } }] };
  test("복사본 이름은 화면의 원본으로 대신 고르지 않고 까닭을 준다", async () => {
    const out = await pointedActivity({ writeTurn, pageContext: { pageType: "activity", formId: "b".repeat(24) } }, "'[Muse 시험] 14시 복사본'");
    expect(out.text).toBe("");
    expect(out.error).toContain("눌러야 생기는 이름");
  });
  test("원본 이름이나 카드 없는 턴은 그대로 둔다", async () => {
    expect((await pointedActivity({ writeTurn }, "[Muse 시험] 원본")).text).toBe("[Muse 시험] 원본");
    expect((await pointedActivity({}, "[Muse 시험] 14시 복사본")).text).toBe("[Muse 시험] 14시 복사본");
  });
});
