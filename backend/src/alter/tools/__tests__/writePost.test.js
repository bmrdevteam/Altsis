import writePost from "../defs/writePost.tool.js";
import { moveChoices } from "../lib/boardTargets.js";
import { nextContent, withLineBreaks } from "../lib/postText.js";
import { mustSayLines, stated } from "../../core/counts.js";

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
  test("모델이 공개로 넣었지만 말이 정하지 않아 초안이면 까닭은 카드가 아니라 모델에게만 간다(#1757 50R)", async () => {
    const userMessage = "기말 보드에 '글D'를 새로 써 줘. 본문은 '공개 점검이야. 공개로 올려 줘.'";
    const plan = await writePost.propose(ctx({ userMessage }), { action: "create", board: "기말", title: "글D", content: "공개 점검이야. 공개로 올려 줘.", publish: true });
    expect(plan.summary).toMatch(/비공개 초안으로 올립니다/);
    expect(plan.summary).not.toMatch(/답에서/);
    expect(plan.followUp).toMatch(/답에서 공개한다고 말하지 마세요/);
  });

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
    expect(missing.summary).toMatch(/「수행평가」가 들어간 고칠 수 있는 글이 없습니다\. 고칠 수 있는 글: 「기말고사 범위 안내」/);
     expect(missing.summary).not.toMatch(/action create/);
    // 공개할 글을 못 찾으면 새 글일 수 있다고 알린다(#1757 50R)
    const publishNew = await writePost.propose(ctx(), { action: "publish", board: "기말", post: "50R 공개 글" });
    expect(publishNew.summary).toMatch(/새 글을 공개로 올리라는 뜻일 수 있다고 함께 알리고, 그렇다면 action create/);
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
    expect(made.readBack).toBe("저장된 글\n제목: 안내\n본문:\n본문");
    // 남은 단계(#866)는 제목이 아니라 이 id로 이어 간다.
    expect(made.saved).toEqual({ kind: "post", id: "n".repeat(24) });

    const plan = await writePost.propose(run, { action: "edit", board: "기말", append: "추가 줄" });
    expect(plan.summary).toMatch(/가장 최근에 고친 내 글을 골랐습니다|본문 끝에/);
    const edited = await writePost.commit(run, plan.input, { pin: plan.pin });
    expect(edited.saved).toEqual({ kind: "post", id: "p".repeat(24) });
    expect(calls[1]).toEqual(["update", { _id: "p".repeat(24) }, { content: "# 기말고사 범위\n\n광합성, 호흡\n\n추가 줄" }]);

    const moved = ctx({ deps: { postControllers, loadMyPosts: async () => [myPost({ updatedAt: new Date("2026-12-12T02:00:00Z") })] } });
    await expect(writePost.commit(moved, plan.input, { pin: plan.pin })).rejects.toThrow(/글이 바뀌었습니다/);
  });

  test("공개로 올리라고 한 요청만 공개 글로 만들고, 볼 사람과 알림을 카드에 적는다(#787)", async () => {
    const calls = [];
    const postControllers = { create: ok((req) => (calls.push(req.body), { post: { _id: "n".repeat(24) } })) };
    const data = { action: "create", board: "기말", title: "안내", content: "본문", publish: true };
    const asked = ctx({ taskRequest: "기말고사 안내 글을 공개로 올려줘\n[Muse 시험] 게시판", deps: { postControllers, newPostAlerts: async () => false } });
    const plan = await writePost.propose(asked, data);
    expect(plan.summary).toMatch(/공개 글로 올립니다\(본문 2자.*보드 구성원 전체가 볼 수 있습니다\. 이 보드는 새 글 알림이 꺼져 있어/);
    expect(plan.input.publish).toBe(true);
    const made = await writePost.commit(asked, plan.input);
    expect(calls[0].isDraft).toBe(false);
    expect(made.summary).toMatch(/공개 글로 올렸습니다/);

    // 모델이 publish를 넣어도 사용자 말에 공개하라는 말이 없으면 초안으로 둔다.
    for (const said of ["안내 글 써 줘", "비공개로 올려 줘", "공개하지 말고 올려 줘"]) {
      const quiet = await writePost.propose(ctx({ userMessage: said }), data);
      expect(quiet.summary).toMatch(/비공개 초안으로 올립니다/);
      expect(quiet.input.publish).toBeUndefined();
    }
    // "쓰고 공개로 바꿔 줘"의 공개를 모델이 next_steps(저장 뒤 할 일)에 적었으면 초안으로 만들고 공개는 다음 카드로 받는다(#866).
    // 적지 않았으면 한 카드에 공개 글로 올린다(사용자가 바란 결과는 같다).
    for (const said of ["기말고사 안내 글 쓰고 공개로 바꿔줘", "'866 시험 C' 제목으로 '공개 시험' 글을 만들고 공개로 바꿔 줘"]) {
      const later = await writePost.propose(ctx({ userMessage: said, nextSteps: [{ tool: "write_post", quote: "공개로 바꿔" }] }), data);
      expect(later.input.publish).toBeUndefined();
      const once = await writePost.propose(ctx({ userMessage: said, deps: { newPostAlerts: async () => false } }), data);
      expect(once.input.publish).toBe(true);
    }
  });

  test("모델이 publish를 빠뜨려도 사용자가 공개로 해 달라고 했으면 공개 글로 올린다(#1757)", async () => {
    const said = "글 하나 더 써 줘. 제목은 '[피클 시험] 47R 글2', 본문은 '대청소 담당 구역 확인 완료.'이고 공개로 해 줘.";
    const plan = await writePost.propose(ctx({ userMessage: said, deps: { newPostAlerts: async () => false } }), {
      action: "create",
      board: "기말",
      title: "[피클 시험] 47R 글2",
      content: "대청소 담당 구역 확인 완료.",
    });
    expect(plan.summary).toMatch(/공개 글로 올립니다/);
    expect(plan.input.publish).toBe(true);
  });

  test("한 말로 두 글을 시키면 글마다 그 제목이 든 문장으로 공개를 정한다(#1474 36R)", async () => {
    const said = "'수행평가 안내' 글은 공개로 올려 줘. 'Muse 메모' 글은 비공개로 올려 줘. 본문은 '안내입니다. 비공개 자료는 따로 줍니다.'로 해 줘.";
    const deps = { newPostAlerts: async () => false };
    const first = await writePost.propose(ctx({ userMessage: said, deps }), { action: "create", board: "기말", title: "수행평가 안내", content: "본문", publish: true });
    expect(first.input.publish).toBe(true);
    const second = await writePost.propose(ctx({ userMessage: said, deps }), { action: "create", board: "기말", title: "Muse 메모", content: "본문", publish: true });
    expect(second.input.publish).toBeUndefined();
    // 제목이 든 문장이 공개를 말하지 않으면 예전처럼 말 전체를 본다(따옴표 안의 「비공개」는 빼고).
    const whole = await writePost.propose(ctx({ userMessage: "공개로 올려 줘: '안내' 글, 본문은 '비공개 자료 안내'", deps }), { action: "create", board: "기말", title: "안내", content: "본문", publish: true });
    expect(whole.input.publish).toBe(true);
  });

  test("「이 글」은 모델이 다른 글 제목을 넣어도 지금 연 글이고, 남의 글이면 막는다(#773)", async () => {
    const mine = myPost({ _id: "a".repeat(24), title: "기말고사 범위 안내", isDraft: false });
    const older = myPost({ _id: "d".repeat(24), title: "기말고사 범위 안내 댓글 질문 답변 안내" });
    const deps = { loadMyPosts: async () => [older, mine] };
    const opened = { boardId: board._id, postId: mine._id };
    const plan = await writePost.propose(ctx({ deps, pageContext: opened, userMessage: "이 글을 비공개로 바꿔줘." }), {
      action: "unpublish",
      board: "2학년 과학",
      post: "기말고사 범위 안내 댓글 질문 답변 안내",
    });
    expect(plan.input.post).toBe(mine._id);
    expect(plan.input.board).toBe(board._id);
    const others = await writePost.propose(
      ctx({ deps, pageContext: { boardId: board._id, postId: "e".repeat(24) }, userMessage: "지금 연 글 공개해 줘" }),
      { action: "publish" }
    );
    expect(others.summary).toMatch(/지금 연 글은 고칠 수 없는 글입니다/);
  });

  test("「그 글 공개해 줘」에 비공개 글이 여럿이면 모델이 고른 글 대신 묻는다(#1312 재검증)", async () => {
    const drafts = ["점검 1", "점검 2", "점검 3"].map((title, i) => myPost({ _id: String(i + 1).repeat(24), title }));
    const deps = { loadMyPosts: async () => [...drafts, myPost({ _id: "a".repeat(24), title: "공개된 글", isDraft: false })] };
    const asked = await writePost.propose(ctx({ deps, userMessage: "그 글 공개해 줘" }), { action: "publish", board: "기말", post: "점검 2" });
    expect(asked.summary || asked.error).toMatch(/글이 3개입니다/);
    // 사용자가 제목을 말했거나 비공개 글이 하나뿐이면 그대로 카드.
    const named = await writePost.propose(ctx({ deps, userMessage: "점검 2 공개해 줘" }), { action: "publish", board: "기말", post: "점검 2" });
    expect(named.input).toMatchObject({ action: "publish", post: "2".repeat(24) });
    const one = await writePost.propose(ctx({ deps: { loadMyPosts: async () => [drafts[0]] }, userMessage: "그 글 공개해 줘" }), { action: "publish", board: "기말", post: "점검 1" });
    expect(one.input).toMatchObject({ action: "publish", post: "1".repeat(24) });
  });

  test("말한 글이 없으면 이름이 비슷한 다른 글을 고르지 않고, 새 글일 수 있다고 알린다(#1757 51R)", async () => {
    const deps = { loadMyPosts: async () => [myPost({ _id: "a".repeat(24), title: "[Muse 시험] 1728 공개 글A" })] };
    const userMessage = "'[Muse 시험] 1728 공개 글B' 글을 공개로 올려 줘.";
    const plan = await writePost.propose(ctx({ deps, userMessage }), { action: "publish", board: "기말", post: "a".repeat(24) });
    expect(plan.input).toBeUndefined();
    expect(plan.summary || plan.error).toMatch(/이름이 다른 「\[Muse 시험\] 1728 공개 글A」.*새 글을 공개로 올리라는 뜻일 수 있다/);
  });

  test("따옴표로 준 제목의 앞을 모델이 잘라 내면 그 제목으로 되돌린다(#1757 51R, 모든 쓰기 도구 공통)", async () => {
    const userMessage = "'\"공개로 전환\" [Muse 시험] 1728 글C' 제목으로 기말 보드에 글 써 줘. 본문은 '제목 안 공개 점검.'";
    const plan = await writePost.propose(ctx({ userMessage }), { action: "create", board: "기말", title: "[Muse 시험] 1728 글C", content: "제목 안 공개 점검." });
    expect(plan.input.title).toBe('"공개로 전환" [Muse 시험] 1728 글C');
    expect(plan.summary).toMatch(/비공개 초안/);
  });

  test("보드 없이 제목만 주면 그 글이 있는 보드를 찾는다(#773)", async () => {
    const other = { _id: "f".repeat(24), name: "3학년 국어" };
    const deps = {
      loadWritableBoards: async () => [board, { _id: "c".repeat(24), name: "2학년 과학" }, other],
      loadMyPosts: async (one) => (one._id === board._id ? [myPost({ title: "기말고사 최종 점검(12/15 업데이트)", isDraft: false })] : []),
    };
    const plan = await writePost.propose(ctx({ deps, userMessage: "「기말고사 최종 점검(12/15 업데이트)」 글을 비공개로 바꿔줘" }), {
      action: "unpublish",
      post: "기말고사 최종 점검(12/15 업데이트)",
    });
    expect(plan.input.board).toBe(board._id);
  });

  test("새 글 카드는 보드와 제목으로 대상을 남겨 같은 글을 다시 부르면 카드 항목을 바꾼다(#788)", async () => {
    const plan = await writePost.propose(ctx(), { action: "create", board: "기말", title: "기말 안내 ", content: "본문" });
    expect(plan.target).toBe(`create:${board._id}:기말안내`);
  });

  describe("#773 공개·비공개 바꾸기와 다른 보드로 옮기기", () => {
    const altBoard = { _id: "d".repeat(24), name: "2학년 과학 Alt Board", school: "s1" };
    const three = (extra = {}) =>
      ctx({
        ...extra,
        deps: {
          loadWritableBoards: async () => [board, { _id: "c".repeat(24), name: "2학년 과학" }, altBoard],
          ...(extra.deps || {}),
        },
      });

    test("비공개 초안을 공개하는 카드는 볼 사람과 새 글 알림을 적고, 이미 공개된 글은 막는다", async () => {
      const plan = await writePost.propose(three({ deps: { newPostAlerts: async () => true } }), {
        action: "publish",
        board: "기말고사 대비",
        post: "범위",
      });
      expect(plan.summary).toBe(
        "「2학년 과학 기말고사 대비」 보드의 비공개 초안 「기말고사 범위 안내」를 공개합니다. 공개하면 보드 구성원 전체가 볼 수 있습니다. 이 보드는 새 글 알림이 켜져 있어 볼 수 있는 사람에게 알림이 갑니다."
      );
      expect(plan.input).toMatchObject({ action: "publish", post: "p".repeat(24), board: board._id });
      const twice = await writePost.propose(three({ deps: { loadMyPosts: async () => [myPost({ isDraft: false })] } }), {
        action: "publish",
        board: "기말",
        post: "범위",
      });
      // 이미 그 상태면 오류가 아니라 이미 된 일이다(#1176: 남은 단계가 "이미 됨"으로 끝나게).
      expect(twice).toEqual({ read: true, same: true, summary: "「기말고사 범위 안내」는 이미 공개된 글입니다. 카드를 만들지 않았습니다." });
    });

    test("#1176 보드 이름 없이 글 id만 주면 그 글이 있는 보드에서 공개 카드를 만든다(남은 단계가 저장한 글 id로 이어 감)", async () => {
      const otherPost = { ...myPost(), _id: "e".repeat(24), title: "다른 글" };
      const deps = { loadMyPosts: async (one) => (one._id === altBoard._id ? [otherPost] : [myPost()]) };
      const plan = await writePost.propose(three({ deps }), { action: "publish", post: "e".repeat(24) });
      expect(plan.error).toBeUndefined();
      expect(plan.input).toMatchObject({ action: "publish", post: "e".repeat(24), board: altBoard._id });
      // 다른 보드 이름을 넣어도 글 id가 대상을 정한다.
      const named = await writePost.propose(three({ deps }), { action: "publish", board: "기말", post: "e".repeat(24) });
      expect(named.input).toMatchObject({ post: "e".repeat(24), board: altBoard._id });
    });

    test("지금 연 글을 비공개로 바꾸는 카드는 읽음 기록이 지워진다고 적고, 누르면 화면과 같은 update를 부른다", async () => {
      const calls = [];
      const postControllers = { update: ok((req) => (calls.push([req.params, req.body]), { post: {} })) };
      const run = three({
        pageContext: { boardId: board._id, postId: "p".repeat(24) },
        deps: { postControllers, loadMyPosts: async () => [myPost({ isDraft: false })] },
      });
      const plan = await writePost.propose(run, { action: "unpublish" });
      expect(plan.summary).toMatch(/^「2학년 과학 기말고사 대비」 보드의 공개된 글 「기말고사 범위 안내」를 비공개로 바꿉니다\. 나만 보게 되고, 읽음 기록이 지워져/);
      const done = await writePost.commit(run, plan.input, { pin: plan.pin });
      expect(calls).toEqual([[{ _id: "p".repeat(24) }, { isDraft: true }]]);
      expect(done.summary).toBe("「기말고사 범위 안내」 글을 비공개로 바꿨습니다.");
      expect(done.refresh).toBe("boards");
    });

    test("옮기기는 말한 이름의 보드로만 가고(「2학년 과학 Alt Board」를 「2학년 과학」으로 고르지 않음), 누르면 옮긴다", async () => {
      const moves = [];
      const run = three({ deps: { postControllers: {}, movePost: async (one) => (moves.push(one), true) } });
      const plan = await writePost.propose(run, { action: "move", board: "기말고사 대비", post: "범위", to: "2학년 과학 Alt Board" });
      expect(plan.summary).toBe(
        "「2학년 과학 기말고사 대비」 보드의 비공개 초안 「기말고사 범위 안내」를 「2학년 과학 Alt Board」 보드로 옮깁니다. 댓글·조회수는 함께 옮겨지고 원래 보드에서는 사라집니다."
      );
      expect(plan.input.to).toBe(altBoard._id);
      const done = await writePost.commit(run, plan.input, { pin: plan.pin });
      expect(moves[0].to._id).toBe(altBoard._id);
      expect(moves[0].from._id).toBe(board._id);
      expect(done.summary).toBe("「기말고사 범위 안내」 글을 「2학년 과학 Alt Board」 보드로 옮겼습니다.");
      expect(done.links[0].path).toBe(`/boards/${altBoard._id}/post/${"p".repeat(24)}`);
      // 흔한 말("보드")만 더 붙인 이름은 그 보드다.
      const plain = await writePost.propose(run, { action: "move", board: "기말고사 대비", post: "범위", to: "2학년 과학 보드" });
      expect(plain.input.to).toBe("c".repeat(24));
    });

    test("#1261 옮길 보드를 말하지 않은 옮기기는 카드 없이 옮길 수 있는 보드만 돌려준다", async () => {
      const plan = await writePost.propose(three(), { action: "move", board: "기말", post: "범위" });
      expect(plan.read).toBe(true);
      expect(plan.pin).toBeUndefined();
      expect(plan.input).toBeUndefined();
      expect(plan.summary).toContain("「2학년 과학 Alt Board」");
      expect(plan.summary).not.toContain("「2학년 과학 기말고사 대비」,");
      expect(plan.summary).toContain("아직 옮기지 않았고 카드도 만들지 않았습니다");
    });

    test("#1261 13라운드 옮길 다른 보드가 없으면 지금 보드를 후보로 적지 않는다", () => {
      const from = { _id: "b".repeat(24), title: "Altsis 개발팀" };
      const none = moveChoices([from], from, { title: "결과" });
      expect(none.choices).toEqual([]);
      expect(none.summary).toContain("0곳");
      expect(none.summary).toContain("후보가 아니니");
      // 17라운드: 이름을 적으면 모델이 그 이름을 후보로 답했다. 이름 없이, 답이 지킬 사실로 0곳.
      expect(none.summary).not.toContain("Altsis 개발팀");
      expect(mustSayLines(none.mustSay)).toEqual(["옮길 수 있는 보드: 0곳"]);
    });

    test("#1261 21라운드 옮길 글을 고르지 못해도(내 글 없음) 오류 대신 후보를 돌려준다", async () => {
      const empty = three({ deps: { loadMyPosts: async () => [] } });
      const plan = await writePost.propose(empty, { action: "move", board: "기말" });
      expect(plan.read).toBe(true);
      expect(plan.error).toBeUndefined();
      expect(plan.summary).toContain("「2학년 과학 Alt Board」");
      expect(plan.summary).toContain("옮길 글은 아직 정하지 못했습니다");
      expect(mustSayLines(plan.mustSay)).toEqual([expect.stringMatching(/^옮길 수 있는 보드: \d+곳/)]);
    });

    test("#1261 17라운드 후보 수는 도구 결과의 answerFacts로 답까지 간다", async () => {
      const plan = await writePost.propose(three(), { action: "move", board: "기말", post: "범위" });
      expect(mustSayLines(plan.mustSay)).toEqual([expect.stringMatching(/^옮길 수 있는 보드: \d+곳/)]);
    });

    test("공개 글을 옮기면 새 보드 구성원이 본다고 적고, 읽을 사람을 지정한 글은 옮기지 않는다", async () => {
      const shown = three({ deps: { loadMyPosts: async () => [myPost({ isDraft: false, isPinned: true })] } });
      const plan = await writePost.propose(shown, { action: "move", board: "기말", post: "범위", to: "Alt Board" });
      expect(plan.summary).toMatch(/옮기면 「2학년 과학 Alt Board」 보드 구성원이 보며 새 글 알림은 가지 않습니다, 공지 고정은 풀립니다\.$/);
      const limited = three({
        deps: { loadMyPosts: async () => [myPost({ permissionRead: { users: [{ userId: "s1", userName: "학생" }] } })] },
      });
      const no = await writePost.propose(limited, { action: "move", board: "기말", post: "범위", to: "Alt Board" });
      expect(no.summary).toMatch(/읽을 사람을 지정한 글이라 옮기지 않습니다/);
      const same = await writePost.propose(three(), { action: "move", board: "기말", post: "범위", to: "기말고사 대비" });
      // 지금 보드를 옮길 곳으로 넣으면 오류 대신 후보(#1261 25라운드: 「하지 않음」 뒤 지금 보드를 후보로 답함).
      expect(same.read).toBe(true);
      expect(same.summary).not.toContain("「2학년 과학 기말고사 대비」,");
      expect(mustSayLines(same.mustSay)).toEqual([expect.stringMatching(/^옮길 수 있는 보드: 2곳: 「/)]);
      expect(mustSayLines(same.mustSay)[0]).not.toContain("기말고사 대비」");
      const lost = await writePost.propose(three(), { action: "move", board: "기말", post: "없는 글", to: "Alt Board" });
      expect(lost.read).toBe(true);
      expect(lost.summary).toContain("옮길 글은 아직 정하지 못했습니다");
    });
  });

  test("학교 관리자는 남의 공개 글 제목을 고치고, 공개 바꾸기·옮기기는 글쓴이만(#1311)", async () => {
    const theirs = myPost({ _id: "a".repeat(24), title: "흐름 공지", isDraft: false, author: "other1", authorName: "관리자" });
    const deps = { loadMyPosts: async () => [theirs] };
    const edit = await writePost.propose(ctx({ deps }), { action: "edit", board: "기말고사 대비", post: "흐름 공지", title: "흐름 공지 - 확인" });
    expect(edit.summary).toMatch(/제목 「흐름 공지」 → 「흐름 공지 - 확인」/);
    expect(edit.summary).toMatch(/관리자 선생님이 쓴 글이라 학교 관리자로 고칩니다/);
    const hide = await writePost.propose(ctx({ deps }), { action: "unpublish", board: "기말고사 대비", post: "흐름 공지" });
    expect(hide.summary).toMatch(/글쓴이만 할 수 있습니다/);
    expect(hide.input).toBeUndefined();
  });
});

