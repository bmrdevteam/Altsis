import { expectCardSaid } from "./helpers/cardSaid.js";
import manageBoard from "../defs/manageBoard.tool.js";
import { createAgentTools } from "../registry.js";
import { isBoardWork } from "../../routing/rules/intent.js";

const user = { _id: "u1", academyId: "acad", userId: "t1", userName: "김선생" };
const boardRow = (extra = {}) => ({
  _id: "b".repeat(24),
  name: "2학년 과학",
  school: "s1",
  contentViewMode: "table",
  updatedAt: new Date("2026-12-12T01:00:00Z"),
  members: { users: [{ user: "p1", userId: "kim01", userName: "김하늘" }] },
  writers: { users: [] },
  ...extra,
});

const people = {
  김하늘: { user: "p1", userId: "kim01", userName: "김하늘", role: "student", grade: "2" },
  이바다: { user: "p2", userId: "lee01", userName: "이바다", role: "student", grade: "2" },
  lee01: { user: "p2", userId: "lee01", userName: "이바다", role: "student", grade: "2" },
};

const ok = (body) => async (req, res) => res.status(200).send(body(req));

const ctx = (extra = {}) => ({
  user,
  academyId: "acad",
  school: { _id: "s1" },
  seasonId: "season1",
  pageContext: {},
  ...extra,
  deps: {
    loadManagedBoards: async () => [boardRow()],
    findRecipient: async ({ query }) => (people[query] ? { match: people[query], candidates: [] } : { candidates: [] }),
    isBoardNotificationEnabled: async () => false,
    ...(extra.deps || {}),
  },
});

