import { expectCardSaid } from "./helpers/cardSaid.js";
import { Types } from "mongoose";
import commentPost from "../defs/commentPost.tool.js";
import managePost from "../defs/managePost.tool.js";
import { saidOf } from "../../core/say.js";

// #822 #823 #827 #831: 댓글 고치기·지우기와 글 삭제·고정이 그 하나만 다루고, 화면과 같은 권한을 따른다.
const me = new Types.ObjectId();
const other = new Types.ObjectId();
const teacher = { _id: me, academyId: "acad", userId: "t1", userName: "김선생", auth: "member", schools: [{ school: "s1", schoolAuth: "member" }] };
const manager = { ...teacher, schools: [{ school: "s1", schoolAuth: "manager" }] };
const board = { _id: "b".repeat(24), name: "[Muse 시험] 게시판", school: "s1", schoolId: "s1" };

const post = (extra) => ({ isDraft: false, isPinned: false, author: other, authorName: "박선생", board: board._id, ...extra });
const POSTS = [
  post({ _id: "1".repeat(24), title: "[Muse 시험] 게시판 글" }),
  post({ _id: "2".repeat(24), title: "[Muse 시험] 세번째 공지", isDraft: true, author: me }),
  post({ _id: "3".repeat(24), title: "[Muse 시험] 공개 공지", author: me }),
];
const COMMENTS = [
  { _id: "d".repeat(24), post: "1".repeat(24), author: other, authorName: "학생1", content: "질문 있어요" },
  { _id: "e".repeat(24), post: "1".repeat(24), author: me, authorName: "김선생", content: "[Muse 시험] 시험 댓글입니다" },
];

const findPosts = async (filter) => POSTS.filter((row) => !filter._id || String(row._id) === String(filter._id));
const ok = (calls, name) => async (req, res) => (calls.push([name, req.params?._id, req.body]), res.status(200).send({}));

const ctx = (user = teacher, extra = {}) => ({
  user,
  academyId: "acad",
  pageContext: {},
  ...extra,
  deps: {
    loadReadableBoards: async () => [{ board, role: "teacher" }],
    findPosts,
    loadComments: async () => ({ count: COMMENTS.length, rows: COMMENTS }),
    searchComments: async (text) => COMMENTS.filter((row) => !text || row.content.replace(/\s/g, "").includes(String(text).replace(/\s/g, ""))),
    ...(extra.deps || {}),
  },
});

describe("댓글 고치기·지우기", () => {
  test("글을 몰라도 댓글 본문으로 찾아 그 댓글 하나만 지운다(글 삭제를 되묻지 않음)", async () => {
    const calls = [];
    const run = ctx(teacher, { deps: { commentControllers: { remove: ok(calls, "remove") } } });
    const plan = await commentPost.propose(run, { action: "delete", comment: "[Muse 시험] 시험 댓글" });
    expectCardSaid(plan, "comment_post");
    expect(plan.summary).toBe("「[Muse 시험] 게시판」 보드 「[Muse 시험] 게시판 글」의 김선생 댓글 「[Muse 시험] 시험 댓글입니다」 하나만 지웁니다. 글과 다른 댓글은 그대로입니다.");
    // 글자는 그대로이고, 요약은 「틀 문장 + 사실」 조각 목록으로 실린다(다른 언어 화면용, core/say.js sayJoin)
    expect(saidOf(plan.summary)).toEqual({
      parts: [
        { key: "say.summary.commentDelete", params: { board: "[Muse 시험] 게시판", title: "[Muse 시험] 게시판 글", author: "김선생", comment: "[Muse 시험] 시험 댓글입니다" } },
        { key: "say.note.commentOnlyThis", params: {} },
      ],
    });
    const done = await commentPost.commit(run, plan.input);
    expect(calls).toEqual([["remove", "e".repeat(24), {}]]);
    expect(done.summary).toBe("「[Muse 시험] 게시판 글」의 댓글 하나를 지웠습니다.");
  });

  test("고치기는 새 댓글이 아니라 그 댓글의 내용을 바꾼다", async () => {
    const calls = [];
    const run = ctx(teacher, { deps: { commentControllers: { update: ok(calls, "update"), create: ok(calls, "create") } } });
    const plan = await commentPost.propose(run, { action: "edit", post: "[Muse 시험] 게시판 글", comment: "시험 댓글", content: "수정된 시험 댓글입니다" });
    expect(plan.summary).toContain('내용을 다음으로 고칩니다: "수정된 시험 댓글입니다"');
    await commentPost.commit(run, plan.input);
    expect(calls).toEqual([["update", "e".repeat(24), { content: "수정된 시험 댓글입니다" }]]);
  });

  test("남의 댓글은 관리자가 아니면 후보에 없다", async () => {
    const out = await commentPost.propose(ctx(), { action: "delete", post: "[Muse 시험] 게시판 글", comment: "질문 있어요" });
    expect(out.error).toBe("INVALID_INPUT");
    const asManager = await commentPost.propose(ctx(manager), { action: "delete", post: "[Muse 시험] 게시판 글", comment: "질문 있어요" });
    expect(asManager.summary).toContain("학생1 댓글 「질문 있어요」 하나만 지웁니다");
  });
});

