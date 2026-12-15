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
    fields: [{ label: "활동" }, { label: "사진", type: "file-image" }, { label: "메모" }],
    authTeacher: "viewAndEditStudents",
  },
  { label: "관리자메모", dataType: "object", fields: [{ label: "메모" }], authManager: "viewAndEdit" },
  {
    label: "보호자 연락처",
    dataType: "object",
    fields: [{ label: "관계" }, { label: "번호" }],
    authTeacher: "viewAndEditStudents",
  },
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
const addStudent = async (name, { school = school1, season = season1, teacher, subTeacher, grade = "2학년", key = name } = {}) => {
  const user = oid();
  await Registration(EVAL_ACADEMY).create({
    season,
    school: school._id,
    schoolId: school.schoolId,
    user,
    userId: `id-${name}`,
    userName: name,
    role: "student",
    grade,
    group: "2반",
    teacher: teacher?._id,
    subTeacher: subTeacher?._id,
  });
  students[key] = { user, school };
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
  await addStudent("부담임만", { subTeacher: teacherA });
  await addStudent("동명", { grade: "1학년", key: "동명1", teacher: teacherA });
  await addStudent("동명", { grade: "3학년", key: "동명3", teacher: teacherA });
  await addStudent("이수", { teacher: teacherA });
  for (const prefix of "가나다라마바사아자차") await addStudent(`${prefix}이수`, { teacher: teacherA });
  await addStudent("기록없음", { teacher: teacherA });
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
  await saveArchive("부담임만", { 상담기록: [{ 내용: "부담임상담" }] });
  await saveArchive("동명3", { 상담기록: [{ 내용: "삼학년상담" }] });
  await saveArchive("이수", {
    상담기록: [{ 내용: "이수상담" }],
    활동기록: [{ 활동: "중첩", 메모: { 집주소: "행복로 12", 소감: "좋았음" } }],
    "보호자 연락처": { 관계: "모", 번호: "02-555-1234" },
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
    expect(result.summary).toBe(
      "가학생: 볼 수 있는 기록 항목 2개. 이 계정에 열람 권한이 없어 뺀 항목 1개: 「관리자메모」. 볼 권한은 학교 관리자가 기록 양식 항목의 권한에서 정합니다."
    );
    expect(result.items.map((row) => row.label)).toEqual(["상담기록", "활동기록"]);
    expect(result.items[0].entries).toEqual([{ 줄: 1, 날짜: "2026-11-02", 내용: "진로 상담함" }]);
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
    // 빈 기록인지 권한 문제인지 첫 답에서 가르도록 뺀 항목 이름을 밝힌다(#1149).
    expect(only.summary).toBe(
      "나학생 학생 기록: 이 계정에 열람 권한이 없어 뺀 항목 1개: 「상담기록」. 볼 권한은 학교 관리자가 기록 양식 항목의 권한에서 정합니다. 빈 기록이 아니라 권한 문제입니다."
    );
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

  it("이름 없이 부르면 없는 학생이라 하지 않고 이름이 필요하다고 알린다", async () => {
    for (const args of [{}, { student: "" }, { student: "   " }, { grade: "1" }]) {
      const result = await run(ctxFor(teacherA), args);
      expect(result.summary).toBe("학생 이름이 필요합니다. student에 이름을 넣어 다시 부르세요.");
      expect(result.items).toEqual([]);
    }
  });

  it("긴 기록은 최근 것부터 줄이고 줄였다고 알린다", async () => {
    const result = await run(ctxFor(teacherA), { student: "긴기록" });
    expect(JSON.stringify(result).length).toBeLessThan(8000);
    expect(result.truncated).toBe(true);
    expect(result.summary).toContain("(일부만)");
    const counsel = result.items.find((row) => row.label === "상담기록");
    expect(counsel.total).toBe(40);
    expect(counsel.entries[0].내용).toMatch(/^상담39 /);
    // 줄 번호는 저장 순서(1부터): 지우기 도구가 이 번호로 고른다(#1252).
    expect(counsel.entries[0].줄).toBe(40);
    expect(counsel.entries.length + counsel.moreEntries).toBe(40);
  });

  it("부담임만 맡은 학생도 화면처럼 내 학생 항목을 본다", async () => {
    const result = await run(ctxFor(teacherA), { student: "부담임만", item: "상담" });
    expect(result.items[0].entries).toEqual([{ 줄: 1, 내용: "부담임상담" }]);
  });

  it("같은 이름이 여럿이면 학년으로 골라 읽는다", async () => {
    const many = await run(ctxFor(teacherA), { student: "동명" });
    expect(many.matches.map((row) => row.grade)).toEqual(["1학년", "3학년"]);
    const one = await run(ctxFor(teacherA), { student: "동명", grade: "3학년", item: "상담" });
    expect(one.items[0].entries).toEqual([{ 줄: 1, 내용: "삼학년상담" }]);
  });

  it("이름이 같은 학생은 이름 일부가 겹치는 학생이 많아도 찾는다", async () => {
    const result = await run(ctxFor(teacherA), { student: "이수" });
    expect(result.student.name).toBe("이수");
  });

  it("개인정보 이름의 항목과 값 안의 개인정보 키는 뺀다", async () => {
    const result = await run(ctxFor(teacherA), { student: "이수" });
    const text = JSON.stringify(result);
    for (const hidden of ["보호자", "02-555", "행복로", "집주소"]) expect(text).not.toContain(hidden);
    expect(text).toContain("좋았음");
  });

  it("기록이 없는 학생과 없는 항목 이름을 구분해 알린다", async () => {
    const none = await run(ctxFor(teacherA), { student: "기록없음" });
    expect(none.items.map((row) => row.label)).toEqual(["상담기록", "활동기록"]);
    expect(none.items.every((row) => row.total === 0)).toBe(true);
    const missing = await run(ctxFor(teacherA), { student: "가학생", item: "없는항목" });
    // 이름 조건이 비면 볼 수 있는 항목 이름을 함께 적고 표를 그리지 말라고 한다(#1180).
    expect(missing.summary).toContain("이름에 「없는항목」이 들어간 기록 항목은 없습니다(가학생 학생에서 볼 수 있는 항목");
    expect(missing.summary).toContain("「상담기록」");
    expect(missing.items).toEqual([]);
    // 띄어쓰기가 달라도 같은 항목으로 찾는다.
    const spaced = await run(ctxFor(teacherA), { student: "기록없음", item: "상담 기록" });
    expect(spaced.items.map((row) => row.label)).toEqual(["상담기록"]);
  });

  it("학생 계정은 거절한다", async () => {
    const result = await run(ctxFor(person("rS", "학생"), "student"), { student: "가학생" });
    expect(result.error).toBe("권한이 없습니다.");
    expect(JSON.stringify(result)).not.toContain("진로");
  });
});
