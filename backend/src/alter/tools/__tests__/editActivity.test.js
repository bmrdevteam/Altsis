import editActivity from "../defs/editActivity.tool.js";
import { findQuestion, planActivityEdit, questionLines } from "../lib/activityEdit.js";
import { isBoardWork } from "../../routing/rules/intent.js";
import { createAgentTools } from "../registry.js";

const user = { _id: "u1", academyId: "acad", userId: "t1", userName: "김선생" };
const board = { _id: "b".repeat(24), name: "2학년 과학" };

const quizForm = (extra = {}) => ({
  _id: "f".repeat(24),
  title: "광합성 단원 확인 퀴즈",
  description: "",
  board: board._id,
  isDraft: true,
  updatedAt: new Date("2026-12-12T01:00:00Z"),
  settings: { quizMode: true },
  fields: [
    { _id: "q1", label: "광합성이 주로 일어나는 세포 소기관은?", type: "radio", options: ["엽록체", "핵", "액포"], correctAnswer: "엽록체", points: 1, order: 0 },
    { _id: "q2", label: "광합성에 필요한 원료 두 가지는?", type: "radio", options: ["이산화 탄소와 물", "산소와 포도당"], correctAnswer: "이산화 탄소와 물", points: 1, order: 1 },
    { _id: "q3", label: "광합성 결과 생기는 물질은?", type: "radio", options: ["포도당과 산소", "물과 질소"], correctAnswer: "포도당과 산소", points: 1, order: 2 },
  ],
  ...extra,
});

const row = (form = quizForm()) => ({ form, board, pick: `${board.name}/${form.title}`, state: form.isDraft ? "비공개" : "공개" });

describe("활동 고치기 계획: 번호·문항 글로 고르고 바꿀 것만 바꾼다", () => {
  test("번호, '2번', 문항 글 일부로 문항을 고른다", () => {
    const fields = quizForm().fields;
    expect(findQuestion(fields, 2).index).toBe(1);
    expect(findQuestion(fields, "3번").index).toBe(2);
    expect(findQuestion(fields, "원료 두 가지").index).toBe(1);
    expect(findQuestion(fields, 9).error).toMatch(/9번 문항이 없습니다/);
    expect(findQuestion(fields, "광합성").error).toMatch(/3개입니다\(1번, 2번, 3번\)/);
  });

  test("보기 하나 더하기: addOptions나 기존과 겹치지 않는 보기 하나는 기존 보기 뒤에 붙인다(#1736)", () => {
    const form = quizForm({ settings: {} });
    const lone = planActivityEdit({ form, edit: { change: [{ question: 1, options: ["리보솜"] }] } });
    expect(lone.error).toBeUndefined();
    expect(lone.fields[0].options).toEqual(["엽록체", "핵", "액포", "리보솜"]);
    expect(lone.changed[0].what).toBe("보기");
    const add = planActivityEdit({ form, edit: { change: [{ question: 1, addOptions: ["리보솜", "골지체"] }] } });
    expect(add.fields[0].options).toEqual(["엽록체", "핵", "액포", "리보솜", "골지체"]);
    expect(planActivityEdit({ form, edit: { change: [{ question: 1, addOptions: ["핵"] }] } }).error).toBe("1번 문항 보기에 이미 있는 것: 「핵」(지금 보기: 엽록체 / 핵 / 액포).");
    // 기존 보기와 겹치는 options는 바꾼 뒤 보기 전체다.
    expect(planActivityEdit({ form, edit: { change: [{ question: 1, options: ["엽록체", "핵"] }] } }).fields[0].options).toEqual(["엽록체", "핵"]);
  });

  test("바꾼 문항은 _id를 그대로 두고(받은 응답이 이어짐), 정답이 보기에 없으면 다시 쓰게 한다", () => {
    const form = quizForm();
    const plan = planActivityEdit({ form, edit: { change: [{ question: 2, options: ["이산화 탄소와 물", "산소와 질소", "포도당과 물"] }] } });
    expect(plan.error).toBeUndefined();
    expect(plan.fields[1]).toMatchObject({ _id: "q2", correctAnswer: "이산화 탄소와 물" });
    expect(plan.fields[1].options).toHaveLength(3);
    expect(plan.changed).toEqual([{ number: 2, label: "광합성에 필요한 원료 두 가지는?", what: "보기" }]);
    const broken = planActivityEdit({ form, edit: { change: [{ question: 1, options: ["미토콘드리아", "핵"] }] } });
    expect(broken.error).toMatch(/1번 문항 정답 「엽록체」가 보기에 없습니다/);
  });

  test("지우기와 더하기는 고치기 전 번호 기준이고, 더한 퀴즈 문항은 1점·새 _id", () => {
    const plan = planActivityEdit({
      form: quizForm(),
      edit: {
        remove: [3],
        add: [{ label: "광합성이 잘 일어나는 조건을 하나 쓰세요", type: "text" }, { label: "빛의 세기가 셀수록 광합성량은?", type: "radio", options: ["늘다가 일정해진다", "줄어든다"], answer: "늘다가 일정해진다" }],
        addAfter: 1,
      },
    });
    expect(plan.error).toBeUndefined();
    expect(plan.fields.map((field) => field._id).slice(0, 1)).toEqual(["q1"]);
    expect(plan.fields).toHaveLength(4);
    expect(plan.fields[1].label).toMatch(/조건을 하나/);
    expect(plan.fields[2]).toMatchObject({ correctAnswer: "늘다가 일정해진다", points: 1 });
    expect(plan.fields[3]._id).toBe("q2");
    expect(plan.fields.map((field) => field.order)).toEqual([0, 1, 2, 3]);
    expect(plan.removed).toEqual([{ number: 3, label: "광합성 결과 생기는 물질은?", id: "q3" }]);
    expect(plan.added.map((one) => one.number)).toEqual([2, 3]);
  });

  test("퀴즈 아닌 활동에 정답, 모두 지우기, 바꿀 것 없음은 막는다", () => {
    const survey = quizForm({ settings: {} });
    expect(planActivityEdit({ form: survey, edit: { change: [{ question: 1, answer: "핵" }] } }).error).toMatch(/퀴즈가 아닌/);
    expect(planActivityEdit({ form: quizForm(), edit: { remove: [1, 2, 3] } }).error).toMatch(/모두 지우면/);
    expect(planActivityEdit({ form: quizForm(), edit: { title: "광합성 단원 확인 퀴즈" } }).error).toMatch(/바꿀 것이 없습니다/);
  });

  test("문항 목록은 번호·형식·보기·정답·배점을 보인다", () => {
    const lines = questionLines(quizForm());
    expect(lines[0]).toBe("1. [객관식] 광합성이 주로 일어나는 세포 소기관은? · 보기: 엽록체 / 핵 / 액포 · 정답: 엽록체 · 1점");
  });
});

