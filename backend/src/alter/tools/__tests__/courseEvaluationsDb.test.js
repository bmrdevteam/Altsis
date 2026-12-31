/**
 * get_course_evaluations 범위: 실제 DB(암호화된 평가)에서 본인이 멘토인 수업만,
 * 교사가 볼 수 있는 평가 항목만 나오고, 평가 글은 수업이 하나이고 includeText일 때만 나온다.
 */
import mongoose from "mongoose";
import { Enrollment, Registration, Season, Syllabus } from "../../../models/index.js";
import { EVAL_ACADEMY, startEvalMongo, stopEvalMongo } from "../../eval/mongo.js";
import { resolveEvaluationDraftContext } from "../lib/evaluationDraftTarget.js";
import { createAgentTools } from "../registry.js";

const oid = () => new mongoose.Types.ObjectId();
const person = (userId, userName) => ({ _id: oid(), userId, userName, auth: "member" });

const teacherA = person("eA", "가교사");
const teacherB = person("eB", "나교사");
const admin = person("eAdm", "관리자");
const school1 = { _id: oid(), schoolId: "e1", schoolName: "평가학교" };
const school2 = { _id: oid(), schoolId: "e2", schoolName: "다른학교" };
const season1 = oid();
const season2 = oid();

const FORM = [
  { label: "성취도", type: "select", options: ["A", "B"], auth: { view: { teacher: true, student: true }, edit: { teacher: true } } },
  { label: "자기평가", type: "input", auth: { view: { teacher: true, student: true }, edit: { student: true, teacher: false } } },
  { label: "비공개메모", type: "input", auth: { view: { teacher: false, student: false }, edit: { teacher: false } } },
];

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
  createAgentTools().find((tool) => tool.name === "get_course_evaluations").execute(ctx, args);

const course = (creator, title, mentors, season = season1, school = school1) => ({
  season,
  school: school._id,
  schoolId: school.schoolId,
  user: creator._id,
  userId: creator.userId,
  userName: creator.userName,
  classTitle: title,
  teachers: mentors.map((m) => ({ _id: m._id, userId: m.userId, userName: m.userName, confirmed: true })),
});

const enroll = (syllabus, name, evaluation) =>
  new (Enrollment(EVAL_ACADEMY))({
    syllabus: syllabus._id,
    season: syllabus.season,
    school: syllabus.school,
    user: syllabus.user,
    classTitle: syllabus.classTitle,
    teachers: syllabus.teachers,
    student: oid(),
    studentId: `id-${name}`,
    studentName: name,
    studentGrade: "2학년",
    evaluation,
  }).save();

beforeAll(async () => {
  await startEvalMongo();
  await Season(EVAL_ACADEMY).create([
    { _id: season1, school: school1._id, schoolId: "e1", schoolName: "평가학교", year: "2026학년도", term: "2", formEvaluation: FORM },
    { _id: season2, school: school2._id, schoolId: "e2", schoolName: "다른학교", year: "2026학년도", term: "2", formEvaluation: FORM },
  ]);
  await Registration(EVAL_ACADEMY).create({
    season: season1,
    school: school1._id,
    user: teacherA._id,
    userId: teacherA.userId,
    userName: teacherA.userName,
    role: "teacher",
  });
  const korA = await Syllabus(EVAL_ACADEMY).create(course(admin, "국어 A", [teacherA]));
  const korB = await Syllabus(EVAL_ACADEMY).create(course(admin, "국어 B", [teacherA, teacherB]));
  const math = await Syllabus(EVAL_ACADEMY).create(course(admin, "수학 B", [teacherB]));
  const sci = await Syllabus(EVAL_ACADEMY).create(course(teacherA, "과학 C", [teacherB]));
  const far = await Syllabus(EVAL_ACADEMY).create(course(admin, "다른학교 국어", [teacherA], season2, school2));
  await enroll(korA, "가학생", { 성취도: "A", 자기평가: "열심히 했습니다", 비공개메모: "비밀내용" });
  await enroll(korA, "나학생", {});
  await enroll(korB, "다학생", { 성취도: "B" });
  await enroll(math, "수학학생", { 성취도: "A", 자기평가: "수학평가글" });
  await enroll(sci, "과학학생", { 성취도: "A" });
  await enroll(far, "먼학생", { 성취도: "A" });
}, 120000);

