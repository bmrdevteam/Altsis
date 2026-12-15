import { formRespondentIds } from "../../src/services/formRespondents.js";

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

  test("멤버가 모두 작성자면 대상이 없다", async () => {
    const board = { members: { users: [{ user: "a" }] }, writers: { users: [{ user: "a" }] } };
    expect(await formRespondentIds("x", {}, board)).toEqual([]);
  });
});
