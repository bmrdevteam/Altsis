/**
 * 수강 인원(syllabus.count)이 실제 수강 수와 같은지, 정원을 넘지 않는지(메모리 Mongo, 실제 컨트롤러).
 * 신청 줄(p-queue)을 곧바로 실행하게 바꿔, 서버가 여럿일 때처럼 신청끼리도 겹치게 한다.
 */
import mongoose from "mongoose";
import { Enrollment, Registration, Season, Syllabus } from "../../src/models/index.js";
import { enroll, remove } from "../../src/controllers/enrollments.js";
import { EVAL_ACADEMY, startEvalMongo, stopEvalMongo } from "../../src/alter/eval/mongo.js";

jest.mock("p-queue", () => ({
  __esModule: true,
  default: class PQueue {
    on() {
      return this;
    }
    add(task) {
      return Promise.resolve().then(task);
    }
  },
}));

const academyId = EVAL_ACADEMY;
const id = () => new mongoose.Types.ObjectId();
const school = { school: id(), schoolId: "s1", schoolName: "학교" };
let season;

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
  await handler(req, res);
  return res;
};

const createSyllabus = (limit) =>
  Syllabus(academyId).create({
    ...school,
    season: season._id,
    year: "2026학년도",
    term: "1학기",
    user: id(),
    userId: "t1",
    userName: "교사",
    classTitle: "수업",
    limit,
    teachers: [{ _id: id(), userId: "t1", userName: "교사", confirmed: true }],
  });

const createStudents = (n) =>
  Registration(academyId).create(
    Array.from({ length: n }, (_, i) => ({
      ...school,
      season: season._id,
      user: id(),
      userId: `st${i}`,
      userName: `학생${i}`,
      role: "student",
      permissionEnrollmentV2: true,
    }))
  );

const userOf = (reg) => ({ _id: reg.user, academyId, auth: "member", schools: [] });
const enrollAs = (reg, syllabus) =>
  call(enroll, { user: userOf(reg), body: { syllabus: String(syllabus._id), registration: String(reg._id) } });
const cancelAs = (reg, enrollment) => call(remove, { user: userOf(reg), params: { _id: String(enrollment._id) } });
const enrollmentOf = (reg, syllabus) =>
  Enrollment(academyId).findOne({ student: reg.user, syllabus: syllabus._id });

const counts = async (syllabus) => ({
  saved: (await Syllabus(academyId).findById(syllabus._id)).count,
  real: await Enrollment(academyId).countDocuments({ syllabus: syllabus._id }),
});

beforeAll(async () => {
  await startEvalMongo();
  await Enrollment(academyId).init();
});
afterAll(stopEvalMongo);
beforeEach(async () => {
  await Promise.all([Enrollment, Registration, Season, Syllabus].map((Model) => Model(academyId).deleteMany({})));
  season = await Season(academyId).create({ ...school, year: "2026학년도", term: "1학기", isActivated: true });
});

test("신청과 취소가 겹쳐도 인원이 실제 수강 수와 같다", async () => {
  const syllabus = await createSyllabus(0);
  const students = await createStudents(16);
  const leaving = students.slice(0, 6);
  for (const reg of leaving) expect((await enrollAs(reg, syllabus)).statusCode).toBe(200);
  const enrollments = await Promise.all(leaving.map((reg) => enrollmentOf(reg, syllabus)));

  const results = await Promise.all([
    ...students.slice(6).map((reg) => enrollAs(reg, syllabus)),
    ...leaving.map((reg, i) => cancelAs(reg, enrollments[i])),
  ]);

  expect(results.map((res) => res.statusCode)).toEqual(Array(16).fill(200));
  expect(await counts(syllabus)).toEqual({ saved: 10, real: 10 });
});

test("같은 취소가 겹치면 한 번만 줄고 나머지는 404다", async () => {
  const syllabus = await createSyllabus(0);
  const [reg, other] = await createStudents(2);
  await enrollAs(reg, syllabus);
  await enrollAs(other, syllabus);
  const enrollment = await enrollmentOf(reg, syllabus);

  const results = await Promise.all([1, 2, 3].map(() => cancelAs(reg, enrollment)));

  expect(results.map((res) => res.statusCode).sort()).toEqual([200, 404, 404]);
  expect(await counts(syllabus)).toEqual({ saved: 1, real: 1 });
});

test("한꺼번에 신청해도 정원을 넘지 않는다", async () => {
  const syllabus = await createSyllabus(3);
  const students = await createStudents(8);

  const results = await Promise.all(students.map((reg) => enrollAs(reg, syllabus)));

  expect(results.filter((res) => res.statusCode === 200)).toHaveLength(3);
  expect(results.filter((res) => res.statusCode === 409)).toHaveLength(5);
  expect(await counts(syllabus)).toEqual({ saved: 3, real: 3 });
});

test("같은 학생의 신청이 겹쳐 저장에 실패하면 잡은 자리를 돌려준다", async () => {
  const syllabus = await createSyllabus(5);
  const [reg] = await createStudents(1);

  const results = await Promise.all([1, 2, 3].map(() => enrollAs(reg, syllabus)));

  expect(results.filter((res) => res.statusCode === 200)).toHaveLength(1);
  expect(await counts(syllabus)).toEqual({ saved: 1, real: 1 });
});