describe("edit_activity: 카드와 저장", () => {
  const ctx = (extra = {}) => ({
    user,
    academyId: "acad",
    school: { _id: "s1" },
    ...extra,
    deps: { findEditableActivities: async () => [row()], countFieldAnswers: async () => ({ q3: 4 }), ...(extra.deps || {}) },
  });

  test("활동에 없는 이름이 저장한 관리자 양식이면 양식 화면 바로가기를 준다(#755)", async () => {
    const plan = await editActivity.propose(
      ctx({
        user: { ...user, auth: "admin" },
        deps: {
          findEditableActivities: async () => [],
          findAdminForms: async () => [{ _id: "form1", title: "Muse 시험 신청 양식", type: "timetable" }],
        },
      }),
      { activity: "Muse 시험 신청 양식", add: [{ type: "short", question: "비고" }] }
    );
    expect(plan.error).toBe("ADMIN_FORM");
    expect(plan.summary).toMatch(/관리자 양식\(시간표\)/);
    expect(plan.links).toEqual([{ kind: "page", title: "Muse 시험 신청 양식", path: "/admin/forms/form1", continues: true }]);
  });

  test("관리자가 아니면 관리자 양식을 찾지 않고 활동이 없다고 한다", async () => {
    const plan = await editActivity.propose(
      ctx({ deps: { findEditableActivities: async () => [], findAdminForms: async () => [{ _id: "f", title: "x", type: "print" }] } }),
      { activity: "x", add: [{ type: "short", question: "비고" }] }
    );
    expect(plan.error).toBe("NO_ACTIVITY");
  });

  test("바꿀 것 없이 부르면 문항 목록을 읽기로 돌려준다(카드 없음)", async () => {
    const plan = await editActivity.propose(ctx(), { activity: "광합성" });
    expect(plan.read).toBe(true);
    expect(plan.summary).toMatch(/「2학년 과학」 보드의 「광합성 단원 확인 퀴즈」\(비공개\) 문항입니다/);
    expect(plan.summary).toMatch(/3\. \[객관식\] 광합성 결과 생기는 물질은\?/);
    // 다시 열어 달라는 말에도 쓴다: 저장 상태와 편집 화면 바로가기(#846).
    expect(plan.summary).toContain("(저장됨, 마지막 저장 12월 12일 10:00)");
    expect(plan.links[0].path).toBe(`/boards/${board._id}?form=${"f".repeat(24)}&mode=edit#활동`);
  });

  test("「보드/활동」까지 같은 활동이 여럿이면 문항 수·저장 시각으로 구분하고 id로 다시 부르게 한다(#846)", async () => {
    const first = { ...row(quizForm()), id: "f".repeat(24) };
    const fields = quizForm().fields.slice(0, 2);
    const second = { ...row(quizForm({ _id: "e".repeat(24), fields, updatedAt: new Date("2026-12-12T13:21:00Z") })), id: "e".repeat(24) };
    const plan = await editActivity.propose(ctx({ deps: { findEditableActivities: async () => [second, first] } }), { activity: "광합성 단원 확인 퀴즈" });
    expect(plan.error).toBe("NO_ACTIVITY");
    expect(plan.summary).toContain(`1) 「2학년 과학/광합성 단원 확인 퀴즈」(비공개, 문항 2개, 마지막 저장 12월 12일 22:21): activity "${"e".repeat(24)}"`);
    expect(plan.summary).toContain(`2) 「2학년 과학/광합성 단원 확인 퀴즈」(비공개, 문항 3개, 마지막 저장 12월 12일 10:00): activity "${"f".repeat(24)}"`);
    expect(plan.summary).toContain("고른 활동의 id를 activity에 넣어");
    // 고른 id로 다시 부르면 그 활동만 읽는다.
    const byId = await editActivity.propose(ctx({ deps: { findEditableActivities: async (c, target) => [first, second].filter((r) => r.id === target) } }), { activity: "e".repeat(24) });
    expect(byId.read).toBe(true);
    expect(byId.summary).toContain(`activity는 "${"e".repeat(24)}"`);
  });

  test("카드는 바뀌는 것과 함께 지워질 응답 수를 말하고, 누를 때 쓸 활동 id와 버전을 남긴다", async () => {
    const plan = await editActivity.propose(ctx(), { activity: "광합성", remove: ["결과 생기는"], change: [{ question: 1, points: 2 }] });
    expect(plan.summary).toBe(
      "「2학년 과학」 보드의 「광합성 단원 확인 퀴즈」를 고칩니다: 1번 「광합성이 주로 일어나는 세포 소기관은?」 배점 바꿈, 3번 「광합성 결과 생기는 물질은?」 지움(이 문항에 받은 응답 4개도 함께 지워집니다). 고친 뒤 문항 2개입니다."
    );
    expect(plan.input.activity).toBe("f".repeat(24));
    expect(plan.pin).toBe(`${"f".repeat(24)}:${new Date("2026-12-12T01:00:00Z").getTime()}`);
  });

  test("공개 중인 활동이면 바로 보인다고 알린다", async () => {
    const plan = await editActivity.propose(ctx({ deps: { findEditableActivities: async () => [row(quizForm({ isDraft: false }))] } }), {
      activity: "광합성",
      title: "광합성 확인",
    });
    expect(plan.summary).toMatch(/제목을 「광합성 확인」으로/);
    expect(plan.summary).toMatch(/공개 중인 활동이라 저장하면 응답자에게 바로 보입니다/);
  });

  test("활동 편집 화면이 열려 있으면 화면 초안으로 돌린다", async () => {
    const plan = await editActivity.propose(ctx({ pageContext: { pageType: "activity", boardId: board._id } }), { activity: "광합성", add: [{ label: "느낀 점", type: "text" }] });
    expect(plan.error).toBe("EDITOR_OPEN");
  });

  test("편집 화면에서 「이 양식 다시 열어줘」는 같은 이름 양식이 둘이어도 화면의 활동을 연다(#846 재검증)", async () => {
    const twin = row(quizForm({ _id: "e".repeat(24), fields: [{ _id: "x1", label: "이름", type: "text" }] }));
    const both = [row(), twin];
    const find = async (_ctx, target) => (target === twin.form._id ? [twin] : target === "이 양식" ? [] : both);
    const screen = { pageType: "activity", boardId: board._id, formId: twin.form._id };
    for (const activity of ["이 양식", "광합성 단원 확인 퀴즈"]) {
      const plan = await editActivity.propose(ctx({ pageContext: screen, deps: { findEditableActivities: find } }), { activity });
      expect(plan.read).toBe(true);
      expect(plan.summary).toContain("지금 화면에 연 활동");
      expect(plan.summary).toMatch(/\n1\. .*이름/);
      expect(plan.links[0].path).toContain(twin.form._id);
    }
    // 문항을 바꾸면 여전히 화면 초안으로 돌린다.
    const edit = await editActivity.propose(ctx({ pageContext: screen, deps: { findEditableActivities: find } }), { activity: "이 양식", order: [1] });
    expect(edit.error).toBe("EDITOR_OPEN");
    // 제목·설명만이면 마감처럼 카드로 저장한다. 열린 화면은 바뀐 항목만 다시 읽는다(#1222 45R).
    const desc = await editActivity.propose(ctx({ pageContext: screen, deps: { findEditableActivities: find } }), { activity: "이 양식", description: "45R 설명" });
    expect(desc.error).toBeUndefined();
    expect(desc.input.activity).toBe(twin.form._id);
  });

  test("같은 이름이 여럿이면 보드/활동으로 다시 부르게 한다", async () => {
    const other = row(quizForm({ _id: "e".repeat(24) }));
    const plan = await editActivity.propose(ctx({ deps: { findEditableActivities: async () => [row(), { ...other, pick: "3반/광합성 단원 확인 퀴즈" }] } }), {
      activity: "광합성",
      remove: [1],
    });
    expect(plan.error).toBe("NO_ACTIVITY");
    expect(plan.summary).toMatch(/같은 이름의 활동이 2개/);
  });

  test("누르면 화면 저장 API에 새 문항 목록을 넘기고, 그사이 바뀌었으면 저장하지 않는다", async () => {
    const calls = [];
    const updateForm = async (req, res) => {
      calls.push(req);
      res.status(200).send({ form: {} });
    };
    const pin = `${"f".repeat(24)}:${new Date("2026-12-12T01:00:00Z").getTime()}`;
    const done = await editActivity.commit(ctx({ deps: { updateForm } }), { activity: "f".repeat(24), remove: [3] }, { pin });
    expect(calls[0].params._id).toBe("f".repeat(24));
    expect(calls[0].body.fields.map((field) => field._id)).toEqual(["q1", "q2"]);
    expect(calls[0].body.title).toBeUndefined();
    expect(done.summary).toBe("「광합성 단원 확인 퀴즈」를 고쳤습니다(문항 1개 지움).");
    expect(done.links[0].path).toMatch(/form=f{24}&mode=edit/);
    await expect(
      editActivity.commit(ctx({ deps: { updateForm } }), { activity: "f".repeat(24), remove: [3] }, { pin: "f:1" })
    ).rejects.toMatchObject({ code: "CHANGED_SINCE_CARD" });
  });
});

