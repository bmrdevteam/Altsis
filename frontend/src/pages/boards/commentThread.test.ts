import { replyParentId, threadComments } from "./commentThread";

const c = (id: string, parent: string | null, name: string, minute: number) => ({
  _id: id,
  post: "p",
  author: "a",
  authorId: "a",
  authorName: name,
  content: id,
  isActive: true,
  parentComment: parent,
  createdAt: new Date(Date.UTC(2026, 11, 12, 10, minute)).toISOString(),
  updatedAt: "",
});

describe("댓글 묶기(#799)", () => {
  test("답글은 원 댓글 바로 밑에, 한 단계 들여 쓰고 누구에게 단 답인지 적는다", () => {
    const rows = [c("q1", null, "민수", 1), c("q2", null, "지아", 2), c("r1", "q1", "관리자", 3), c("r2", "r1", "민수", 4)];
    const out = threadComments(rows);
    expect(out.map((row) => [row._id, row.depth, row.replyTo || ""])).toEqual([
      ["q1", 0, ""],
      ["r1", 1, "민수"],
      ["r2", 1, "관리자"],
      ["q2", 0, ""],
    ]);
    expect(replyParentId(out[2], rows)).toBe("q1");
    expect(replyParentId(out[3], rows)).toBe("q2");
  });

  test("원 댓글이 지워진 답글은 맨 뒤에 들여 써서 둔다", () => {
    const out = threadComments([c("q1", null, "민수", 1), c("r9", "gone", "관리자", 2)]);
    expect(out.map((row) => [row._id, row.depth, row.replyTo])).toEqual([
      ["q1", 0, undefined],
      ["r9", 1, ""],
    ]);
  });
});