describe("보드 관리: 만들기·고치기·사람 넣고 빼기", () => {
  test("없는 보드를 고치려 하면, 새로 만들라는 말이었을 때 create로 다시 부르게 알린다(rg-steps-board-three)", async () => {
    const missing = await manageBoard.propose(
      ctx({ deps: { loadManagedBoards: async () => [boardRow(), boardRow({ _id: "b2", name: "3학년 국어" })] } }),
      { action: "edit", board: "단계 보드", description: "단계 점검" }
    );
    expect(missing.error).toBe("INVALID_INPUT");
    expect(missing.summary).toMatch(/관리하는 보드가 없습니다/);
    expect(missing.guide).toMatch(/action create로 지금 다시 부르세요/);
  });

  test("만들기 카드는 범위·보기·관리자를 적고, 사람은 만든 뒤에 넣게 한다", async () => {
    const plan = await manageBoard.propose(ctx(), { action: "create", name: "3학년 국어", scope: "season" });
    expectCardSaid(plan, "manage_board");
    expect(plan.summary).toBe("「3학년 국어」를 새 보드로 만듭니다(이번 학기만, 보기 표). 구성원이 없어 나와 학교 관리자만 볼 수 있습니다(비공개).");
    // #1099: 기간(학교·학기)을 보는 사람으로 읽지 않게, 기본은 학기 구분 없음이고 늘 비공개라고 적는다.
    const plain = await manageBoard.propose(ctx(), { action: "create", name: "검증 보드" });
    expect(plain.summary).toMatch(/학기 구분 없음.*나와 학교 관리자만 볼 수 있습니다\(비공개\)/);
    expect(plain.summary).not.toMatch(/학교 전체/);
    // #1925: 저장되는 설명을 요약과 카드에 적는다.
    const described = await manageBoard.propose(ctx(), { action: "create", name: "53R 보드", description: "53R 뮤즈 시나리오 점검용" });
    expect(described.summary).toContain("설명 「53R 뮤즈 시나리오 점검용」");
    expect(described.card.fields).toEqual(expect.arrayContaining([{ label: "보드 이름", value: "53R 보드" }, { label: "설명", value: "53R 뮤즈 시나리오 점검용" }]));
    const mixed = await manageBoard.propose(ctx(), { action: "create", name: "국어", people: ["김하늘"] });
    expect(mixed.summary).toMatch(/만든 뒤에 사람을/);
    // #1927: 만들 이름을 board 칸에 적어도 그 이름으로 만든다(되돌려 다시 부르면 남은 단계가 빠졌다).
    const inBoard = await manageBoard.propose(ctx(), { action: "create", board: "[측정] 단계 보드", description: "단계 점검" });
    expect(inBoard.summary).toMatch(/^「\[측정\] 단계 보드」를 새 보드로 만듭니다/);
    expect(inBoard.input).toMatchObject({ action: "create", name: "[측정] 단계 보드", description: "단계 점검" });
    expect(inBoard.input.board).toBeUndefined();
  });

  test("이름 바꾸기는 지금 이름과 다를 때만, 기본 보드는 막는다", async () => {
    const plan = await manageBoard.propose(ctx(), { action: "edit", board: "과학", name: "2학년 과학 탐구" });
    expect(plan.summary).toBe("「2학년 과학」 보드의 이름을 「2학년 과학 탐구」로 바꿉니다.");
    expect(plan.pin).toMatch(/^b+:\d+$/);
    const same = await manageBoard.propose(ctx(), { action: "edit", board: "과학", name: "2학년 과학" });
    expect(same.summary).toMatch(/이름이 이미 그 이름입니다\. 바꿀 것이 없어/);
    const fixed = await manageBoard.propose(ctx({ deps: { loadManagedBoards: async () => [boardRow({ isDefault: true })] } }), {
      action: "edit",
      name: "새 이름",
    });
    expect(fixed.summary).toMatch(/기본 보드는 이름을/);
    // #1925: 바뀌는 설명은 새 글 그대로 요약과 카드에 적는다.
    const told = await manageBoard.propose(ctx(), { action: "edit", board: "과학", description: "탐구 수업 기록" });
    expect(told.summary).toContain("설명을 「탐구 수업 기록」으로");
    expect(told.card.fields).toContainEqual({ label: "새 설명", value: "탐구 수업 기록" });
  });

  test("보드를 공개하라는 말을 보기·설명 고치기로 바꾸지 않는다(#1975)", async () => {
    const publish = (message) => ctx({ userMessage: message });
    const view = await manageBoard.propose(publish("「과학」 보드를 공개로 바꾸고, 「목록 글」도 공개해 줘."), { action: "edit", board: "과학", view: "blog" });
    expect(view.summary).toMatch(/공개·비공개 스위치가 없습니다/);
    const desc = await manageBoard.propose(publish("「목록 글」에 댓글 「첫 댓글」을 달고, 보드를 공개로 바꿔 줘."), { action: "edit", board: "과학", description: "공개 보드" });
    expect(desc.summary).toMatch(/설명을 바꾸라고 하지 않았으니/);
    // 말한 보기·설명은 그대로 고친다.
    const asked = await manageBoard.propose(publish("보드를 글 목록 보기로 바꾸고 공개해 줘"), { action: "edit", board: "과학", view: "blog" });
    expect(asked.summary).toMatch(/보기 방식을 글 목록으로/);
  });

  test("구성원 넣기는 이미 있는 사람을 건너뛰고, 초대 알림이 가는지 카드에 적는다", async () => {
    const plan = await manageBoard.propose(ctx({ deps: { isBoardNotificationEnabled: async () => true } }), {
      action: "addMembers",
      people: ["김하늘", "이바다"],
    });
    expect(plan.summary).toBe(
      "「2학년 과학」 보드에 1명을 구성원으로 넣습니다: 이바다 학생 2학년. 넣은 사람에게 보드 초대 알림이 갑니다. 김하늘은 이미 있어 건너뜁니다."
    );
    expect(plan.input.people).toEqual(["김하늘", "이바다"]);
    expect(plan.pin).toMatch(/\|1:[0-9a-f]{12}$/);
    const none = await manageBoard.propose(ctx(), { action: "addMembers", people: ["박구름"] });
    expect(none.summary).toMatch(/「박구름」을 이번 학기 등록자에서 찾지 못했습니다/);
  });

  test("수업 수강생 전원은 코드가 수강 기록에서 읽고, 이미 있는 사람·나는 건너뛴다", async () => {
    const roster = {
      course: { _id: "c1", classTitle: "2학년 과학" },
      rows: [people.김하늘, people.이바다, { user: "u1", userId: "t1", userName: "김선생", role: "teacher" }],
      more: false,
    };
    const plan = await manageBoard.propose(ctx({ deps: { loadCourseRoster: async () => roster } }), { action: "addMembers", course: "과학" });
    expect(plan.summary).toBe(
      "「2학년 과학」 보드에 「2학년 과학」 수강생 1명을 구성원으로 넣습니다: 이바다 학생 2학년. 이 보드는 초대 알림이 꺼져 있어 알림은 가지 않습니다. 김하늘은 이미 있어 건너뜁니다."
    );
    const many = {
      ...roster,
      rows: [1, 2, 3].map((n) => ({ user: `q${n}`, userId: `hong0${n}`, userName: `홍길동0${n}`, role: "student", grade: "2" })),
    };
    const grouped = await manageBoard.propose(ctx({ deps: { loadCourseRoster: async () => many } }), { action: "addMembers", course: "과학" });
    // 모두 같은 역할·학년이면 끝에 한 번만 적는다.
    expect(grouped.summary).toMatch(/넣습니다: 홍길동01, 홍길동02, 홍길동03\(모두 학생 2학년\)\./);
    const removing = await manageBoard.propose(ctx(), { action: "removeMembers", course: "과학" });
    expect(removing.summary).toMatch(/빼기는 사람 이름/);
  });

  test("#1159 학년·반 학생 전원은 코드가 학기 등록에서 읽는다(수업이 없어도)", async () => {
    const rows = [1, 2].map((n) => ({ user: `g${n}`, userId: `love0${n}`, userName: `사랑0${n}`, role: "student", grade: "2" }));
    const loadGradeRoster = async (one, said) => ({ rows, more: false, label: `${said}학년` });
    const plan = await manageBoard.propose(ctx({ deps: { loadGradeRoster } }), { action: "addMembers", grade: "2" });
    expect(plan.summary).toMatch(/「2학년 과학」 보드에 2학년 학생 2명을 구성원으로 넣습니다: 사랑01, 사랑02\(모두 학생 2학년\)\./);
    expect(plan.input.grade).toBe("2");
    const missing = await manageBoard.propose(ctx({ deps: { loadGradeRoster: async () => ({ error: "이번 학기 3학년 학생이 없습니다." }) } }), { action: "addMembers", grade: "3" });
    expect(missing.summary).toMatch(/3학년 학생이 없습니다/);
    const removing = await manageBoard.propose(ctx(), { action: "removeMembers", grade: "2" });
    expect(removing.summary).toMatch(/빼기는 사람 이름/);
  });

  test("빼기는 그 보드 명단에서 찾고 글쓴이 권한도 빠진다고 적는다", async () => {
    const plan = await manageBoard.propose(ctx(), { action: "removeMembers", people: ["하늘"] });
    expect(plan.summary).toBe("「2학년 과학」 보드에서 1명을 뺍니다: 김하늘. 글쓴이 권한도 함께 빠지고, 이미 낸 응답은 남습니다.");
    const missing = await manageBoard.propose(ctx(), { action: "removeWriters", people: ["김하늘"] });
    expect(missing.summary).toMatch(/이 보드 글쓴이에 없습니다/);
  });

  test("#1317 명단 줄이 몽구스 하위 문서처럼 값을 프로토타입에 두어도 빼기 카드를 누르면 저장된다", async () => {
    // 몽구스 문서는 값을 게터로 두어 펼치면({...row}) userId가 빠진다. 카드와 저장이 같은 사람으로 셈해야 한다.
    class Row {
      constructor(data) {
        Object.defineProperty(this, "_doc", { value: data });
      }
      get user() { return this._doc.user; }
      get userId() { return this._doc.userId; }
      get userName() { return this._doc.userName; }
    }
    const rows = [new Row({ user: "p1", userId: "kim01", userName: "김하늘" }), new Row({ user: "p2", userId: "lee01", userName: "이바다" })];
    const calls = [];
    const deps = {
      loadManagedBoards: async () => [boardRow({ members: { users: rows } })],
      boardControllers: { removeMemberUser: ok((req) => (calls.push(req.query), { board: {} })) },
    };
    const plan = await manageBoard.propose(ctx({ deps }), { action: "removeMembers", people: ["김하늘", "이바다"] });
    expect(plan.summary).toMatch(/2명을 뺍니다: 김하늘, 이바다/);
    const done = await manageBoard.commit(ctx({ deps }), plan.input, { pin: plan.pin });
    expect(calls).toEqual([{ userId: "kim01" }, { userId: "lee01" }]);
    expect(done.summary).toMatch(/2명을 구성원에서 뺐습니다/);
  });

  test("누르면 화면과 같은 컨트롤러를 같은 사용자로 부르고, 카드 뒤 보드가 바뀌면 멈춘다", async () => {
    const calls = [];
    const boardControllers = {
      create: ok((req) => (calls.push(["create", req.body]), { board: { _id: "n".repeat(24) } })),
      update: ok((req) => (calls.push(["update", req.params, req.body]), { board: {} })),
      addMemberUser: ok((req) => (calls.push(["add", req.body]), { board: {} })),
    };
    const made = await manageBoard.commit(ctx({ deps: { boardControllers } }), { action: "create", name: "3학년 국어", scope: "season" });
    expect(calls[0]).toEqual(["create", { school: "s1", name: "3학년 국어", description: "", scope: "season", season: "season1" }]);
    expect(made.links[0].path).toBe(`/boards/${"n".repeat(24)}`);

    const plan = await manageBoard.propose(ctx(), { action: "addMembers", people: ["이바다"] });
    await manageBoard.commit(ctx({ deps: { boardControllers } }), plan.input, { pin: plan.pin });
    expect(calls[1]).toEqual(["add", { user: "p2", userId: "lee01", userName: "이바다" }]);
    // 카드 뒤 명단이 달라지면(이바다가 이미 들어옴) 저장하지 않는다.
    const joined = ctx({ deps: { boardControllers, loadManagedBoards: async () => [boardRow({ members: { users: [people.김하늘, people.이바다] } })] } });
    await expect(manageBoard.commit(joined, { action: "addMembers", board: "b".repeat(24), people: ["이바다", "김하늘"] }, { pin: plan.pin })).rejects.toThrow(/명단이 바뀌었습니다|넣을 사람/);

    const edited = await manageBoard.commit(ctx({ deps: { boardControllers } }), { action: "edit", board: "b".repeat(24), name: "2학년 과학 탐구", view: "blog" });
    expect(edited.summary).toBe("「2학년 과학 탐구」 보드를 고쳤습니다(이름 「2학년 과학」 → 「2학년 과학 탐구」, 보기 글 목록).");
    expect(edited.links[0].title).toBe("「2학년 과학 탐구」 열기");

    await expect(manageBoard.commit(ctx({ deps: { boardControllers } }), { action: "edit", board: "b".repeat(24), name: "새 이름" }, { pin: "b:1" })).rejects.toThrow(
      /카드를 만든 뒤 보드가 바뀌었습니다/
    );
  });

  test("저장 뒤 다시 읽기(#879): 보드를 다시 읽어 새 보드·이름·보기·설정·사람을 본다", async () => {
    const boardControllers = {
      create: ok(() => ({ board: { _id: "n".repeat(24) } })),
      update: ok(() => ({ board: {} })),
      addMemberUser: ok(() => ({ board: {} })),
    };
    const run = ctx({ deps: { boardControllers } });
    const made = await manageBoard.commit(run, { action: "create", name: "3학년 국어" });
    expect(made.expect).toEqual({ board: "n".repeat(24), name: "3학년 국어" });
    expect(await manageBoard.verify(run, { action: "create" }, made)).toEqual({ ok: false, note: "보드를 다시 찾지 못했습니다." });
    const withNew = ctx({ deps: { loadManagedBoards: async () => [boardRow(), boardRow({ _id: "n".repeat(24), name: "3학년 국어" })] } });
    expect(await manageBoard.verify(withNew, { action: "create" }, made)).toEqual({ ok: true });

    const edit = { action: "edit", board: "b".repeat(24), name: "2학년 과학 탐구", view: "blog", chat: false };
    const edited = await manageBoard.commit(run, edit);
    expect(await manageBoard.verify(run, edit, edited)).toEqual({ ok: false, note: "보드가 요청대로 바뀌지 않았습니다." });
    const after = ctx({ deps: { loadManagedBoards: async () => [boardRow({ name: "2학년 과학 탐구", contentViewMode: "blog", chatEnabled: false })] } });
    expect(await manageBoard.verify(after, edit, edited)).toEqual({ ok: true });

    const plan = await manageBoard.propose(ctx(), { action: "addMembers", people: ["이바다"] });
    const added = await manageBoard.commit(run, plan.input, { pin: plan.pin });
    expect(added.expect).toEqual({ board: "b".repeat(24), users: ["p2"] });
    expect((await manageBoard.verify(run, plan.input, added)).ok).toBe(false);
    const joined = ctx({ deps: { loadManagedBoards: async () => [boardRow({ members: { users: [people.김하늘, people.이바다] } })] } });
    expect(await manageBoard.verify(joined, plan.input, added)).toEqual({ ok: true });
    expect(await manageBoard.verify(run, { action: "removeMembers" }, { expect: { board: "b".repeat(24), users: ["p2"] } })).toEqual({ ok: true });
  });

  test("채팅·알림은 지금 값과 다른 것만 카드에 적고, 학교에서 꺼진 알림은 알리고, 저장은 나머지 알림을 그대로 둔다", async () => {
    const board = boardRow({ chatEnabled: true, notificationEvents: { newPost: false, boardInvitation: true, formDeadlineCalendar: false } });
    const deps = { loadManagedBoards: async () => [board], loadSchoolBoardNotify: async () => ({ newPost: true, formDeadlineCalendar: false }) };
    const plan = await manageBoard.propose(ctx({ deps }), {
      action: "edit",
      chat: false,
      notify: { newPost: true, invitation: true, deadlineCalendar: true },
    });
    expect(plan.summary).toBe(
      "「2학년 과학」 보드 설정: 보드 채팅 끔, 새 게시글 알림 켬, 양식 마감 일정 등록 켬. 앞으로 새 글이 올라오면 구성원에게 알림이 갑니다. 양식 마감 일정 등록은 학교 설정에서 꺼져 있어 켜도 알림이 가지 않습니다."
    );
    const same = await manageBoard.propose(ctx({ deps }), { action: "edit", chat: true, notify: { invitation: true } });
    expect(same.summary).toBe("「2학년 과학」 보드의 보드 채팅은 이미 켜져 있습니다, 보드 초대 알림은 이미 켜져 있습니다. 바꿀 것이 없어 카드를 만들지 않았습니다.");

    const calls = [];
    const boardControllers = { update: ok((req) => (calls.push(req.body), { board: {} })) };
    const done = await manageBoard.commit(ctx({ deps: { ...deps, boardControllers } }), plan.input, { pin: plan.pin });
    expect(calls[0]).toEqual({
      chatEnabled: false,
      notificationEvents: { newPost: true, boardInvitation: true, altFormApprovalRequest: false, altFormApprovalResult: false, formDeadlineCalendar: true },
    });
    expect(done.summary).toBe("「2학년 과학」 보드를 고쳤습니다(보드 채팅 끔, 새 게시글 알림 켬, 양식 마감 일정 등록 켬).");
  });

  test("복제 카드는 옮겨 담을 활동·글 수와 비공개, 구성원 그룹을 적고, 누르면 화면 복제 API를 부른다", async () => {
    const deps = { countBoardContents: async () => ({ forms: 3, posts: 2 }) };
    const plan = await manageBoard.propose(ctx({ deps }), { action: "duplicate", board: "과학" });
    expect(plan.summary).toBe(
      "「2학년 과학」 보드를 「2학년 과학 (복사)」로 복제합니다: 활동 3개와 글 2개를 모두 비공개로 옮겨 담고, 응답·댓글은 옮기지 않습니다. 나만 관리자이고 따로 넣은 구성원 명단은 옮기지 않아 아직 나만 있습니다."
    );
    expect(plan.input.name).toBe("2학년 과학 (복사)");
    const grouped = await manageBoard.propose(
      ctx({ deps: { ...deps, loadManagedBoards: async () => [boardRow({ members: { groups: { student: true }, users: [] } })] } }),
      { action: "duplicate", name: "2027 2학년 과학" }
    );
    expect(grouped.summary).toMatch(/「2027 2학년 과학」으로 복제합니다.*구성원은 원본처럼 학생 전체이고/);

    const calls = [];
    const boardControllers = { duplicate: ok((req) => (calls.push([req.params, req.body]), { board: { _id: "n".repeat(24) } })) };
    const done = await manageBoard.commit(ctx({ deps: { boardControllers } }), plan.input, { pin: plan.pin });
    expect(calls[0]).toEqual([{ _id: "b".repeat(24) }, { name: "2학년 과학 (복사)", copyForms: true, copyPosts: true }]);
    expect(done.summary).toMatch(/「2학년 과학」을 「2학년 과학 \(복사\)」로 복제했습니다\. 활동과 글은 비공개로/);
    expect(done.links[0].path).toBe(`/boards/${"n".repeat(24)}`);
  });

  test("\"글은 빼고 활동만\"이면 bring으로 활동만 옮기고, 옮길 활동이 없으면 카드가 그 사실을 먼저 말한다", async () => {
    const deps = { countBoardContents: async () => ({ forms: 0, posts: 1 }) };
    const plan = await manageBoard.propose(ctx({ deps }), { action: "duplicate", board: "과학", bring: ["forms"] });
    expect(plan.summary).toBe(
      "「2학년 과학」 보드를 「2학년 과학 (복사)」로 복제합니다: 원본에 옮길 활동이 없어 그 부분은 빈 채로 만들어집니다. 활동 0개만 비공개로 옮겨 담고, 글 1개는 옮기지 않으며, 응답·댓글은 옮기지 않습니다. 나만 관리자이고 따로 넣은 구성원 명단은 옮기지 않아 아직 나만 있습니다."
    );
    expect(plan.input.bring).toEqual(["forms"]);
    const calls = [];
    const boardControllers = { duplicate: ok((req) => (calls.push(req.body), { board: { _id: "n".repeat(24) } })) };
    const done = await manageBoard.commit(ctx({ deps: { boardControllers } }), plan.input, { pin: plan.pin });
    expect(calls[0]).toEqual({ name: "2학년 과학 (복사)", copyForms: true, copyPosts: false });
    expect(done.summary).toMatch(/활동은 비공개로 담겨 있어, 확인한 뒤 공개하면 됩니다\. 글은 옮기지 않았습니다\./);
  });

  test("보드 이름이 없으면 지금 연 보드를 고른다(보드 화면이 보드 id를 알림)", async () => {
    const other = boardRow({ _id: "c".repeat(24), name: "2학년 과학 기말고사 대비", members: { users: [] } });
    const both = { loadManagedBoards: async () => [boardRow(), other] };
    const asked = await manageBoard.propose(ctx({ deps: both }), { action: "addMembers", people: ["이바다"] });
    expect(asked.summary).toMatch(/어느 보드인지/);
    const open = await manageBoard.propose(ctx({ deps: both, pageContext: { pageType: "board", boardId: "c".repeat(24) } }), {
      action: "addMembers",
      people: ["이바다"],
    });
    expect(open.summary).toMatch(/^「2학년 과학 기말고사 대비」 보드에 1명을/);
    expect(isBoardWork({ message: "학생들 다 넣어 줘", pageContext: { pageType: "board" } })).toBe(true);
  });

  test("보드·활동 이야기가 아닌 턴에는 싣지 않는다", () => {
    const names = (deps) => createAgentTools(deps).map((tool) => tool.name);
    expect(names({})).toContain("manage_board");
    expect(names({ boardWork: false })).not.toContain("manage_board");
  });
});
