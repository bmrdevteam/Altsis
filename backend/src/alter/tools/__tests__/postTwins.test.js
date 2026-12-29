import { Types } from "mongoose";
import commentPost from "../defs/commentPost.tool.js";
import managePost from "../defs/managePost.tool.js";

// 2026-12-19 피클 #2146: 같은 제목 글 두 개 중 연 글에 댓글을 달라고 했는데 카드가 「63R 글」뿐이라 어느 글인지 알 수 없었다.
const me = new Types.ObjectId();
const manager = { _id: me, academyId: "acad", userId: "t1", userName: "김선생", auth: "member", schools: [{ school: "s1", schoolAuth: "manager" }] };
const board = { _id: "b".repeat(24), name: "[피클 시험] 63R 보드2", school: "s1", schoolId: "s1" };
const first = { _id: "1".repeat(24), title: "63R 글", content: "1. 첫째 63R 글 본문", createdAt: "2026-12-18T19:40:00Z" };
const second = { _id: "2".repeat(24), title: "63R 글", content: "둘째 63R 글 본문", createdAt: "2026-12-18T19:45:00Z" };
const other = { _id: "3".repeat(24), title: "다른 글", content: "다른 본문", createdAt: "2026-12-18T19:50:00Z" };
const POSTS = [first, second, other].map((post) => ({ isDraft: false, isPinned: false, author: me, board: board._id, ...post }));

const ctx = (postId) => ({
  user: manager,
  academyId: "acad",
  pageContext: { boardId: board._id, postId },
  deps: {
    loadReadableBoards: async () => [{ board, role: "teacher" }],
    findPosts: async (filter) => POSTS.filter((row) => (!filter._id || row._id === String(filter._id)) && (!filter.title || row.title === filter.title)),
    loadComments: async () => ({ count: 0, rows: [] }),
  },
});

describe("같은 제목 글은 카드가 어느 글인지 밝힌다", () => {
  test("연 글(둘째)에 댓글: 카드에 지금 연 글·올린 시각·본문 앞부분", async () => {
    const plan = await commentPost.propose(ctx(second._id), { action: "create", content: "63R 댓글 셋" });
    expect(plan.input.post).toBe(second._id);
    expect(plan.summary).toContain("「63R 글」(지금 연 글 · 12월 19일 04:45 올림 · 본문 「둘째 63R 글 본문」, 같은 제목 2개 중)에 댓글을 답니다");
  });

  test("id로 고른 글도 같은 제목 글을 찾아 밝히고, 제목이 하나뿐인 글은 꼬리가 없다", async () => {
    const pin = await managePost.propose(ctx(""), { action: "pin", post: first._id });
    expect(pin.summary).toContain("「63R 글」(12월 19일 04:40 올림 · 본문 「1. 첫째 63R 글 본문」, 같은 제목 2개 중)을 보드 글 목록 맨 위에 고정합니다");
    const lone = await managePost.propose(ctx(""), { action: "pin", post: "다른 글" });
    expect(lone.summary).toContain("보드의 「다른 글」을 보드 글 목록");
  });
});