afterAll(async () => {
  await stopEvalMongo();
});

describe("get_course_evaluations 범위", () => {
  it("평가는 저장소에 암호화되어 있다", async () => {
    const raw = await Enrollment(EVAL_ACADEMY).collection.findOne({ studentName: "가학생" });
    expect(JSON.stringify(raw)).not.toContain("열심히");
  });

  it("수업을 고르지 않으면 멘토 수업의 항목별 입력 수만, 학생 이름 없이 보여 준다", async () => {
    const result = await run(ctxFor(teacherA));
    const text = JSON.stringify(result);
    expect(result.courses.map((row) => row.classTitle)).toEqual(["국어 A", "국어 B"]);
    const korA = result.courses.find((row) => row.classTitle === "국어 A");
    expect(korA.enrolled).toBe(2);
    expect(korA.items).toEqual([
      { label: "성취도", filled: 1, left: 1 },
      { label: "자기평가", by: "학생", filled: 1, left: 1 },
    ]);
    // 남은 수는 서버가 센다(국어 B는 다학생 자기평가 1칸이 남음).
    expect(result.summary).toMatch(/^멘토 수업 2개\. 남은 입력: 교사 입력 1개, 학생 입력 2개\./);
    expect(result.summary).toContain("수업을 하나 고르면 학생별로 봅니다.");
    for (const hidden of ["가학생", "수학 B", "과학 C", "다른학교", "비공개메모", "열심히"]) {
      expect(text).not.toContain(hidden);
    }
  });

  it("수업 하나를 고르면 학생별 빈 항목을 보여 주고, 평가 글은 요청할 때만 넣는다", async () => {
    const status = await run(ctxFor(teacherA), { course: "국어 A" });
    // 학생이 쓰는 자기평가는 교사의 빈 평가와 따로 센다(2026-12-11 실측: 교사 할 일이 부풀려 보였다).
    expect(status.summary).toMatch(/^국어 A: 수강생 2명, 빈 평가가 있는 학생 1명, 학생이 쓰는 항목이 빈 학생 1명\./);
    // 항목별 빈 학생 이름은 서버가 적어 준다(868b86de).
    expect(status.summary).toContain("항목별 빈 학생 — 성취도 1명: 나학생 / 자기평가(학생 입력) 1명: 나학생");
    expect(status.students.find((row) => row.name === "나학생")).toMatchObject({
      missing: ["성취도"],
      studentMissing: ["자기평가"],
    });
    expect(status.students.find((row) => row.name === "가학생").missing).toBeUndefined();
    expect(JSON.stringify(status)).not.toContain("열심히");
    expect(JSON.stringify(status)).not.toContain("id-");

    const text = await run(ctxFor(teacherA), { course: "국어 A", includeText: true });
    expect(text.students.find((row) => row.name === "가학생").values).toEqual({
      성취도: "A",
      자기평가: "열심히 했습니다",
    });
    expect(JSON.stringify(text)).not.toContain("비밀내용");
  });

  it("학생 이름으로 좁힌다", async () => {
    const one = await run(ctxFor(teacherA), { course: "국어 A", student: "나학" });
    expect(one.students.map((row) => row.name)).toEqual(["나학생"]);
    const none = await run(ctxFor(teacherA), { course: "국어 A", student: "수학학생" });
    expect(none.summary).toBe("그 이름의 수강생이 없습니다.");
  });

  it("남의 수업과 개설만 한 수업은 멘토 수업이 아니라고 답한다", async () => {
    for (const course of ["수학 B", "과학 C"]) {
      const result = await run(ctxFor(teacherA), { course, includeText: true });
      expect(result.summary).toContain("그 이름의 수업이 내가 교사인 수업에 없습니다.");
      expect(JSON.stringify(result)).not.toMatch(/수학학생|과학학생|수학평가글/);
    }
  });

  it("학교 관리자는 내 수업에 없는 이름을 학교 전체에서 찾고, 그렇게 찾았다고 먼저 말한다(#1179)", async () => {
    const manager = { ...teacherA, schools: [{ school: school1._id, schoolId: "e1", schoolAuth: "manager" }] };
    const result = await run(ctxFor(manager), { course: "수학 B" });
    expect(result.summary.startsWith("내 수업에는 없어 학교 관리자 권한으로")).toBe(true);
    expect(result.courses.map((row) => row.classTitle)).toEqual(["수학 B"]);
    // 이름 없이 물으면 관리자도 자기 멘토 수업만 본다.
    expect((await run(ctxFor(manager))).courses.map((row) => row.classTitle)).toEqual(["국어 A", "국어 B"]);
    // 다른 학교 관리자 권한은 이 학교 수업을 열지 않는다.
    const elsewhere = { ...teacherA, schools: [{ school: school2._id, schoolId: "e2", schoolAuth: "manager" }] };
    expect((await run(ctxFor(elsewhere), { course: "수학 B" })).summary).toContain("그 이름의 수업이 내가 교사인 수업에 없습니다.");
  });

  it("다른 교사는 자기 멘토 수업만 보고, 다른 학교·학기로 열면 그쪽 수업만 나온다", async () => {
    const b = await run(ctxFor(teacherB));
    expect(b.courses.map((row) => row.classTitle)).toEqual(["과학 C", "국어 B", "수학 B"]);
    const far = await run(ctxFor(teacherA, "teacher", school2, season2));
    expect(far.courses.map((row) => row.classTitle)).toEqual(["다른학교 국어"]);
    const mixed = await run(ctxFor(teacherA, "teacher", school2, season1));
    expect(mixed.summary).toBe("사용자가 멘토로 맡은 수업이 이번 학기에 없습니다.");
    expect(mixed.display).toBe("멘토인 수업 없음");
  });

  it("학생 계정은 거절된다", async () => {
    const result = await run(ctxFor(teacherA, "student"));
    expect(result.summary).toBe("권한이 없습니다.");
    expect(result.courses).toEqual([]);
  });
});

