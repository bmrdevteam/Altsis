/**
 * get_my_students 범위: 실제 DB에서 담임·부담임 학생과 내 수업 수강생만 나오고,
 * 다른 교사 반, 다른 학교, 다른 학기 학생, 아이디는 나오지 않는다.
 */
import mongoose from "mongoose";
import { Enrollment, Registration, Season, Syllabus } from "../../../models/index.js";
import { EVAL_ACADEMY, startEvalMongo, stopEvalMongo } from "../../eval/mongo.js";
import { createAgentTools } from "../registry.js";
import { MAX_TOOL_RESULT_CHARS } from "../../core/limits.js";
import { MY_STUDENTS_LIMIT } from "../lib/myStudents.js";

const oid = () => new mongoose.Types.ObjectId();
const person = (userId, userName) => ({ _id: oid(), userId, userName, auth: "member" });

const teacherA = person("tA", "가교사");
const teacherB = person("tB", "나교사");
const teacherC = person("tC", "다교사");
const teacherD = person("tD", "라교사");
const school1 = { _id: oid(), schoolId: "s1", schoolName: "일학교" };
const school2 = { _id: oid(), schoolId: "s2", schoolName: "이학교" };
const season1 = oid();
const season2 = oid();
const seasonOther = oid();

const kids = {
  homeroom: person("k1", "담임학생"),
  sub: person("k2", "부담임학생"),
  otherClass: person("k3", "남의반학생"),
  otherSchool: person("k4", "다른학교학생"),
  lastTerm: person("k5", "지난학기학생"),
  inMyCourse: person("k6", "내수업학생"),
  inOtherCourse: person("k7", "남의수업학생"),
  mentored: person("k8", "멘토수업학생"),
};

const ctxFor = (user, role = "teacher", school = school1, seasonId = season1) => ({
  academyId: EVAL_ACADEMY,
  user,
  academy: { aiEnabled: true },
  school,
  season: { _id: seasonId },
  seasonId: String(seasonId),
  registration: { role },
});

const run = (ctx, args = {}) =>
  createAgentTools().find((tool) => tool.name === "get_my_students").execute(ctx, args);

const seasonDoc = (_id, school, term) => ({
  _id,
  school: school._id,
  schoolId: school.schoolId,
  schoolName: school.schoolName,
  year: "2026학년도",
  term,
});

const reg = (kid, season, school, extra = {}) => ({
  season,
  school: school._id,
  schoolId: school.schoolId,
  schoolName: school.schoolName,
  user: kid._id,
  userId: kid.userId,
  userName: kid.userName,
  role: "student",
  grade: "2학년",
  group: "1반",
  ...extra,
});

const course = (owner, title, season = season1, school = school1, mentors = [owner]) => ({
  season,
  school: school._id,
  schoolId: school.schoolId,
  user: owner._id,
  userId: owner.userId,
  userName: owner.userName,
  classTitle: title,
  teachers: mentors.map((m) => ({ _id: m._id, userId: m.userId, userName: m.userName, confirmed: true })),
});

const enroll = (syllabus, kid) => ({
  syllabus: syllabus._id,
  season: syllabus.season,
  school: syllabus.school,
  user: syllabus.user,
  classTitle: syllabus.classTitle,
  student: kid._id,
  studentId: kid.userId,
  studentName: kid.userName,
  studentGrade: "2학년",
});

beforeAll(async () => {
  await startEvalMongo();
  await Season(EVAL_ACADEMY).create([
    seasonDoc(season1, school1, "2"),
    seasonDoc(season2, school2, "2"),
    seasonDoc(seasonOther, school1, "1"),
  ]);
  await Registration(EVAL_ACADEMY).create([
    reg(kids.homeroom, season1, school1, { teacher: teacherA._id, teacherName: teacherA.userName }),
    reg(kids.sub, season1, school1, { teacher: teacherB._id, subTeacher: teacherA._id }),
    reg(kids.otherClass, season1, school1, { teacher: teacherB._id }),
    reg(kids.otherSchool, season2, school2, { teacher: teacherA._id }),
    reg(kids.lastTerm, seasonOther, school1, { teacher: teacherA._id }),
    reg(kids.inMyCourse, season1, school1, { teacher: teacherC._id, grade: "1학년", group: "3반" }),
  ]);
  const mine = await Syllabus(EVAL_ACADEMY).create(course(teacherA, "2학년 국어 A반"));
  const theirs = await Syllabus(EVAL_ACADEMY).create(course(teacherB, "2학년 수학 B반"));
  const lastTerm = await Syllabus(EVAL_ACADEMY).create(course(teacherA, "지난 국어", seasonOther));
  // 나교사가 개설하고 가교사가 멘토인 수업.
  const mentoredCourse = await Syllabus(EVAL_ACADEMY).create(
    course(teacherB, "2학년 토론", season1, school1, [teacherA])
  );
  await Enrollment(EVAL_ACADEMY).create([
    enroll(mine, kids.inMyCourse),
    enroll(mine, kids.homeroom),
    enroll(theirs, kids.inOtherCourse),
    enroll(lastTerm, kids.lastTerm),
    enroll(mentoredCourse, kids.mentored),
  ]);
}, 120000);

afterAll(async () => {
  await stopEvalMongo();
});

const names = (result) => (result.students || []).map((row) => row.name).sort();

