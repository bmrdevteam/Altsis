import { canEditPost, editablePostQuery } from "../../src/services/postEditAccess.js";

const school = "s".repeat(24);
const board = { school };
const manager = { _id: "m1", auth: "member", schools: [{ school, schoolAuth: "manager" }] };
const teacher = { _id: "t1", auth: "member", schools: [{ school, schoolAuth: "member" }] };

describe("보드 글 고치기 권한(#1311)", () => {
  test("글쓴이는 초안·공개 글 모두, 학교 관리자는 남의 공개 글만", () => {
    expect(canEditPost(teacher, { author: "t1", isDraft: true }, board)).toBe(true);
    expect(canEditPost(manager, { author: "t1", isDraft: false }, board)).toBe(true);
    expect(canEditPost(manager, { author: "t1", isDraft: true }, board)).toBe(false);
    expect(canEditPost(teacher, { author: "x", isDraft: false }, board)).toBe(false);
  });
  test("찾는 조건도 같은 규칙", () => {
    expect(editablePostQuery(teacher, board)).toEqual({ author: "t1" });
    expect(editablePostQuery(manager, board)).toEqual({ $or: [{ author: "m1" }, { isDraft: { $ne: true } }] });
  });
});