describe("get_course_evaluations 잘림과 알림", () => {
  const teacherC = person("eC", "다교사");
  const season3 = oid();
  const BIG_FORM = Array.from({ length: 22 }, (_, i) => ({
    label: `항목${String(i + 1).padStart(2, "0")}`,
    type: "input",
    auth: { view: { teacher: true, student: true }, edit: { teacher: true } },
  }));

  beforeAll(async () => {
    const eng = await Syllabus(EVAL_ACADEMY).create(course(admin, "영어", [teacherC]));
    await Syllabus(EVAL_ACADEMY).create(course(admin, "영어 심화", [teacherC]));
    const done = { 성취도: "A", 자기평가: "충분히 긴 자기평가 글입니다. ".repeat(6) };
    for (let i = 0; i < 80; i += 1) {
      await enroll(eng, `영학생${String(i).padStart(3, "0")}`, i < 40 ? done : {});
    }
    await Season(EVAL_ACADEMY).create({
      _id: season3, school: school1._id, schoolId: "e1", schoolName: "평가학교", year: "2027학년도", term: "1", formEvaluation: BIG_FORM,
    });
    const big = await Syllabus(EVAL_ACADEMY).create(course(admin, "큰양식", [teacherC], season3));
    await enroll(big, "큰학생", { 항목01: "x" });
  }, 120000);

  it("이름이 정확히 같은 수업을 고르고, 빈 평가 수는 잘린 학생까지 센다", async () => {
    for (const includeText of [false, true]) {
      const result = await run(ctxFor(teacherC), { course: "영어", includeText });
      expect(result.courses.map((row) => row.classTitle)).toEqual(["영어"]);
      expect(result.summary).toMatch(/^영어: 수강생 80명, 빈 평가가 있는 학생 40명/);
      expect(result.students[0]).toMatchObject({ missing: ["성취도"], studentMissing: ["자기평가"] });
      if (includeText) {
        expect(result.truncated).toBe(true);
        expect(result.summary).toContain("목록은");
      }
    }
  });

  it("수업이 여럿이어도 학생 이름을 주면 그 학생 줄만 수업별로 돌려준다", async () => {
    const result = await run(ctxFor(teacherC), { course: "영", student: "영학생000", includeText: true });
    expect(result.summary).toContain("「영학생000」 학생이 듣는 내 멘토 수업");
    const names = result.courses.flatMap((row) => (row.students || []).map((item) => item.name));
    expect(names.length).toBeGreaterThan(0);
    expect(names.every((name) => name.includes("영학생000"))).toBe(true);
  });

  it("학생 이름 없이 수업이 여럿이면 이름 없이 항목별 수만 돌려준다", async () => {
    const result = await run(ctxFor(teacherC), { course: "영" });
    expect(JSON.stringify(result)).not.toContain("영학생");
  });

  it("양식이 없으면 수업에서 쓰인 항목 기준으로 빈 평가를 센다", async () => {
    const season4 = oid();
    await Season(EVAL_ACADEMY).create({
      _id: season4, school: school1._id, schoolId: "e1", schoolName: "평가학교", year: "2027학년도", term: "2",
    });
    const bare = await Syllabus(EVAL_ACADEMY).create(course(admin, "무양식", [teacherC], season4));
    await enroll(bare, "쓴학생", { 성취도: "A" });
    await enroll(bare, "빈학생", {});
    const result = await run(ctxFor(teacherC, "teacher", school1, season4), { course: "무양식" });
    expect(result.summary).toMatch(/^무양식: 수강생 2명, 빈 평가가 있는 학생 1명\./);
    expect(result.summary).toContain("성취도 1명: 빈학생");
    expect(result.students[0]).toMatchObject({ name: "빈학생", missing: ["성취도"] });
  });

  it("양식이 없으면 한 수업을 골라도 다른 수업에서 쓰인 항목까지 빈칸으로 센다(목록과 같은 기준)", async () => {
    const season5 = oid();
    await Season(EVAL_ACADEMY).create({
      _id: season5, school: school1._id, schoolId: "e1", schoolName: "평가학교", year: "2028학년도", term: "1",
    });
    const full = await Syllabus(EVAL_ACADEMY).create(course(admin, "가득", [teacherC], season5));
    const part = await Syllabus(EVAL_ACADEMY).create(course(admin, "일부", [teacherC], season5));
    await enroll(full, "다쓴학생", { 성취도: "A", 자기평가: "좋음" });
    await enroll(part, "반쓴학생", { 성취도: "A" });
    const result = await run(ctxFor(teacherC, "teacher", school1, season5), { course: "일부" });
    expect(result.summary).toMatch(/^일부: 수강생 1명, 빈 평가가 있는 학생 1명\./);
    expect(result.summary).toContain("자기평가 1명(전원): 반쓴학생");
    expect(result.students[0]).toMatchObject({ name: "반쓴학생", missing: ["자기평가"] });
  });

  it("항목이 많으면 나머지 수를 알린다", async () => {
    const result = await run(ctxFor(teacherC, "teacher", school1, season3), { course: "큰양식" });
    expect(result.courses[0].items).toHaveLength(20);
    expect(result.courses[0].moreItems).toBe(2);
    expect(result.students[0].missing).toHaveLength(21);
  });
});