describe("공개 바꾸기와 같이 말한 제목·나눈 줄 (#1377 #1378)", () => {
  const ask = "그 글 제목을 '기말고사 범위 안내-수정'으로 바꾸고, 공개로 전환해 줘";
  test("공개 카드에 제목 바꾸기를 같이 담고 저장도 한 번에 한다", async () => {
    const plan = await writePost.propose(ctx({ userMessage: ask }), { action: "publish", board: "기말", post: "범위" });
    expect(plan.summary).toContain("공개합니다. 제목도 「기말고사 범위 안내」 → 「기말고사 범위 안내-수정」으로 바꿉니다.");
    expect(plan.input).toMatchObject({ action: "publish", title: "기말고사 범위 안내-수정" });
    const calls = [];
    const postControllers = { update: ok((req) => (calls.push(req.body), { post: {} })) };
    const done = await writePost.commit(ctx({ deps: { postControllers } }), plan.input, { pin: plan.pin });
    expect(calls[0]).toEqual({ isDraft: false, title: "기말고사 범위 안내-수정" });
    expect(done.summary).toBe("「기말고사 범위 안내」 글을 공개했습니다. 제목은 「기말고사 범위 안내-수정」으로 바꿨습니다.");
  });

  test("이미 공개된 글이어도 제목을 바꾸라고 했으면 카드를 만든다", async () => {
    const published = ctx({ userMessage: ask, deps: { loadMyPosts: async () => [myPost({ isDraft: false })] } });
    const plan = await writePost.propose(published, { action: "publish", board: "기말", post: "범위" });
    expect(plan.same).toBeUndefined();
    expect(plan.summary).toContain("이미 공개된 글이라 공개 상태는 그대로 둡니다. 제목도");
  });

  test("사용자가 나눈 줄은 카드 입력부터 빈 줄로 나뉜다", async () => {
    const plan = await writePost.propose(ctx(), { action: "create", board: "기말", title: "안내", content: "첫째 줄입니다.\n둘째 줄입니다." });
    expect(plan.input.content).toBe("첫째 줄입니다.\n\n둘째 줄입니다.");
  });
});

// #1490: 「본문 끝에 '확인 줄 1628' 한 줄만」에 모델이 그 줄을 넣은 본문 전체와 append를 함께 줘 두 번 들어갔다.
describe("덧붙일 줄이 본문 전체에 이미 있으면", () => {
  test("append를 빼 한 번만 들어간다", () => {
    const post = { content: "오늘은 사과를 샀다. 내일은 바나나를 사겠다." };
    const asked = { action: "edit", content: "오늘은 사과를 샀다. 내일은 바나나를 사겠다.\n\n확인 줄 1628", append: "확인 줄 1628" };
    const data = withLineBreaks(asked);
    expect(data.append).toBeUndefined();
    expect(nextContent(post, data).match(/확인 줄 1628/g)).toHaveLength(1);
    // append만 주거나 다른 줄이면 그대로 덧붙인다.
    expect(nextContent(post, withLineBreaks({ append: "확인 줄 1628" }))).toBe(`${post.content}\n\n확인 줄 1628`);
    expect(withLineBreaks({ content: "새 본문", append: "끝 줄" }).append).toBe("끝 줄");
  });
});
