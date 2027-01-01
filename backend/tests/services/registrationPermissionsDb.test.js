/** 역할을 바꾸거나 등록을 복사할 때 세 권한이 그 학기의 설정을 따르는지(메모리 Mongo, 실제 컨트롤러). */
import mongoose from "mongoose";
import { Registration, Season, User } from "../../src/models/index.js";
import { copyFromSeason, update } from "../../src/controllers/registrations.js";
import { EVAL_ACADEMY, startEvalMongo, stopEvalMongo } from "../../src/alter/eval/mongo.js";

const academyId = EVAL_ACADEMY;
const admin = { _id: new mongoose.Types.ObjectId(), academyId, auth: "admin" };
const school = { school: new mongoose.Types.ObjectId(), schoolId: "s1", schoolName: "학교" };

const call = async (handler, req) => {
  const res = {
    statusCode: 200,
    status(code) {
      this.statusCode = code;
      return this;
    },
    send(body) {
      this.body = body;
      return this;
    },
  };
  await handler({ user: admin, ...req }, res);
  return res;
};

/** 교사는 수업 개설·평가, 학생은 수강신청이 되는 학기 */
const createSeason = (term, exceptions = []) =>
  Season(academyId).create({
    ...school,
    year: "2026학년도",
    term,
    permissionSyllabusV2: { teacher: true, student: false, exceptions },
    permissionEnrollmentV2: { teacher: false, student: true, exceptions: [] },
    permissionEvaluationV2: { teacher: true, student: false, exceptions: [] },
  });

const TEACHER = [true, false, true];
const STUDENT = [false, true, false];
const NONE = [false, false, false];
const permissionsOf = (reg) => [reg.permissionSyllabusV2, reg.permissionEnrollmentV2, reg.permissionEvaluationV2];

const register = async (season, userId, role, [syllabus, enrollment, evaluation]) => {
  const user = await User(academyId).create({ userId, userName: userId, auth: "member", academyId });
  return Registration(academyId).create({
    ...school,
    season: season._id,
    user: user._id,
    userId,
    userName: userId,
    role,
    permissionSyllabusV2: syllabus,
    permissionEnrollmentV2: enrollment,
    permissionEvaluationV2: evaluation,
  });
};

const changeRole = async (reg, role) => {
  const res = await call(update, { params: { _id: String(reg._id) }, body: { role } });
  expect(res.statusCode).toBe(200);
  return permissionsOf(await Registration(academyId).findById(reg._id));
};

beforeAll(startEvalMongo);
afterAll(stopEvalMongo);
beforeEach(() => Promise.all([Registration, Season, User].map((Model) => Model(academyId).deleteMany({}))));

describe("역할 변경", () => {
  test.each([
    ["teacher", "student", TEACHER, STUDENT],
    ["teacher", "parent", TEACHER, NONE],
    ["student", "teacher", STUDENT, TEACHER],
  ])("%s → %s", async (from, to, before, after) => {
    const reg = await register(await createSeason("1학기"), "user1", from, before);
    expect(await changeRole(reg, to)).toEqual(after);
  });

  test("예외로 지정한 사람은 예외 값을 따르고, 학부모가 되면 받지 않는다", async () => {
    const season = await createSeason("1학기", [{ userId: "user1", isAllowed: true }]);
    const reg = await register(season, "user1", "teacher", TEACHER);
    expect(await changeRole(reg, "student")).toEqual([true, true, false]);
    expect(await changeRole(reg, "parent")).toEqual(NONE);
  });

  test("역할이 그대로면 권한도 그대로다", async () => {
    const reg = await register(await createSeason("1학기"), "user1", "teacher", [false, true, false]);
    expect(await changeRole(reg, "teacher")).toEqual([false, true, false]);
  });
});

test("등록 복사는 붙여 넣는 학기의 설정으로 권한을 정한다", async () => {
  const from = await createSeason("1학기");
  const to = await createSeason("2학기", [{ userId: "blocked", isAllowed: false }]);
  await register(from, "teacher", "teacher", NONE);
  await register(from, "blocked", "teacher", TEACHER);
  await register(from, "student", "student", STUDENT);
  await register(from, "parent", "parent", NONE);

  const res = await call(copyFromSeason, { body: { fromSeason: String(from._id), toSeason: String(to._id) } });

  expect(res.statusCode).toBe(200);
  const copied = await Registration(academyId).find({ season: to._id });
  expect(Object.fromEntries(copied.map((reg) => [reg.userId, permissionsOf(reg)]))).toEqual({
    teacher: TEACHER,
    blocked: [false, false, true],
    student: STUDENT,
    parent: NONE,
  });
});
