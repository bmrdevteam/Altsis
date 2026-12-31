/**
 * 수업을 읽는 범위(#1179): 내 수업을 먼저, 이름이 거기 없으면 학교 관리자는 학교 전체에서.
 * 관리자 계정이 화면에 보이는 「2학년 과학」을 이름으로 물으면 "그 이름의 멘토 수업이 없습니다"로 끝났다.
 */
import { coursesNamedIn, findCoursesInReach, readsSchoolCourses, schoolCoursesResult } from "../lib/courseReach.js";
import { mustSayLines } from "../../core/counts.js";
import { missingFacts } from "../../core/answerFacts.js";
import getCourseEvaluations from "../defs/getCourseEvaluations.tool.js";
import getMyCourses from "../defs/getMyCourses.tool.js";
import getMyStudents from "../defs/getMyStudents.tool.js";

const admin = { _id: "a0", auth: "admin", schools: [] };
const manager = { _id: "m1", auth: "member", schools: [{ school: "s", schoolAuth: "manager" }] };
const teacher = { _id: "t1", auth: "member", schools: [{ school: "s", schoolAuth: "member" }] };

const rows = [
  { _id: "c1", classTitle: "2학년 과학", teachers: [{ _id: "x9" }] },
  { _id: "c2", classTitle: "1학년 국어", teachers: [{ _id: "m1" }] },
];
const fakeFind = (filter) => {
  const own = filter.$or || filter["teachers._id"];
  const title = filter.classTitle ? new RegExp(filter.classTitle.$regex, filter.classTitle.$options) : null;
  return rows.filter((row) => (!own || row.teachers.some((t) => t._id === "m1")) && (!title || title.test(row.classTitle)));
};

