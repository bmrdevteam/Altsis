/**
 * get_student_records 범위: 실제 DB(암호화된 기록)에서 기록 양식의 열람 권한대로만,
 * 개인정보·파일 필드 없이, 이번 학기·이 학교 학생 한 명의 기록만 나온다.
 */
import mongoose from "mongoose";
import { Archive, Registration, School, Season } from "../../../models/index.js";
import { EVAL_ACADEMY, startEvalMongo, stopEvalMongo } from "../../eval/mongo.js";
import { createAgentTools } from "../registry.js";

const oid = () => new mongoose.Types.ObjectId();
const school1 = { _id: oid(), schoolId: "r1", schoolName: "기록학교" };
const school2 = { _id: oid(), schoolId: "r2", schoolName: "먼학교" };
const person = (userId, userName, extra = {}) => ({ _id: oid(), userId, userName, auth: "member", ...extra });
const teacherA = person("rA", "가교사");
const teacherB = person("rB", "나교사");
const manager = person("rM", "관리교사", { schools: [{ school: school1._id, schoolId: "r1", schoolAuth: "manager" }] });
const season1 = oid();
const season2 = oid();
const season3 = oid();

const FORM_ARCHIVE = [
  {
    label: "상담기록",
    dataType: "array",
    fields: [{ label: "날짜" }, { label: "내용" }, { label: "보호자 연락처" }],
    authTeacher: "viewAndEditMyStudents",
  },
  {
    label: "활동기록",
    dataType: "array",
    fields: [{ label: "활동" }, { label: "사진", type: "file-image" }],
    authTeacher: "viewAndEditStudents",
  },
  { label: "관리자메모", dataType: "object", fields: [{ label: "메모" }], authManager: "viewAndEdit" },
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

const run = (ctx, args) => createAgentTools().find((tool) => tool.name === "get_student_records").execute(ctx, args);

const students = {};
const addStudent = async (name, { school = school1, season = season1, teacher } = {}) => {
  const user = oid();
  await Registration(EVAL_ACADEMY).create({
    season,
    school: school._id,
    schoolId: school.schoolId,
    user,
    userId: `id-${name}`,
    userName: name,
    role: "student",
    grade: "2학년",
    group: "2반",
    teacher: teacher?._id,
  });
  students[name] = { user, school };
  return user;
};

const saveArchive = (name, data) =>
  new (Archive(EVAL_ACADEMY))({
    school: students[name].school._id,
    user: students[name].user,
    userName: name,
    data,
  }).save();

beforeAll(async () => {
  await startEvalMongo();
  await Season(EVAL_ACADEMY).create([
    { _id: season1, school: school1._id, schoolId: "r1", schoolName: "기록학교", year: "2026학년도", term: "2" },
    { _id: season2, school: school1._id, schoolId: "r1", schoolName: "기록학교", year: "2026학년도", term: "1" },
    { _id: season3, school: school2._id, schoolId: "r2", schoolName: "먼학교", year: "2026학년도", term: "2" },
  ]);
  await School(EVAL_ACADEMY).create([
    { ...school1, formArchive: FORM_ARCHIVE },
    { ...school2, formArchive: FORM_ARCHIVE },
  ]);
  for (const [user, season, school] of [
    [teacherA, season1, school1],
    [teacherB, season1, school1],
    [manager, season1, school1],
  ]) {
    await Registration(EVAL_ACADEMY).create({
      season, school: school._id, user: user._id, userId: user.userId, userName: user.userName, role: "teacher",
    });
  }
  await addStudent("가학생", { teacher: teacherA });
  await addStudent("나학생", { teacher: teacherB });
  await addStudent("김민", { teacher: teacherA });
  await addStudent("김민수", { teacher: teacherA });
  await addStudent("긴기록", { teacher: teacherA });
  await addStudent("먼학생", { school: school2, season: season3, teacher: teacherA });
  await addStudent("옛학생", { season: season2, teacher: teacherA });
  await saveArchive("가학생", {
    상담기록: [{ 날짜: "2026-11-02", 내용: "진로 상담함", "보호자 연락처": "010-1234-5678" }],
    활동기록: [{ 활동: "봉사활동", 사진: "photo.png" }],
    관리자메모: { 메모: "관리자만봄" },
  });
  await saveArchive("나학생", {
    상담기록: [{ 날짜: "2026-11-03", 내용: "나학생상담비밀" }],
    활동기록: [{ 활동: "동아리" }],
  });
  await saveArchive("긴기록", {
    활동기록: Array.from({ length: 30 }, (_, i) => ({ 활동: `활동${i} ${"긴 설명 ".repeat(30)}` })),
    상담기록: Array.from({ length: 40 }, (_, i) => ({ 날짜: `11-${i}`, 내용: `상담${i} ${"길게 ".repeat(60)}` })),
  });
  await saveArchive("먼학생", { 활동기록: [{ 활동: "먼학교활동" }] });
  await saveArchive("옛학생", { 활동기록: [{ 활동: "옛활동" }] });
}, 120000);

afterAll(async () => {
  await stopEvalMongo();
});

describe("get_student_records 범위", () => {
  it("기록은 저장소에 암호화되어 있다", async () => {
    const raw = await Archive(EVAL_ACADEMY).collection.findOne({ userName: "가학생" });
    expect(JSON.stringify(raw)).not.toContain("진로");
  });

  it("담임은 상담·활동 기록을 보고, 개인정보·파일 필드와 관리자 항목은 빠진다", async () => {
    const result = await run(ctxFor(teacherA), { student: "가학생" });
    expect(result.summary).toBe("가학생: 볼 수 있는 기록 항목 2개, 권한 없는 항목 1개 제외");
    expect(result.items.map((row) => row.label)).toEqual(["상담기록", "활동기록"]);
    expect(result.items[0].entries).toEqual([{ 날짜: "2026-11-02", 내용: "진로 상담함" }]);
    const text = JSON.stringify(result);
    for (const hidden of ["010-1234", "보호자", "photo.png", "사진", "관리자만봄", "id-가학생"]) {
      expect(text).not.toContain(hidden);
    }
  });

  it("담임이 아니면 내 학생 항목(상담)은 못 보고 전체 학생 항목만 본다", async () => {
    const result = await run(ctxFor(teacherA), { student: "나학생" });
    expect(result.items.map((row) => row.label)).toEqual(["활동기록"]);
    expect(JSON.stringify(result)).not.toContain("나학생상담비밀");
    const only = await run(ctxFor(teacherA), { student: "나학생", item: "상담" });
    expect(only.summary).toBe("나학생 학생의 기록 중 볼 권한이 있는 항목이 없습니다.");
    expect(JSON.stringify(only)).not.toContain("나학생상담비밀");
  });

  it("학교 관리자는 관리자 항목도 본다", async () => {
    const result = await run(ctxFor(manager), { student: "가학생", item: "관리자" });
    expect(result.items).toEqual([{ label: "관리자메모", values: { 메모: "관리자만봄" } }]);
  });

  it("이름이 여럿 맞으면 기록 없이 고르게 하고, 정확히 같은 이름이 있으면 그 학생을 고른다", async () => {
    const many = await run(ctxFor(teacherA), { student: "김" });
    expect(many.summary).toBe("이름이 맞는 학생 2명. 한 명을 골라 주세요.");
    expect(many.matches).toEqual([
      { name: "김민", grade: "2학년", group: "2반" },
      { name: "김민수", grade: "2학년", group: "2반" },
    ]);
    expect(many.items).toEqual([]);
    const one = await run(ctxFor(teacherA), { student: "김민" });
    expect(one.student.name).toBe("김민");
  });

  it("다른 학교·다른 학기 학생은 찾지 않는다", async () => {
    for (const name of ["먼학생", "옛학생"]) {
      const result = await run(ctxFor(teacherA), { student: name });
      expect(result.summary).toBe("그 이름의 학생이 이번 학기 이 학교에 없습니다.");
    }
    const far = await run(ctxFor(teacherA, "teacher", school2, season1), { student: "먼학생" });
    expect(JSON.stringify(far)).not.toContain("먼학교활동");
  });

  it("긴 기록은 최근 것부터 줄이고 줄였다고 알린다", async () => {
    const result = await run(ctxFor(teacherA), { student: "긴기록" });
    expect(JSON.stringify(result).length).toBeLessThan(8000);
    expect(result.truncated).toBe(true);
    expect(result.summary).toContain("(일부만)");
    const counsel = result.items.find((row) => row.label === "상담기록");
    expect(counsel.total).toBe(40);
    expect(counsel.entries[0].내용).toMatch(/^상담39 /);
    expect(counsel.entries.length + counsel.moreEntries).toBe(40);
  });

  it("학생 계정은 거절한다", async () => {
    const result = await run(ctxFor(person("rS", "학생"), "student"), { student: "가학생" });
    expect(result.error).toBe("권한이 없습니다.");
    expect(JSON.stringify(result)).not.toContain("진로");
  });
});
