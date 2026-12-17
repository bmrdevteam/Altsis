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

  test("수강생이 있거나 권한이 없으면 카드 대신 까닭과 화면 위치", async () => {
    const enrolled = await manageCourse.propose(ctx({ ...course, count: 3 }), { course: "42R 국어", action: "delete" });
    expect(enrolled.summary).toMatch(/수강생이 3명 있어 Alter가 지우지 않습니다/);
    expect(enrolled.summary).toContain("「삭제」");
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