describe("수업 읽기 범위(#1179)", () => {
  test("학교 관리자·아카데미 관리자만 학교 전체 수업을 읽는다(화면 규칙)", () => {
    expect(readsSchoolCourses(admin, "s")).toBe(true);
    expect(readsSchoolCourses(manager, "s")).toBe(true);
    expect(readsSchoolCourses(teacher, "s")).toBe(false);
    expect(readsSchoolCourses(manager, "")).toBe(false);
  });

  test("내 수업을 먼저 보고, 이름이 없을 때만 학교 전체에서 찾는다", async () => {
    const base = { season: "x", school: "s" };
    const own = { "teachers._id": "m1" };
    const science = { $regex: "2학년\\s*과학", $options: "i" };
    expect(await findCoursesInReach({ find: fakeFind, base, own, title: science, schoolWide: true })).toEqual({ rows: [rows[0]], reach: "school" });
    expect(await findCoursesInReach({ find: fakeFind, base, own, title: science, schoolWide: false })).toEqual({ rows: [], reach: "mine" });
    expect(await findCoursesInReach({ find: fakeFind, base, own, title: { $regex: "국어", $options: "i" }, schoolWide: true })).toEqual({ rows: [rows[1]], reach: "mine" });
    // 이름 없이 묻는 「내 수업」은 관리자여도 자기 수업이다.
    expect(await findCoursesInReach({ find: fakeFind, base, own, schoolWide: true })).toEqual({ rows: [rows[1]], reach: "mine" });
  });

  const ctx = (user, extra = {}) => ({ academyId: "a", school: { _id: "s" }, seasonId: "season", user, registration: { role: "teacher" }, ...extra });

  test("평가 현황은 학교 전체에서 찾은 수업이면 내 수업이라 부르지 않는다", async () => {
    let asked;
    const out = await getCourseEvaluations.handler(
      ctx(admin, {
        loadCourseEvaluations: async (args) => {
          asked = args;
          return { courses: [{ classTitle: "2학년 과학", enrolled: 17, items: [] }], totalCourses: 1, courseQuery: "2학년 과학", detail: false, reach: "school" };
        },
      }),
      { course: "2학년 과학" }
    );
    expect(asked.schoolWide).toBe(true);
    expect(out.summary.startsWith("내 수업에는 없어 학교 관리자 권한으로")).toBe(true);
    expect(out.display).toContain("학교 수업");
    const none = await getCourseEvaluations.handler(ctx(teacher, { loadCourseEvaluations: async (args) => ((asked = args), { courses: [], courseQuery: "2학년 과학" }) }), { course: "2학년 과학" });
    expect(asked.schoolWide).toBe(false);
    expect(none.summary).toContain("내가 교사인 수업에 없습니다");
  });

  test("두 수업을 한 번에 적거나 학생 칸에 「전체」를 넣어도 수업마다 읽고, 없는 이름이면 내 수업 이름을 알린다", async () => {
    const titles = ["2학년 과학", "창의융합 프로젝트", "1학년 과학"];
    const asked = [];
    const loadCourseEvaluations = async ({ course, student }) => {
      asked.push([course, student]);
      if (!course) return { courses: titles.map((classTitle) => ({ classTitle, items: [] })), totalCourses: 3 };
      if (!titles.includes(course)) return { courses: [], courseQuery: course };
      return { courses: [{ classTitle: course, enrolled: 1, items: [] }], students: [{ name: "가온", values: { 세특: course } }], enrolled: 1, matchedStudents: 1, missingCount: 0, studentMissingCount: 0, courseQuery: course, detail: true };
    };
    const at = ctx(teacher, { loadCourseEvaluations });
    const out = await getCourseEvaluations.handler(at, { course: "2학년 과학, 창의융합 프로젝트", student: "전체", includeText: true });
    expect(out.students.map((one) => [one.course, one.values.세특])).toEqual([["2학년 과학", "2학년 과학"], ["창의융합 프로젝트", "창의융합 프로젝트"]]);
    expect(asked.every(([, student]) => !student)).toBe(true);
    // 이름을 줄여 적었거나(「창의융합」) 알아볼 수 없게 적었으면 교사의 말에 나온 수업을 읽는다.
    const short = await getCourseEvaluations.handler({ ...at, userMessage: "2학년 과학이랑 창의융합 세특에서 같은 문장 찾아 줘" }, { course: "1·2반 전체" });
    expect(short.students.map((one) => one.course)).toEqual(["2학년 과학", "창의융합 프로젝트"]);
    const none = await getCourseEvaluations.handler(at, { course: "3학년 국어" });
    expect(none).toMatchObject({ courses: [], myCourses: titles });
    expect(none.summary).toContain("「3학년 국어」");
  });

  test("수강생 명단도 학교 전체에서 찾은 수업이면 그 사실을 먼저 밝힌다", async () => {
    const out = await getMyStudents.handler(
      ctx(manager, { listMyStudents: async () => ({ students: [{ name: "홍길동17", grade: "1", relations: ["2학년 과학"] }], total: 1, courses: ["2학년 과학"], courseQuery: "2학년 과학", reach: "school", counts: [] }) }),
      { course: "2학년 과학" }
    );
    expect(out.summary.startsWith("내 수업에는 없어 학교 관리자 권한으로")).toBe(true);
  });

  test("get_my_courses scope school은 수업 목록이라 교사도 읽고, 맡은 수업이 없는 관리자에게는 그 길을 알린다(#900)", async () => {
    const calls = [];
    const listMyCourses = async (...args) => {
      calls.push(args);
      return args[5]?.school ? [{ classTitle: "2학년 과학", teaches: false, teachers: ["관리자"], when: "수2, 금4", room: "과학실", enrolled: 17, limit: 20 }] : [];
    };
    const school = await getMyCourses.handler(ctx(admin, { listMyCourses }), { scope: "school" });
    expect(school.summary).toContain("전체 수업 1개");
    expect(school.courses[0]).toMatchObject({ classTitle: "2학년 과학", teachers: ["관리자"], when: "수2, 금4" });
    const teacherList = await getMyCourses.handler(ctx(teacher, { listMyCourses }), { scope: "school" });
    expect(teacherList.courses[0]).toMatchObject({ classTitle: "2학년 과학", enrolled: 17, limit: 20 });
    const mine = await getMyCourses.handler(ctx(admin, { listMyCourses }), {});
    expect(mine.summary).toContain('scope "school"');
    expect(calls.map((args) => Boolean(args[5]?.school))).toEqual([true, true, false]);
    expect(schoolCoursesResult([{ classTitle: "x" }], 1).summary).toContain("앞 1개만 읽었습니다");
  });

  test("교사가 이름으로 물은 남의 수업은 수업 목록 인원을 붙이고 명단·평가는 볼 수 없다고 적는다(#900)", async () => {
    const calls = [];
    const listMyCourses = async (...args) => {
      calls.push(Boolean(args[5]?.school));
      if (!args[5]?.school) return [{ classTitle: "1학년 국어", teaches: true, when: "월1", enrolled: 0, limit: 20 }];
      return [
        { classTitle: "1학년 국어", teaches: true, enrolled: 0, limit: 20 },
        { classTitle: "2학년 과학", teaches: false, teachers: ["관리자"], enrolled: 17, limit: 20, info: { x: 1 } },
        { classTitle: "과학", teaches: false, enrolled: 3 },
      ];
    };
    const out = await getMyCourses.handler(ctx(teacher, { listMyCourses, userMessage: "2학년 과학 수강생 몇 명이야?" }), {});
    expect(out.otherCourses).toEqual([{ classTitle: "2학년 과학", teachers: ["관리자"], enrolled: 17, limit: 20 }]);
    expect(out.summary).toContain("내 수업이 아닌 것: 「2학년 과학」");
    expect(out.summary).toContain("명단·평가는 볼 수 없습니다");
    // 내 수업 이름을 물으면 학교 목록을 읽지 않는다.
    calls.length = 0;
    const own = await getMyCourses.handler(ctx(teacher, { listMyCourses, userMessage: "1학년 국어 수강생 몇 명?" }), {});
    expect(own.otherCourses).toBeUndefined();
    expect(calls).toEqual([false]);
    expect(coursesNamedIn([{ classTitle: "2학년 과학" }, { classTitle: "과학" }], "2학년과학 인원").map((c) => c.classTitle)).toEqual(["2학년 과학"]);
  });
});

