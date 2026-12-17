import { Types } from "mongoose";
import commentPost from "../defs/commentPost.tool.js";

const me = new Types.ObjectId();
const other = new Types.ObjectId();
const user = { _id: me, academyId: "acad", userId: "t1", userName: "김선생", auth: "member" };
const science = { _id: "b".repeat(24), name: "2학년 과학 기말고사 대비", schoolId: "s1" };
const homeroom = { _id: "c".repeat(24), name: "2학년 1반", schoolId: "s1" };

const post = (extra) => ({ isDraft: false, author: other, authorId: "t2", authorName: "박선생", createdAt: new Date("2026-12-10T01:00:00Z"), ...extra });
const POSTS = [
  post({ _id: "1".repeat(24), board: science._id, title: "기말고사 범위 안내", content: "범위" }),
  post({ _id: "3".repeat(24), board: science._id, title: "내 초안", content: "아직", isDraft: true, author: me, authorId: "t1" }),
  post({ _id: "4".repeat(24), board: science._id, title: "남의 초안", content: "비밀", isDraft: true }),
  post({ _id: "5".repeat(24), board: homeroom._id, title: "현장학습 안내", content: "12월 23일" }),
];
const COMMENTS = [
  { _id: "d".repeat(24), authorName: "학생1", content: "범위에 유전도 들어가나요?" },
  { _id: "e".repeat(24), authorName: "학생2", content: "계산기 써도 되나요?" },
];

const findPosts = async (filter) =>
  POSTS.filter((row) => {
    const boards = (filter.board?.$in || []).map(String);
    if (boards.length && !boards.includes(String(row.board))) return false;
    if (filter._id && String(row._id) !== String(filter._id)) return false;
    return true;
  });

const ok = (body) => async (req, res) => res.status(200).send(body(req));

const ctx = (extra = {}) => ({
  user,
  academyId: "acad",
  pageContext: {},
  ...extra,
  deps: {
    loadReadableBoards: async () => [
      { board: science, role: "teacher" },
      { board: homeroom, role: "teacher" },
    ],
    findPosts,
    loadComments: async () => ({ count: COMMENTS.length, rows: COMMENTS }),
    ...(extra.deps || {}),
  },
});

describe("보드 글에 댓글 달기", () => {
  test("글 제목으로 고르고, 카드에 어느 글에 누구에게 보이는지 적는다", async () => {
    const out = await commentPost.propose(ctx(), { post: "기말고사 범위", content: "질문은 댓글로 남겨 주세요" });
    expect(out.summary).toBe(
      '「2학년 과학 기말고사 대비」 보드의 「기말고사 범위 안내」에 댓글을 답니다(14자): "질문은 댓글로 남겨 주세요". 달면 이 글을 볼 수 있는 구성원에게 바로 보입니다.'
    );
    expect(out.input).toMatchObject({ post: "1".repeat(24), board: science._id });
  });

  test("지금 연 글에 달고, 내 비공개 초안이면 나만 본다고 알린다", async () => {
    const out = await commentPost.propose(ctx({ pageContext: { boardId: science._id, postId: "3".repeat(24) } }), { content: "메모" });
    expect(out.summary).toContain("「내 초안」에 댓글을 답니다");
    expect(out.summary).toContain("이 글이 아직 비공개(나만 보는 글)라 이 댓글도 지금은 나만 보고");
  });

  test("남의 비공개 초안이나 없는 글에는 달지 않는다", async () => {
    const hidden = await commentPost.propose(ctx(), { post: "남의 초안", content: "x" });
    expect(hidden.error).toBe("INVALID_INPUT");
    const byId = await commentPost.propose(ctx(), { post: "4".repeat(24), content: "x" });
    expect(byId.summary).toMatch(/찾지 못했거나 볼 권한이 없습니다/);
    const none = await commentPost.propose(ctx(), { content: "x" });
    expect(none.summary).toMatch(/어느 글에 댓글을 달지/);
  });

  test("답글은 댓글 쓴 사람 이름으로 고르고, 모호하면 묻게 한다", async () => {
    const out = await commentPost.propose(ctx(), { post: "기말고사 범위", content: "네, 들어갑니다", replyTo: "학생1" });
    expect(out.summary).toContain("「기말고사 범위 안내」, 학생1 댓글 「범위에 유전도 들어가나요?」에 답글을 답니다");
    expect(out.input.replyTo).toBe("d".repeat(24));
    const vague = await commentPost.propose(ctx(), { post: "기말고사 범위", content: "네", replyTo: "나요" });
    expect(vague.summary).toMatch(/맞는 댓글이 2개/);
  });

  test("누르면 화면과 같은 컨트롤러로 단다(답글은 parentComment)", async () => {
    const calls = [];
    const commentControllers = { create: ok((req) => (calls.push(req.body), { comment: {} })) };
    const run = ctx({ deps: { commentControllers } });
    const plan = await commentPost.propose(run, { post: "기말고사 범위", content: "네, 들어갑니다", replyTo: "학생1" });
    const done = await commentPost.commit(run, plan.input);
    expect(calls[0]).toEqual({ post: "1".repeat(24), content: "네, 들어갑니다", parentComment: "d".repeat(24) });
    expect(done.summary).toBe("「기말고사 범위 안내」에 답글을 달았습니다.");
    expect(done.links[0].path).toBe(`/boards/${science._id}/post/${"1".repeat(24)}`);
  });
});

