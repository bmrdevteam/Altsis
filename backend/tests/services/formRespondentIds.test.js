import { formRespondentIds, missingAmong, tallyRows } from "../../src/services/formRespondents.js";

const mockDb = { rows: [], users: [] };
jest.mock("../../src/models/index.js", () => {
  const lean = (value) => ({ select: () => ({ lean: async () => value() }) });
  return {
    AltSheetRow: () => ({ find: () => lean(() => mockDb.rows) }),
    User: () => ({
      find: ({ _id, userId }) => lean(() => mockDb.users.filter((user) => _id.$in.includes(user._id) && userId.$in.includes(user.userId))),
    }),
  };
});

describe("활동 응답 대상(#1246: 제출 현황 화면과 Alter가 같은 셈)", () => {
  const members = { users: [{ user: "a" }, { user: "b" }, { user: "c" }] };

  test("보드에서 응답자 역할이 있으면 그 사람들", async () => {
    const board = { members, altBoardRole: new Map([["b", "respondent"], ["a", "writer"]]) };
    expect(await formRespondentIds("x", {}, board)).toEqual(["b"]);
  });

  test("응답자 역할이 없으면 작성자가 아닌 멤버", async () => {
    const board = { members, writers: { users: [{ user: "a" }] }, altBoardRole: { a: "writer" } };
    expect(await formRespondentIds("x", {}, board)).toEqual(["b", "c"]);
  });

  test("멤버를 따로 정하지 않은 활동은 만든 사람과 보드 운영자가 빠진다", async () => {
    const board = { members, creator: "c", altBoardRole: { a: "respondent", b: "respondent", c: "respondent" } };
    expect(await formRespondentIds("x", { creator: "a" }, board)).toEqual(["b"]);
  });

  test("멤버가 모두 작성자면 대상이 없다", async () => {
    const board = { members: { users: [{ user: "a" }] }, writers: { users: [{ user: "a" }] } };
    expect(await formRespondentIds("x", {}, board)).toEqual([]);
  });
});

describe("제출 셈 tallyRows(#1159 40R: 화면·Alter가 같은 셈)", () => {
  const row = (who, at) => ({ _respondent: who, _respondentName: who, _submittedAt: at });

  test("대상 밖에서 낸 응답은 버리지 않고 따로 센다", () => {
    const tally = tallyRows([], [row("me", "2026-12-16T07:00:00Z")]);
    expect(tally.submitted.size).toBe(0);
    expect([...tally.outside.keys()]).toEqual(["me"]);
    expect(tally.missingIds).toEqual([]);
  });

  test("사람마다 가장 늦게 낸 행 하나, 안 낸 대상은 missingIds", () => {
    const tally = tallyRows(["a", "b"], [row("a", "2026-12-16T07:00:00Z"), row("a", "2026-12-16T08:00:00Z")]);
    expect(tally.submitted.get("a")._submittedAt).toBe("2026-12-16T08:00:00Z");
    expect(tally.missingIds).toEqual(["b"]);
  });
});

test("응답 요청 알림은 고른 사람 중 아직 안 낸 응답 대상에게만 간다", async () => {
  mockDb.users = ["a", "b", "c", "z"].map((id) => ({ _id: id, userId: `${id}1`, userName: id }));
  mockDb.rows = [{ _respondent: "a", _submittedAt: "2026-12-16T07:00:00Z" }];
  const board = { members: { users: [{ user: "a" }, { user: "b" }, { user: "c" }] } };
  expect(await missingAmong("x", { _id: "f" }, board, ["a1", "b1", "z1"])).toEqual([{ user: "b", userId: "b1", userName: "b" }]);
});