describe("보드 도구는 보드·활동 턴에만 싣는다", () => {
  test("말·앞 사용자 말·화면으로 보드 일을 알아본다", () => {
    expect(isBoardWork({ message: "2학년 과학 퀴즈 3번 보기 바꿔 줘" })).toBe(true);
    expect(isBoardWork({ message: "그거 하나 더 넣어 줘", history: [{ role: "user", content: "설문 만들어 줘" }] })).toBe(true);
    expect(isBoardWork({ message: "이거 고쳐 줘", pageContext: { pageType: "board-chat" } })).toBe(true);
    expect(isBoardWork({ message: "내일 일정 알려 줘" })).toBe(false);
    expect(isBoardWork({ message: "회의록 써 줘", history: [{ role: "assistant", content: "보드에 올렸어요" }] })).toBe(false);
  });

  test("보드 일이 아닌 턴에는 활동 만들기·고치기를 싣지 않는다", () => {
    const names = (deps) => createAgentTools(deps).map((tool) => tool.name);
    expect(names({ boardWork: false })).not.toEqual(expect.arrayContaining(["create_activity"]));
    expect(names({ boardWork: false })).not.toContain("edit_activity");
    expect(names({ boardWork: true })).toEqual(expect.arrayContaining(["create_activity", "edit_activity"]));
  });
});