describe("보드 글 지우기·고정", () => {
  test("내 비공개 글은 바로 지운다고 말하고, 그 글 하나만 지운다", async () => {
    const calls = [];
    const run = ctx(teacher, { deps: { postControllers: { remove: ok(calls, "remove"), update: ok(calls, "update") } } });
    const plan = await managePost.propose(run, { action: "delete", post: "세번째 공지" });
    expect(plan.summary).toContain("비공개 글이라 바로 지웁니다");
    expect(saidOf(plan.summary).parts.map((part) => part.key)).toEqual(["say.summary.postDelete", "say.note.postDeleteDraft", "say.note.postOthersKept"]);
    await managePost.commit(run, plan.input, { pin: plan.pin });
    expect(calls).toEqual([["remove", "2".repeat(24), {}]]);
  });

  test("공개 글은 화면처럼 비공개로 바꾼 뒤 지운다고 카드에 적는다", async () => {
    const calls = [];
    const run = ctx(teacher, { deps: { postControllers: { remove: ok(calls, "remove"), update: ok(calls, "update") } } });
    const plan = await managePost.propose(run, { action: "delete", post: "공개 공지" });
    expect(plan.summary).toContain("먼저 비공개로 바꾼 뒤 지웁니다");
    await managePost.commit(run, plan.input, { pin: plan.pin });
    expect(calls.map((row) => row[0])).toEqual(["update", "remove"]);
  });

  test("남의 글은 관리자가 아니면 지우지 않고, 고정은 학교 관리자만", async () => {
    const del = await managePost.propose(ctx(), { action: "delete", post: "게시판 글" });
    expect(del.summary).toMatch(/글을 쓴 사람과 학교 관리자만/);
    const pin = await managePost.propose(ctx(), { action: "pin", post: "게시판 글" });
    expect(pin.summary).toMatch(/학교 관리자만/);
    const calls = [];
    const run = ctx(manager, { deps: { postControllers: { pin: ok(calls, "pin") } } });
    const plan = await managePost.propose(run, { action: "pin", post: "게시판 글" });
    expect(plan.summary).toBe("「[Muse 시험] 게시판」 보드의 「[Muse 시험] 게시판 글」을 보드 글 목록 맨 위에 고정합니다.");
    await managePost.commit(run, plan.input, { pin: plan.pin });
    expect(calls).toEqual([["pin", "1".repeat(24), { isPinned: true }]]);
  });

  test("카드를 만든 뒤 학교 관리자가 아니게 되면, 누를 때 고정하지 않는다(#865)", async () => {
    const calls = [];
    const controllers = { postControllers: { pin: ok(calls, "pin") } };
    const plan = await managePost.propose(ctx(manager, { deps: controllers }), { action: "pin", post: "게시판 글" });
    await expect(managePost.commit(ctx(teacher, { deps: controllers }), plan.input, { pin: plan.pin })).rejects.toThrow(/학교 관리자만/);
    expect(calls).toEqual([]);
  });
});
