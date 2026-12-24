import { expectCardSaid } from "./helpers/cardSaid.js";
import { saidOf } from "../../core/say.js";
import manageForm from "../defs/manageForm.tool.js";

// #825 #828: 관리자 양식 하나의 이름 바꾸기·복사는 본문 초안이나 게시판 복제가 아니라 그 양식 하나를 다룬다.
const manager = { _id: "u1", academyId: "acad", auth: "member", schools: [{ school: "s1", schoolAuth: "manager" }] };
const member = { ...manager, schools: [{ school: "s1", schoolAuth: "member" }] };
const FORMS = [
  { _id: "a".repeat(24), title: "Muse 시험 신청 양식", type: "timetable", archived: false, data: [{ k: 1 }], updatedAt: new Date("2026-12-12T00:00:00Z") },
  { _id: "b".repeat(24), title: "2학기 강의계획서", type: "syllabus", archived: false, data: [], updatedAt: new Date("2026-12-11T00:00:00Z") },
  { _id: "c".repeat(24), title: "다른 학교 양식", type: "print", school: "s9", archived: false, data: [] },
];
const ok = (calls, name, body = {}) => async (req, res) => (calls.push([name, req.params?._id, req.body]), res.status(200).send(body));

const ctx = (user = manager, extra = {}) => ({
  user,
  academyId: "acad",
  userMessage: "",
  pageContext: {},
  ...extra,
  deps: {
    loadAdminForms: async () => FORMS,
    loadAdminForm: async (id) => FORMS.find((row) => row._id === id),
    ...(extra.deps || {}),
  },
});

