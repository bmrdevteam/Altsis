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
    expect(plan.summary).toBe("시간표 양식 「Muse 시험 신청 양식」의 이름을 「[Muse 시험] 신청 양식 2」로 바꿉니다. 본문·권한은 그대로입니다.");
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
});