describe("get_my_students 범위", () => {
  it("담임·부담임 학생과 내 수업 수강생만, 관계와 함께 한 번씩 나온다", async () => {
    const result = await run(ctxFor(teacherA));
    expect(names(result)).toEqual(["내수업학생", "담임학생", "멘토수업학생", "부담임학생"].sort());
    const homeroom = result.students.find((row) => row.name === "담임학생");
    expect(homeroom.relations).toEqual(expect.arrayContaining(["담임", "2학년 국어 A반"]));
    expect(result.students.find((row) => row.name === "부담임학생").relations).toEqual(["부담임"]);
    const text = JSON.stringify(result);
    for (const hidden of ["남의반학생", "다른학교학생", "지난학기학생", "남의수업학생", "k1", "k6"]) {
      expect(text).not.toContain(hidden);
    }
    expect(result.summary).toMatch(/^학생 4명(\.|$)/);
    // 학년별 표는 코드가 만든다(636a4da3).
    expect(result.table).toBeTruthy();
    // 수업으로만 맡은 학생도 이 학기 등록의 학년·반이 나온다. 등록이 없으면 수강 기록의 학년.
    expect(result.students.find((row) => row.name === "내수업학생")).toMatchObject({ grade: "1학년", group: "3반" });
    expect(result.students.find((row) => row.name === "멘토수업학생")).toMatchObject({ grade: "2학년" });
    expect(result.students.find((row) => row.name === "멘토수업학생").relations).toEqual(["2학년 토론"]);
    // 담임·부담임이 앞에 온다.
    expect(result.students.slice(0, 2).map((row) => row.name).sort()).toEqual(["담임학생", "부담임학생"].sort());
  });

  it("scope와 course로 좁히고, 남의 수업 이름은 내 수업이 아니라고 답한다", async () => {
    expect(names(await run(ctxFor(teacherA), { scope: "homeroom" }))).toEqual(["담임학생", "부담임학생"].sort());
    expect(names(await run(ctxFor(teacherA), { course: "국어" }))).toEqual(["내수업학생", "담임학생"].sort());
    // 수업 이름을 주면 scope가 homeroom이어도 그 수업 수강생을 본다.
    expect(names(await run(ctxFor(teacherA), { scope: "homeroom", course: "국어" }))).toEqual(["내수업학생", "담임학생"].sort());
    const other = await run(ctxFor(teacherA), { course: "수학 B반" });
    expect(other.summary).toBe("그 이름의 내 수업이 없습니다.");
    expect(JSON.stringify(other)).not.toContain("남의수업학생");
  });

  it("다른 교사는 자기 반과 자기 수업만 본다", async () => {
    const result = await run(ctxFor(teacherB));
    expect(names(result)).toEqual(["남의반학생", "남의수업학생", "부담임학생"].sort());
    expect(result.students.find((row) => row.name === "부담임학생").relations).toEqual(["담임"]);
    // 나교사가 개설만 하고 가교사가 가르치는 토론 수업 수강생은 나교사의 학생이 아니다(courseRole.teachesCourse).
  });

  it("다른 학교·학기로 열면 그 학교·학기 명단만 나온다", async () => {
    expect(names(await run(ctxFor(teacherA, "teacher", school2, season2)))).toEqual(["다른학교학생"]);
    expect(names(await run(ctxFor(teacherA, "teacher", school1, seasonOther)))).toEqual(["지난학기학생"]);
    // 학기는 같고 학교만 다르면 아무도 나오지 않는다.
    expect(names(await run(ctxFor(teacherA, "teacher", school2, season1)))).toEqual([]);
  });

  it("학생 계정은 거절된다", async () => {
    const result = await run(ctxFor(kids.homeroom, "student"));
    expect(result.summary).toBe("권한이 없습니다.");
    expect(result.students).toEqual([]);
  });

  it("limit을 넘으면 잘렸다고 알린다", async () => {
    const result = await run(ctxFor(teacherA), { limit: 1 });
    expect(result.students).toHaveLength(1);
    expect(result.truncated).toBe(true);
    expect(result.summary).toMatch(/^학생 4명 중 1명(\.|$)/);
    expect(["담임학생", "부담임학생"]).toContain(result.students[0].name);
  });

  it("명단이 길어도 결과 상한 안에서 학생 배열을 유지한다", async () => {
    const many = Array.from({ length: MY_STUDENTS_LIMIT + 50 }, (_, i) => person(`m${i}`, `긴이름학생${String(i).padStart(3, "0")}`.padEnd(30, "가")));
    const titles = Array.from({ length: 6 }, (_, i) => `아주 긴 수업 이름이 붙은 심화 탐구 과정 ${i}`.padEnd(60, "나"));
    const courses = await Syllabus(EVAL_ACADEMY).create(titles.map((t) => course(teacherD, t, season2, school2)));
    await Enrollment(EVAL_ACADEMY).create(courses.flatMap((c) => many.map((kid) => enroll(c, kid))));
    const result = await run(ctxFor(teacherD, "teacher", school2, season2));
    expect(Array.isArray(result.students)).toBe(true);
    expect(result.students.length).toBeGreaterThan(10);
    expect(result.truncated).toBe(true);
    expect(JSON.stringify(result).length).toBeLessThanOrEqual(MAX_TOOL_RESULT_CHARS);
    expect(result.students[0].relations.length).toBeLessThanOrEqual(4);
    // 상한(200명)을 넘는 수강 1500건을 만든다. CI 러너에서는 기본 5초를 넘는다.
  }, 30000);
});