describe("관리자 양식 다루기", () => {
  test("이름 바꾸기는 제목만 바꾸고 본문은 그대로 보낸다", async () => {
    const calls = [];
    const run = ctx(manager, { deps: { formControllers: { update: ok(calls, "update", { form: { _id: "a".repeat(24), title: "[Muse 시험] 신청 양식 2" } }) } } });
    const plan = await manageForm.propose(run, { action: "rename", form: "Muse 시험 신청 양식", name: "[Muse 시험] 신청 양식 2" });
    expectCardSaid(plan, "manage_form");
    expect(plan.summary).toBe("시간표 양식 「Muse 시험 신청 양식」의 이름을 「[Muse 시험] 신청 양식 2」로 바꿉니다. 본문·권한은 그대로입니다.");
    // 요약 글자는 그대로이고 종류와 값이 붙는다(다른 언어 화면용)
    expect(saidOf(plan.summary)).toEqual({ key: "say.summary.formRename", params: { title: "Muse 시험 신청 양식", name: "[Muse 시험] 신청 양식 2" } });
    const done = await manageForm.commit(run, plan.input, { pin: plan.pin });
    expect(calls).toEqual([["update", "a".repeat(24), { title: "[Muse 시험] 신청 양식 2", data: [{ k: 1 }] }]]);
    expect(done.links[0].path).toBe(`/admin/forms/${"a".repeat(24)}`);
  });

  test("복사는 그 양식 하나만, 보드는 건드리지 않는다고 말한다", async () => {
    const calls = [];
    const run = ctx(manager, { deps: { formControllers: { copy: ok(calls, "copy", { form: { _id: "d".repeat(24), title: "Muse 시험 신청 양식의 사본" } }) } } });
    const plan = await manageForm.propose(run, { action: "copy", form: "Muse 시험 신청" });
    expect(plan.summary).toContain("하나만 복사해 「Muse 시험 신청 양식의 사본」 양식을 만듭니다");
    expect(plan.summary).toContain("보드나 다른 양식은 건드리지 않습니다");
    await manageForm.commit(run, plan.input, { pin: plan.pin });
    expect(calls).toEqual([["copy", "a".repeat(24), {}]]);
  });

  test("복사에 설명·마감이 같이 오면 복사는 하고, 넣지 않는 부분을 카드와 결과에 적는다(#1183)", async () => {
    const calls = [];
    const run = ctx(manager, { deps: { formControllers: { copy: ok(calls, "copy", { form: { _id: "d".repeat(24), title: "Muse 시험 신청 양식의 사본" } }) } } });
    const plan = await manageForm.propose(run, { action: "copy", form: "Muse 시험 신청", description: "12월15일 저녁 점검용", deadline: "12월 20일" });
    expect(plan.summary).toContain("하나만 복사해");
    expect(plan.summary).toContain("사본 설명 「12월15일 저녁 점검용」은 넣지 않습니다(관리자 양식에는 설명 칸이 없음)");
    expect(plan.summary).toContain("마감은 정하지 않습니다");
    const done = await manageForm.commit(run, plan.input, { pin: plan.pin });
    expect(done.readBack).toContain("사본 설명 「12월15일 저녁 점검용」은 넣지 않았습니다");
    expect(calls).toEqual([["copy", "a".repeat(24), {}]]);
  });

  test("저장 뒤 다시 읽기(#879): 이름·보관 상태·사본을 다시 읽어 본다", async () => {
    const run = ctx(manager, { deps: { formControllers: { update: ok([], "update"), archive: ok([], "archive") } } });
    const renamed = await manageForm.commit(run, { action: "rename", form: "a".repeat(24), name: "새 이름" });
    expect(renamed.expect).toEqual({ id: "a".repeat(24), title: "새 이름" });
    expect(await manageForm.verify(run, {}, renamed)).toEqual({ ok: false, note: "양식 이름이 요청과 다릅니다." });
    expect(await manageForm.verify(run, {}, { expect: { id: "a".repeat(24), title: "Muse 시험 신청 양식" } })).toEqual({ ok: true });
    const archived = await manageForm.commit(run, { action: "archive", form: "b".repeat(24) });
    expect(await manageForm.verify(run, {}, archived)).toEqual({ ok: false, note: "양식 보관 상태가 요청과 다릅니다." });
    expect(await manageForm.verify(run, {}, { expect: { id: "d".repeat(24) } })).toEqual({ ok: false, note: "양식을 다시 찾지 못했습니다." });
    expect(await manageForm.verify(run, {}, {})).toBeNull();
  });

  test("같은 이름이 있으면 카드를 만들지 않고, 지금 연 양식을 '이 양식'으로 집는다", async () => {
    const dup = await manageForm.propose(ctx(), { action: "rename", form: "Muse", name: "2학기 강의계획서" });
    expect(dup.summary).toMatch(/같은 이름의 양식 「2학기 강의계획서」가 이미 있습니다/);
    const open = await manageForm.propose(ctx(manager, { userMessage: "이 양식 보관해 줘", pageContext: { formId: "b".repeat(24) } }), { action: "archive" });
    expect(open.summary).toContain("「2학기 강의계획서」를 보관합니다");
  });

  test("#1222 설명·마감은 이름이 아니다: 카드 없이 갈 곳만 알리고 제목은 그대로", async () => {
    const out = await manageForm.propose(ctx(), {
      action: "rename",
      form: "Muse 시험 신청 양식",
      name: "12월15일 밤 설명입니다.",
      description: "12월15일 밤 설명입니다.",
      deadline: "2026-12-20 23:59",
    });
    expect(out.read).toBe(true);
    expect(out.input).toBeUndefined();
    expect(out.summary).toContain("따로 설명 칸이 없습니다");
    expect(out.summary).toContain("마감이 없어 정할 수 없습니다");
    expect(out.summary).toContain("이름 바꾸기 카드도 만들지 않았습니다");
  });

  test("학교 관리자가 아니면, 다른 학교 양식이면 다루지 않는다", async () => {
    const out = await manageForm.propose(ctx(member), { action: "copy", form: "Muse" });
    expect(out.summary).toMatch(/학교 관리자만/);
    const other = await manageForm.propose(ctx(), { action: "copy", form: "c".repeat(24) });
    expect(other.error).toBe("INVALID_INPUT");
  });

  test("카드를 만든 뒤 관리자가 아니게 되었거나 다른 학교 양식이면, 누를 때 저장하지 않는다(#865)", async () => {
    const calls = [];
    const controllers = { formControllers: { update: ok(calls, "update"), copy: ok(calls, "copy") } };
    const plan = await manageForm.propose(ctx(manager, { deps: controllers }), { action: "copy", form: "Muse 시험 신청" });
    await expect(manageForm.commit(ctx(member, { deps: controllers }), plan.input, { pin: plan.pin })).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(manageForm.commit(ctx(manager, { deps: controllers }), { ...plan.input, form: "c".repeat(24) }, {})).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(calls).toEqual([]);
  });
  test("#1183 이번 카드에서 복사하는 원본은 이름을 바꾸지 않고, 사본 이름은 copy를 다시 불러 바꾼다", async () => {
    const copyItem = { toolName: "manage_form", input: { action: "copy", form: "a".repeat(24), name: "[Muse 시험] 12월15일 양식" } };
    const run = ctx(manager, { writeTurn: { issued: true, items: [copyItem] } });
    const rename = await manageForm.propose(run, { action: "rename", form: "Muse 시험 신청 양식", name: "[Muse 시험] 12월15일 양식" });
    expect(rename.error).toBe("INVALID_INPUT");
    expect(rename.summary).toMatch(/^「Muse 시험 신청 양식」은 이번 카드에서 복사하는 원본입니다\. 원본은 그대로 둡니다\./);
    expect(rename.summary).toContain("사본의 설명·본문은 manage_form이 바꾸지 못하니");
    // 다른 양식 이름 바꾸기는 막지 않는다.
    const other = await manageForm.propose(run, { action: "rename", form: "2학기 강의계획서", name: "2학기 강의계획서(새)" });
    expect(other.error).toBeUndefined();
    // 같은 양식 복사를 다시 부르면 앞 복사 항목을 바꾸도록 대상을 준다.
    const again = await manageForm.propose(run, { action: "copy", form: "Muse 시험 신청 양식", name: "[Muse 시험] 새 사본" });
    expect(again.target).toBe(`copy:${"a".repeat(24)}`);
  });

  test("#1177 복사 결과에 사본 제목을 싣고 사본 id를 남기며, 이어 하는 턴에서 그 사본 이름이면 다시 복사하지 않는다", async () => {
    const calls = [];
    const copy = { _id: "d".repeat(24), title: "[Muse 시험] 복사 검증" };
    const run = ctx(manager, { deps: { formControllers: { copy: ok(calls, "copy", { form: { ...copy, title: "Muse 시험 신청 양식의 사본" } }), update: ok(calls, "update", { form: copy }) } } });
    const done = await manageForm.commit(run, { action: "copy", form: "a".repeat(24), name: copy.title });
    expect(done.readBack).toBe("사본 제목: 「[Muse 시험] 복사 검증」");
    expect(done.saved).toEqual({ kind: "form", id: "d".repeat(24) });
    expect(done.summary).toContain("원본 「Muse 시험 신청 양식」은 그대로입니다.");
    const withCopy = [...FORMS, { ...copy, type: "timetable", archived: false }];
    const resume = ctx(manager, { writeTurn: { planRef: { cardId: "x", n: 1 }, planSaved: { kind: "form", id: "d".repeat(24) } }, deps: { loadAdminForms: async () => withCopy } });
    const plan = await manageForm.propose(resume, { action: "copy", form: "Muse 시험 신청 양식", name: copy.title });
    expect(plan).toEqual({ read: true, same: true, summary: "「[Muse 시험] 복사 검증」 사본은 앞 확인 카드에서 이미 만들었습니다. 다시 복사하지 않았습니다." });
    // 이어 하는 턴이 아니면 같은 이름 오류 그대로다.
    const fresh = await manageForm.propose(ctx(manager, { deps: { loadAdminForms: async () => withCopy } }), { action: "copy", form: "Muse 시험 신청 양식", name: copy.title });
    expect(fresh.error).toBe("INVALID_INPUT");
  });
  test("#1312 이름 없이 「그 신청 양식」이면 모델이 고른 하나 대신 맞는 양식들을 묻는다", async () => {
    const forms = [
      ...FORMS,
      { _id: "d".repeat(24), title: "[Muse 시험] 신청 양식 2", type: "timetable", archived: false, data: [] },
      { _id: "e".repeat(24), title: "[Muse 시험] 신청 양식 2 사본 새벽", type: "timetable", archived: false, data: [] },
    ];
    const deps = { loadAdminForms: async () => forms, loadAdminForm: async (id) => forms.find((row) => row._id === id) };
    const vague = await manageForm.propose(ctx(manager, { userMessage: "그 신청 양식 복사해줘", deps }), { action: "copy", form: "d".repeat(24) });
    expect(vague.error).toBe("INVALID_INPUT");
    expect(vague.summary).toMatch(/이름을 말하지 않았/);
    expect(vague.summary).toMatch(/신청 양식 2 사본 새벽/);
    expect(vague.ask.facts).toMatch(/신청 양식/);
    expect(vague.ask.facts).not.toMatch(/ddd/);
    // 사용자가 이름을 말했거나 바로 앞 답에서 본 양식이면 그대로 고른다.
    const named = await manageForm.propose(ctx(manager, { userMessage: "[Muse 시험] 신청 양식 2 복사해줘", deps }), { action: "copy", form: "d".repeat(24) });
    expect(named.error).toBeUndefined();
    const seen = await manageForm.propose(
      ctx(manager, { userMessage: "그 신청 양식 복사해줘", priorAnswer: "「[Muse 시험] 신청 양식 2」를 만들었습니다.", deps }),
      { action: "copy", form: "d".repeat(24) }
    );
    expect(seen.error).toBeUndefined();
  });

  // #1353: 보드 활동 편집 화면에서 「지금 연 '…' 양식 복사해 줘」가 관리자 양식을 찾다가 「찾지 못함」으로 끝났다.
  test("보드 활동 화면에서 관리자 양식을 찾지 못하면 활동 복제로 돌려보낸다", async () => {
    const said = "지금 연 '밤 점검 신청 양식 (복사)' 양식을 복사해서 복사본 이름을 '새 복사본'으로 해 줘.";
    const onBoard = ctx(manager, { userMessage: said, pageContext: { pageType: "activity", boardId: "e".repeat(24), formId: "f".repeat(24) } });
    const out = await manageForm.propose(onBoard, { action: "copy", form: "밤 점검 신청 양식 (복사)", name: "새 복사본" });
    expect(out).toMatchObject({ error: "BOARD_ACTIVITY", redo: true, redoWith: "copy_activity" });
    const admin = ctx(manager, { userMessage: said, pageContext: { pageType: "form-editor" } });
    const elsewhere = await manageForm.propose(admin, { action: "copy", form: "밤 점검 신청 양식 (복사)", name: "새 복사본" });
    expect(elsewhere.error).not.toBe("BOARD_ACTIVITY");
  });
});