describe("고칠 댓글이 없는 글을 고르면(#1834)", () => {
  test("다른 글에 단 내 댓글을 후보로 주고 어느 글인지 묻게 한다", async () => {
    const mineElsewhere = { _id: "f".repeat(24), post: "5".repeat(24), author: me, authorName: "김선생", content: "1828 원래 댓글" };
    const run = ctx({
      deps: {
        loadComments: async () => ({ count: COMMENTS.length, rows: COMMENTS }),
        searchComments: async () => [...COMMENTS.map((row) => ({ ...row, post: "1".repeat(24), author: other })), mineElsewhere],
      },
    });
    const out = await commentPost.propose(run, { action: "edit", post: "기말고사 범위 안내", content: "1828 수정 댓글" });
    expect(out.summary).toContain("고치거나 지울 수 있는 댓글이 없습니다");
    expect(out.summary).toContain("어느 글인지 사용자에게 물어");
    expect(out.summary).toContain("현장학습 안내");
    expect(out.summary).not.toContain("계산기");
  });
});

describe("한 글에 내 댓글이 여럿인데 어느 것인지 말하지 않으면(#1834 재검증)", () => {
  const alpha = { _id: "a1".repeat(12), post: "1".repeat(24), author: me, authorName: "김선생", content: "[Muse 시험] 확인 댓글 2028-알파" };
  const beta = { _id: "b2".repeat(12), post: "1".repeat(24), author: me, authorName: "김선생", content: "[Muse 시험] 확인 댓글 2028-베타" };
  const run = (extra = {}) =>
    ctx({
      pageContext: { boardId: science._id, postId: "1".repeat(24) },
      ...extra,
      deps: { loadComments: async () => ({ count: 2, rows: [alpha, beta] }), searchComments: async () => [alpha, beta] },
    });
  const vague = "아까 내가 남긴 것 중 하나를 '[Muse 시험] 수정본 2028'로 바꿔줘";

  test("모델이 첫 댓글 id를 골라도 카드를 만들지 않고 두 댓글로 되묻는다", async () => {
    const named = "'[Muse 시험] 2028 문맥 점검 글'에 내가 쓴 댓글 하나만 '[Muse 시험] 2128 수정본'으로 바꿔줘";
    for (const [message, input] of [
      [vague, { comment: alpha._id }],
      [vague, { post: "1".repeat(24), comment: alpha._id }],
      [vague, { post: "1".repeat(24), comment: "알파" }],
      [named, { post: "1".repeat(24), comment: beta._id }],
    ]) {
      const out = await commentPost.propose(run({ userMessage: message }), { action: "edit", content: "[Muse 시험] 수정본 2028", ...input });
      expect(out.input).toBeUndefined();
      expect(out.summary).toMatch(/어느 댓글인지 이름을 말하지 않았고/);
      expect(out.summary).toContain("2028-알파");
      expect(out.summary).toContain("2028-베타");
      expect(out.ask?.options.map((one) => one.ref)).toEqual([alpha._id, beta._id]);
    }
  });

  test("사용자가 짚은 댓글이거나 앞에서 고른 보기면 묻지 않는다", async () => {
    const named = await commentPost.propose(run({ userMessage: "베타 댓글을 '수정본'으로 바꿔줘" }), { action: "edit", comment: "베타", content: "수정본" });
    expect(named.input.comment).toBe(beta._id);
    const answered = await commentPost.propose(
      run({ userMessage: "[Muse 시험] 확인 댓글 2028-알파", priorAnswer: `어느 댓글인지 골라 주세요. [보인 보기] 2028-알파 → ${alpha._id}` }),
      { action: "edit", comment: alpha._id, content: "수정본" }
    );
    expect(answered.input.comment).toBe(alpha._id);
  });
});
