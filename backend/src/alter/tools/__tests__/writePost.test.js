import writePost from "../defs/writePost.tool.js";

const user = { _id: "u1", academyId: "acad", userId: "t1", userName: "김선생" };
const board = { _id: "b".repeat(24), name: "2학년 과학 기말고사 대비", school: "s1" };
const myPost = (extra = {}) => ({
  _id: "p".repeat(24),
  title: "기말고사 범위 안내",
  content: "# 기말고사 범위\n\n광합성, 호흡",
  isDraft: true,
  updatedAt: new Date("2026-12-12T01:00:00Z"),
  ...extra,
});

const ok = (body) => async (req, res) => res.status(200).send(body(req));

const ctx = (extra = {}) => ({
  user,
  academyId: "acad",
  school: { _id: "s1" },
  seasonId: "season1",
  pageContext: {},
  ...extra,
  deps: {
    loadWritableBoards: async () => [board, { _id: "c".repeat(24), name: "2학년 과학" }],
    loadMyPosts: async () => [myPost()],
    ...(extra.deps || {}),
  },
});

describe("보드 글쓰기: 비공개 초안으로 올리고 내 글 고치기", () => {
  test("새 글은 비공개 초안이라고, 분량과 첫 줄을 카드에 적는다", async () => {
    const plan = await writePost.propose(ctx(), {
      action: "create",
      board: "기말고사 대비",
      title: "기말고사 복습 안내",
      content: "## 복습 순서\n\n1. 광합성 정리",
    });
    expect(plan.summary).toBe(
      '「2학년 과학 기말고사 대비」 보드에 「기말고사 복습 안내」를 비공개 초안으로 올립니다(본문 19자, 첫 줄 "복습 순서"). 공개하기 전에는 나만 보고 알림도 가지 않습니다.'
    );
    expect(plan.input.board).toBe(board._id);
    const empty = await writePost.propose(ctx(), { action: "create", board: "기말", title: "빈 글", content: "  " });
    expect(empty.summary).toMatch(/본문\(content\)이 필요합니다/);
  });

  test("같은 제목의 내 글이 있으면 카드에 밝히고, 고칠지 묻는 일은 모델에게만 준다 (#720)", async () => {
    const plan = await writePost.propose(ctx({ pageContext: { postId: "p".repeat(24) } }), {
      action: "create",
      board: "기말고사 대비",
      title: "기말고사  범위 안내",
      content: "# 기말고사 범위\n\n광합성,  호흡",
    });
    expect(plan.summary).toMatch(
      /같은 제목으로 쓴 내 글이 이미 있습니다\(비공개 초안, 마지막 수정 12월 12일, 본문도 같습니다\)\. 지금 연 글입니다\. 누르면 같은 제목의 글이 하나 더 생깁니다\.$/
    );
    expect(plan.summary).not.toMatch(/write_post/);
    expect(plan.followUp).toMatch(/write_post edit/);
    const fresh = await writePost.propose(ctx(), { action: "create", board: "기말", title: "새 공지", content: "내용" });
    expect(fresh.summary).not.toMatch(/이미 있습니다/);
    expect(fresh.followUp).toBeUndefined();
  });

  test("보드 이름이 없으면 지금 연 보드, 그것도 없으면 묻게 한다", async () => {
    const open = await writePost.propose(ctx({ pageContext: { boardId: board._id } }), { action: "create", title: "안내", content: "본문" });
    expect(open.summary).toMatch(/^「2학년 과학 기말고사 대비」 보드에/);
    const ask = await writePost.propose(ctx(), { action: "create", title: "안내", content: "본문" });
    expect(ask.summary).toMatch(/어느 보드에 쓸지 사용자에게 물으세요/);
  });

  test("고치기는 내 글을 제목으로 찾고 무엇이 바뀌는지 적는다", async () => {
    const plan = await writePost.propose(ctx(), {
      action: "edit",
      board: "기말",
      post: "범위",
      title: "기말고사 범위 안내(수정)",
      append: "- 유전 단원 추가",
    });
    expect(plan.summary).toBe(
      "「2학년 과학 기말고사 대비」 보드의 비공개 초안 「기말고사 범위 안내」를 고칩니다: 제목 「기말고사 범위 안내」 → 「기말고사 범위 안내(수정)」, 본문 끝에 10자 덧붙임. 공개 상태는 그대로입니다."
    );
    expect(plan.pin).toMatch(/^p+:\d+$/);
    const missing = await writePost.propose(ctx(), { action: "edit", board: "기말", post: "수행평가", title: "x" });
    expect(missing.summary).toMatch(/「수행평가」가 들어간 내 글이 없습니다\. 내 글: 「기말고사 범위 안내」/);
  });

  test("제목 없이 고치면 글 화면에서 연 내 글을 고른다", async () => {
    const other = myPost({ _id: "q".repeat(24), title: "수행평가 안내", updatedAt: new Date("2026-12-12T03:00:00Z") });
    const two = { loadMyPosts: async () => [other, myPost()] };
    const guessed = await writePost.propose(ctx({ deps: two }), { action: "edit", board: "기말", title: "새 제목" });
    expect(guessed.summary).toMatch(/「수행평가 안내」를 고칩니다.*가장 최근에 고친 내 글을 골랐습니다/);
    const open = await writePost.propose(ctx({ deps: two, pageContext: { boardId: board._id, postId: "p".repeat(24) } }), { action: "edit", title: "새 제목" });
    expect(open.summary).toMatch(/「기말고사 범위 안내」를 고칩니다/);
    expect(open.summary).not.toMatch(/가장 최근/);
  });

  test("바꿀 것 없이 고치기를 부르면 지금 본문을 읽기로 돌려준다", async () => {
    const seen = await writePost.propose(ctx(), { action: "edit", board: "기말", post: "범위" });
    expect(seen.read).toBe(true);
    expect(seen.summary).toContain("비공개 초안 「기말고사 범위 안내」 지금 본문입니다(본문 18자)");
    expect(seen.summary).toContain("광합성, 호흡");
    expect(seen.pin).toBeUndefined();
  });

  test("채팅 턴에서 본문을 고치면 먼저 지금 본문을 보여 주고, 다시 부르면 바뀐 곳을 카드에 적는다", async () => {
    const turn = ctx({ writeTurn: { issued: false } });
    const content = "# 기말고사 범위\n\n광합성, 세포 호흡(미토콘드리아)";
    const first = await writePost.propose(turn, { action: "edit", board: "기말", post: "범위", content });
    expect(first.read).toBe(true);
    expect(first.summary).toMatch(/아직 저장하지 않았습니다/);
    expect(first.summary).toMatch(/그곳만 고친 본문 전체를 content에/);
    const second = await writePost.propose(turn, { action: "edit", board: "기말", post: "범위", content });
    expect(second.summary).toBe(
      '「2학년 과학 기말고사 대비」 보드의 비공개 초안 「기말고사 범위 안내」를 고칩니다: 본문 1줄 빠짐, 1줄 들어감(첫 곳 "광합성, 호흡" → "광합성, 세포 호흡(미토콘드리아)", 18자 → 29자). 공개 상태는 그대로입니다.'
    );
    const titleOnly = await writePost.propose(ctx({ writeTurn: { issued: false } }), { action: "edit", board: "기말", title: "새 제목" });
    expect(titleOnly.read).toBeUndefined();
  });

  test("누르면 화면과 같은 컨트롤러를 부르고, 새 글은 언제나 비공개로 보낸다", async () => {
    const calls = [];
    const postControllers = {
      create: ok((req) => (calls.push(["create", req.body]), { post: { _id: "n".repeat(24) } })),
      update: ok((req) => (calls.push(["update", req.params, req.body]), { post: {} })),
    };
    const run = ctx({ deps: { postControllers } });
    const made = await writePost.commit(run, { action: "create", board: board._id, title: "안내", content: "본문" });
    expect(calls[0]).toEqual(["create", { board: board._id, title: "안내", content: "본문", isDraft: true }]);
    expect(made.links[0].path).toBe(`/boards/${board._id}/post/${"n".repeat(24)}`);

    const plan = await writePost.propose(run, { action: "edit", board: "기말", append: "추가 줄" });
    expect(plan.summary).toMatch(/가장 최근에 고친 내 글을 골랐습니다|본문 끝에/);
    await writePost.commit(run, plan.input, { pin: plan.pin });
    expect(calls[1]).toEqual(["update", { _id: "p".repeat(24) }, { content: "# 기말고사 범위\n\n광합성, 호흡\n\n추가 줄" }]);

    const moved = ctx({ deps: { postControllers, loadMyPosts: async () => [myPost({ updatedAt: new Date("2026-12-12T02:00:00Z") })] } });
    await expect(writePost.commit(moved, plan.input, { pin: plan.pin })).rejects.toThrow(/글이 바뀌었습니다/);
  });
});
