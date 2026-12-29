import { expectCardSaid } from "./helpers/cardSaid.js";
import manageCourse from "../defs/manageCourse.tool.js";

const T1 = "t1";
const course = { _id: "c1".padEnd(24, "0"), classTitle: "[피클 시험] 42R 국어", user: T1, teachers: [{ _id: T1, confirmed: true }], count: 0, season: "season1" };
const ctx = (syllabus = course, extra = {}, target = {}) => ({
  academyId: "eval",
  user: { _id: T1, academyId: "eval" },
  school: { _id: "school1" },
  seasonId: "season1",
  deps: {
    loadCourseTarget: async () => ({ manager: false, canEditSyllabus: true, canInvite: true, courses: [syllabus], ...target }),
    loadSyllabus: async () => syllabus,
    ...extra,
  },
});

describe("manage_course delete: 수강생 없는 수업 지우기(#1159 42R)", () => {
  test("카드는 지울 수업과 수강생 0명을 보이고, 저장은 수업 화면 「삭제」와 같은 remove를 부른다", async () => {
    const plan = await manageCourse.propose(ctx(), { course: "42R 국어", action: "delete" });
    expectCardSaid(plan, "manage_course");
    expect(plan.summary).toBe("「[피클 시험] 42R 국어」 수업을 지웁니다(수강생 0명). 지운 수업은 되돌릴 수 없습니다.");
    expect(plan.input).toEqual({ course: course._id, action: "delete" });
    expect(plan.card.fields[0]).toEqual({ label: "지울 수업", value: course.classTitle });

    const calls = [];
    const syllabusControllers = { remove: async (req, res) => (calls.push(req.params), res.status(200).send({})) };
    const done = await manageCourse.commit(ctx(course, { syllabusControllers }), plan.input, { pin: plan.pin });
    expect(calls).toEqual([{ _id: course._id }]);
    expect(done.summary).toBe("「[피클 시험] 42R 국어」 수업을 지웠습니다.");
    expect(await manageCourse.verify(ctx(course, { loadSyllabus: async () => null }), plan.input, done)).toEqual({ ok: true });
    expect((await manageCourse.verify(ctx(), plan.input, done)).ok).toBe(false);
  });

  test("수업 보드가 있으면 카드에 보드가 남고 연결만 풀린다고 알린다(#2755)", async () => {
    const withBoard = { ...course, altBoard: "b".repeat(24) };
    const plan = await manageCourse.propose(ctx(withBoard), { course: "42R 국어", action: "delete" });
    expect(plan.card.note).toContain("수업 보드는 남고 수업 연결만 풀립니다.");
    expect((await manageCourse.propose(ctx(), { course: "42R 국어", action: "delete" })).card.note).not.toContain("수업 보드");
  });

  test("수강생이 있거나 권한이 없으면 카드 대신 까닭과 화면 위치", async () => {
    const enrolled = await manageCourse.propose(ctx({ ...course, count: 3 }), { course: "42R 국어", action: "delete" });
    expect(enrolled.summary).toMatch(/수강생이 3명 있어 Alter가 카드로 지우지 않습니다/);
    // 담당 교사면 화면에서는 지울 수 있다고 따로 말한다(까닭을 「담당 교사가 아니거나」로 섞지 않게, #1159 47R).
    expect(enrolled.summary).toContain("담당 교사라서 수업 화면(수업 > 개설 수업 또는 담당 수업에서 그 수업 열기)의 「삭제」 버튼으로는 지울 수 있습니다");
    const author = await manageCourse.propose(ctx({ ...course, count: 3, teachers: [{ _id: "t9" }] }), { course: "42R 국어", action: "delete" });
    expect(author.summary).toContain("멘토(담당 교사)가 아닌 개설자라 수강생이 있으면 화면에서도 지울 수 없습니다");
    const denied = await manageCourse.propose(ctx(course, {}, { canEditSyllabus: false }), { course: "42R 국어", action: "delete" });
    expect(denied.summary).toMatch(/권한이 없어 수업을 지울 수 없습니다/);
  });

  test("카드 뒤 수강생이 생겼으면 지우지 않는다", async () => {
    const plan = await manageCourse.propose(ctx(), { course: "42R 국어", action: "delete" });
    const remove = jest.fn();
    await expect(manageCourse.commit(ctx({ ...course, count: 1 }, { syllabusControllers: { remove } }), plan.input, { pin: plan.pin })).rejects.toMatchObject({ code: "CHANGED_SINCE_CARD" });
    expect(remove).not.toHaveBeenCalled();
  });
});

describe("manage_course rename: 수업 이름 바꾸기(#1159 47R)", () => {
  test("카드에 옛 이름과 새 이름을 보이고, 저장은 수업 화면 수정과 같은 updateV2에 classTitle만 바꿔 보낸다", async () => {
    const plan = await manageCourse.propose(ctx(), { course: "42R 국어", action: "rename", title: "[피클 시험] 47R 수업B" });
    expect(plan.summary).toBe("「[피클 시험] 42R 국어」 수업 이름을 「[피클 시험] 47R 수업B」로 바꿉니다(수강생 0명의 수강 신청에도 새 이름이 들어감).");
    expect(plan.card.fields[0]).toEqual({ label: "수업 이름", value: "[피클 시험] 47R 수업B", before: course.classTitle });
    const bodies = [];
    const syllabusControllers = { updateV2: async (req, res) => (bodies.push(req.body), res.status(200).send({})) };
    const done = await manageCourse.commit(ctx(course, { syllabusControllers }), plan.input, { pin: plan.pin });
    expect(bodies[0].classTitle).toBe("[피클 시험] 47R 수업B");
    expect(bodies[0].limit).toBe(course.limit);
    expect(done.summary).toBe("「[피클 시험] 42R 국어」의 수업 이름을 「[피클 시험] 47R 수업B」로 바꿨습니다.");
    expect(await manageCourse.verify(ctx({ ...course, classTitle: "[피클 시험] 47R 수업B" }), plan.input, done)).toEqual({ ok: true });
    expect((await manageCourse.verify(ctx(), plan.input, done)).ok).toBe(false);
  });

  test("새 이름이 없으면 묻고, 같은 이름이면 카드를 만들지 않는다", async () => {
    expect((await manageCourse.propose(ctx(), { course: "42R 국어", action: "rename" })).summary).toMatch(/새 수업 이름/);
    expect((await manageCourse.propose(ctx(), { course: "42R 국어", action: "rename", title: course.classTitle })).summary).toMatch(/이미/);
  });
});
