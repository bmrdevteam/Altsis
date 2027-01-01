/** 수강을 취소할 때 써 둔 평가를 보관했다가 다시 신청하면 되살린다(#2552). 메모리 Mongo로 컨트롤러까지 본다. */
jest.mock("p-queue", () => ({ __esModule: true, default: class { add(run) { return run(); } on() {} } }));

import mongoose from "mongoose";
import { EVAL_ACADEMY, startEvalMongo, stopEvalMongo } from "../../src/alter/eval/mongo.js";
import { enroll, remove } from "../../src/controllers/enrollments.js";
import { Enrollment, KeptEvaluation, Registration, Season, Syllabus } from "../../src/models/index.js";
import { dropKeptEvaluation, keepEvaluation, restoreEvaluation } from "../../src/services/keptEvaluation.js";
import { deleteSyllabus } from "../../src/services/syllabusDelete.js";

const academyId = EVAL_ACADEMY;
const id = () => new mongoose.Types.ObjectId();
const enrolled = (evaluation, over = {}) =>
  new (Enrollment(academyId))({ syllabus: id(), student: id(), season: id(), school: id(), classTitle: "과학", evaluation, ...over });
const rawOf = (one) => KeptEvaluation(academyId).collection.findOne({ syllabus: one.syllabus, student: one.student });

beforeAll(startEvalMongo);
afterAll(stopEvalMongo);

const cancel = async (enrollment) => {
  const user = { _id: enrollment.student, academyId, userId: "s", userName: "s", schools: [] };
  const res = { status: jest.fn(() => res), send: jest.fn(() => res) };
  await remove({ params: { _id: String(enrollment._id) }, user }, res);
  return res.status.mock.calls[0][0];
};
const register = (one) =>
  Registration(academyId).collection.insertOne({ season: one.season, user: one.student, school: one.school, role: "student", permissionEnrollmentV2: true });

test("취소하면 평가를 암호화해 보관하고, 다시 신청한 기록의 빈 칸에만 되살린 뒤 지운다", async () => {
  const first = await enrolled({ 멘토평가: "잘함", 자기평가: "옛 글" }).save();
  await register(first);
  expect(await cancel(first)).toBe(200);
  expect(await Enrollment(academyId).findById(first._id)).toBeNull();

  const raw = await rawOf(first);
  expect(raw._ct).toBeTruthy();
  expect(JSON.stringify(raw)).not.toContain("잘함");

  const again = enrolled({ 자기평가: "이어받은 글" }, { syllabus: first.syllabus, student: first.student });
  await restoreEvaluation(academyId, again);
  await again.save();
  await dropKeptEvaluation(academyId, again);
  const saved = await Enrollment(academyId).findById(again._id);
  expect(saved.evaluation).toEqual({ 멘토평가: "잘함", 자기평가: "이어받은 글" });
  expect(saved.hasEvaluation).toBe(true);
  expect(await rawOf(first)).toBeNull();
});

test("보관하지 못하면 취소하지 않는다", async () => {
  const one = await enrolled({ 멘토평가: "잘함" }).save();
  await register(one);
  const save = jest.spyOn(KeptEvaluation(academyId).prototype, "save").mockRejectedValueOnce(new Error("저장 실패"));
  expect(await cancel(one)).toBe(500);
  save.mockRestore();
  expect((await Enrollment(academyId).findById(one._id)).evaluation).toEqual({ 멘토평가: "잘함" });
});

test("두 번 취소하면 나중 글로 바뀌고, 빈 평가는 보관하지 않고, 남의 것은 되살리지 않는다", async () => {
  const one = enrolled({ 멘토평가: "처음" });
  await keepEvaluation(academyId, one);
  one.evaluation = { 멘토평가: "나중" };
  await keepEvaluation(academyId, one);
  const again = enrolled({}, { syllabus: one.syllabus, student: one.student });
  await restoreEvaluation(academyId, again);
  expect(again.evaluation).toEqual({ 멘토평가: "나중" });

  const other = enrolled({}, { syllabus: one.syllabus });
  await restoreEvaluation(academyId, other);
  expect(other.evaluation).toEqual({});

  const blank = enrolled({ 멘토평가: " " });
  await keepEvaluation(academyId, blank);
  expect(await rawOf(blank)).toBeNull();
});

test("수업을 지우면 보관한 평가도 지운다", async () => {
  const one = enrolled({ 멘토평가: "잘함" });
  await keepEvaluation(academyId, one);
  await deleteSyllabus(academyId, { _id: one.syllabus, delete: async () => Syllabus(academyId).deleteOne({ _id: one.syllabus }) });
  expect(await rawOf(one)).toBeNull();
});

test("학생이 신청 → 취소 → 다시 신청하면 써 둔 평가가 돌아온다", async () => {
  const [school, student] = [id(), id()];
  const names = { school, schoolId: "kept1", schoolName: "보관중", year: "2026학년도", term: "1학기" };
  const season = await Season(academyId).create({ ...names, isActivated: true });
  const syllabus = await Syllabus(academyId).create({
    ...names, season: season._id, user: id(), userId: "t", userName: "t", classTitle: "보관 수업", time: [], point: 1, limit: 0, count: 0,
    teachers: [{ _id: id(), userId: "t", userName: "t", confirmed: true }],
  });
  const registration = id();
  await Registration(academyId).collection.insertOne({
    _id: registration, ...names, season: season._id, user: student, userId: "s", userName: "s", role: "student", permissionEnrollmentV2: true, formEvaluation: [],
  });
  const apply = async () => {
    const res = { status: jest.fn(() => res), send: jest.fn(() => res) };
    const user = { _id: student, academyId, userId: "s", userName: "s", schools: [] };
    await enroll({ body: { syllabus: String(syllabus._id), registration: String(registration) }, user }, res);
    expect([res.status.mock.calls[0][0], res.send.mock.calls[0][0]]).toEqual([200, {}]);
    return Enrollment(academyId).findOne({ syllabus: syllabus._id, student });
  };

  const first = await apply();
  first.evaluation = { 멘토평가: "잘함" };
  first.markModified("evaluation");
  await first.save();
  expect(await cancel(first)).toBe(200);
  const again = await apply();
  expect(String(again._id)).not.toBe(String(first._id));
  expect(again.evaluation).toEqual({ 멘토평가: "잘함" });
  expect((await Syllabus(academyId).findById(syllabus._id)).count).toBe(1);
  expect(await KeptEvaluation(academyId).countDocuments({ syllabus: syllabus._id })).toBe(0);
});
