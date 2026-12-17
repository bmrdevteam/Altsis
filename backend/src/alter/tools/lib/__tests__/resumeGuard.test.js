import { coveredByHome, noteSame, readStepRefusal, madeByHome } from "../resumeGuard.js";

// #1176 #1177: 남은 단계를 이어 하는 턴은 보여 주기 단계에서 저장하지 않고, 앞 카드가 한 저장을 다시 하지 않는다.
const resumeTurn = (extra = {}) => ({ writeTurn: { issued: false, planRef: { cardId: "c1", n: 1 }, ...extra } });

describe("이어 하는 턴의 쓰기 지킴", () => {
  test("보여 주기(읽기) 단계에서만 저장 도구를 돌려보낸다", () => {
    expect(readStepRefusal(resumeTurn({ stepKind: "read" }))).toMatchObject({ error: "READ_STEP", readOnly: true });
    expect(readStepRefusal(resumeTurn({ stepKind: "write" }))).toBeNull();
    // 이어 하는 턴이 아니면 막지 않는다.
    expect(readStepRefusal({ writeTurn: { issued: false, stepKind: "read" } })).toBeNull();
    expect(readStepRefusal({})).toBeNull();
  });

  test("앞 카드와 도구·입력이 같으면(키 순서 무관) 이미 된 것으로 적는다", () => {
    const home = [{ toolName: "write_post", input: { action: "edit", board: "b1", post: "p1", append: "추가 줄" } }];
    const ctx = resumeTurn({ homeItems: home });
    expect(coveredByHome(ctx, { toolName: "write_post", input: { post: "p1", append: "추가 줄", board: "b1", action: "edit" } })).toMatchObject({ readOnly: true });
    expect(ctx.writeTurn.same).toBe(true);
    const other = resumeTurn({ homeItems: home });
    expect(coveredByHome(other, { toolName: "write_post", input: { action: "publish", board: "b1", post: "p1" } })).toBeNull();
    expect(other.writeTurn.same).toBeUndefined();
    expect(coveredByHome({ writeTurn: { homeItems: home } }, { toolName: "write_post", input: home[0].input })).toBeNull();
  });

  test("도구가 이미 그 상태라고 하면(same) 이어 하는 턴에만 적는다", () => {
    const ctx = resumeTurn();
    noteSame(ctx, { read: true, same: true });
    expect(ctx.writeTurn.same).toBe(true);
    const first = { writeTurn: { issued: false } };
    noteSame(first, { read: true, same: true });
    expect(first.writeTurn.same).toBeUndefined();
  });
});

describe("madeByHome(#1194 41R)", () => {
  test("앞 카드가 같은 이름으로 만든 활동이면 그 단계는 이미 된 것이다", () => {
    const ctx = { writeTurn: { planRef: "p1", homeItems: [{ toolName: "create_activity", input: { title: "점검 양식", deadline: "" } }] } };
    expect(madeByHome(ctx, "create_activity", (input) => input.title === "점검 양식")?.readOnly).toBe(true);
    expect(ctx.writeTurn.same).toBe(true);
    expect(madeByHome(ctx, "create_activity", (input) => input.title === "다른 양식")).toBeNull();
    expect(madeByHome({ writeTurn: { homeItems: ctx.writeTurn.homeItems } }, "create_activity", () => true)).toBeNull();
  });
});