describe("학교 전체 수업에서 내 수업 가르기(2026-12-16 기준선)", () => {
  test("내 수업은 코드가 id로 정해 mine으로만 싣고 그 수를 요약에 적는다", () => {
    const out = schoolCoursesResult(
      [
        { classTitle: "2학년 과학", teaches: false, teachers: ["관리자"] },
        { classTitle: "창체", teaches: true },
      ],
      60,
      { who: "관리자듀엣" }
    );
    expect(out.courses).toEqual([{ classTitle: "2학년 과학", teachers: ["관리자"] }, { classTitle: "창체", mine: true }]);
    expect(out.summary).toContain("이 계정(관리자듀엣)의 수업(교사·개설자)은 1개입니다");
    expect(out.summary).toContain("내 수업·담당 수업이라 부르지 마세요");
    // 기준선 4회차 ct-my-courses-total: 내 수업 수가 답이 지킬 수다. 빠뜨린 답은 돌려보낸다.
    const lines = mustSayLines(out.mustSay);
    expect(lines).toEqual(["이 계정(관리자듀엣)의 수업(교사·개설자): 이 학교 이번 학기 전체 수업 2개 중 1개"]);
    expect(missingFacts("선생님이 담당하시는 수업은 「2학년 과학」, 「창체」 2개입니다.", lines)).toEqual(lines);
    expect(missingFacts("이 학교 전체 수업 2개 중 이 계정의 수업은 「창체」 1개입니다.", lines)).toEqual([]);
  });
});