describe("평가 초안의 수업 범위(#708)", () => {
  const manager = { ...person("eMgr", "학교관리자"), auth: "manager", schools: [{ school: school1._id, schoolId: "e1", schoolAuth: "manager" }] };
  const draft = (user, request) => resolveEvaluationDraftContext({ ctx: ctxFor(user), request });

  it("학교 관리자는 화면처럼 담당이 아닌 수업의 초안도 만든다", async () => {
    const { ctx, stop } = await draft(manager, "수학 B 성취도 초안 다시 써 줘");
    expect(stop).toBeUndefined();
    expect(ctx.pageContext.classTitle).toBe("수학 B");
  });

  it("칸이 이미 다 차 있으면 어느 수업인지와 새로 쓰는 말을 알린다", async () => {
    const { stop } = await draft(manager, "수학 B 성취도 초안 만들어 줘");
    expect(stop).toContain("「수학 B」 수강생 1명의 평가(성취도)는 이미 모두 쓰여 있어");
    expect(stop).toContain("「수학 B 성취도 다시 써 줘」");
    expect((await draft(teacherA, "국어 A 성취도 초안 만들어 줘")).stop).toBeUndefined();
  });

  it("교사는 담당이 아닌 수업의 초안을 만들지 못하고, 관리자도 다른 학교 수업은 못 찾는다", async () => {
    const teacher = await draft(teacherA, "수학 B 성취도 초안 만들어 줘");
    expect(JSON.stringify(teacher)).not.toContain("수학 B");
    const far = await draft(manager, "다른학교 국어 성취도 초안 만들어 줘");
    expect(JSON.stringify(far)).not.toContain("다른학교 국어");
  });

  it("맡은 수업이 없는 관리자가 수업 이름을 빼고 불러도 할 수 없다고 하지 않는다", async () => {
    const seen = await run({ ...ctxFor(manager), userMessage: "수학 B 성취도 초안 써 줘" });
    expect(seen.courses.map((row) => row.classTitle)).toEqual(["수학 B"]);
    for (const summary of [JSON.stringify(await run({ ...ctxFor(manager), userMessage: "세특 초안 써 줘" })), (await draft(manager, "세특 초안 써 줘")).stop]) {
      expect(summary).toContain("학교 관리자라, 이 학교 모든 수업의 평가를 보고 초안을 만들어");
      expect(summary).toContain("수학 B");
      expect(summary).not.toContain("다른학교 국어");
    }
  });

  it("맡은 수업이 없는 관리자가 수업 이름 없이 물으면 수강생이 있는 학교 수업의 현황을 준다", async () => {
    const seen = await run({ ...ctxFor(manager), userMessage: "맡은 수업들의 평가 입력 현황을 보고 보완할 점을 제안해 줘" });
    const titles = seen.courses.map((row) => row.classTitle);
    expect(titles).toEqual(expect.arrayContaining(["국어 A", "수학 B"]));
    expect(titles).not.toContain("다른학교 국어");
    expect(seen.courses.every((row) => row.enrolled > 0)).toBe(true);
    expect(seen.summary).toContain("볼 수 없다고 답하지 말고");
    expect(String(seen.display)).toMatch(/^학교 수업 \d+개/);
    const [first] = (await Enrollment(EVAL_ACADEMY).find({ classTitle: "수학 B" }).select("studentName").lean()).map((row) => row.studentName);
    const one = await run({ ...ctxFor(manager), userMessage: `${first} 학생을 어떻게 도우면 좋을까` }, { student: first });
    expect(one.courses.map((row) => row.classTitle)).toContain("수학 B");
    expect(String(one.display)).toContain("학생이 듣는 학교 수업");
  });
});

test("등급을 고르는 항목은 등급별 인원과 학생을 센다. 한 학생을 물으면 다른 학생의 등급은 붙이지 않는다", async () => {
  const levels = await Syllabus(EVAL_ACADEMY).create(course(teacherA, "등급수업", [teacherA]));
  for (const [name, grade] of [["하나", "A"], ["두리", "B"], ["세나", "A"], ["네오", "B"], ["다온", ""]]) await enroll(levels, name, { 성취도: grade });
  const whole = await run(ctxFor(teacherA), { course: "등급수업" });
  expect(whole.summary).toContain("「성취도」 A 2명(세나, 하나), B 2명(네오, 두리), 빈칸 1명");
  expect((await run(ctxFor(teacherA), { course: "등급수업", student: "다온" })).summary).not.toContain("값별 인원");
});
