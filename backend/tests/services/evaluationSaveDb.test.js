/**
 * 평가 저장(PUT /enrollments/:_id/evaluation)이 다른 저장과 겹쳐도 평가가 남는지 실제 DB(암호화된 평가)로 본다.
 * 메모리 DB에서만 돈다(alter/eval/mongo.js).
 */
import mongoose from "mongoose";
import httpMocks from "node-mocks-http";
import { startEvalMongo, stopEvalMongo, EVAL_ACADEMY } from "../../src/alter/eval/mongo.js";
import { AltForm, AltSheetRow, Enrollment, Registration, Syllabus } from "../../src/models/index.js";
import * as enrollments from "../../src/controllers/enrollments.js";
import * as syllabuses from "../../src/controllers/syllabuses.js";
import { importEvaluationFromBoardForm, importEvaluationFromCsv } from "../../src/services/evaluationImport.js";
import { changeEvaluation } from "../../src/services/evaluationStore.js";

// 컨트롤러가 끌어오는 p-queue는 ESM 전용이라 jest(바벨 변환)가 읽지 못한다. 여기서는 수강신청 줄을 쓰지 않는다.
jest.mock("p-queue", () => ({
  __esModule: true,
  default: class {
    on() {}
    add() {}
  },
}));

const oid = () => new mongoose.Types.ObjectId();
const FORM = [
  { label: "멘토평가", type: "input", combineBy: "term", authOption: "editByTeacher" },
  { label: "성취도", type: "input", combineBy: "year", authOption: "editByTeacher" },
  { label: "자기평가", type: "input", combineBy: "term", authOption: "editByStudent" },
];

let school;
let season;
let teacher;
let student;

const register = (user, role) =>
  Registration(EVAL_ACADEMY).collection.insertOne({
    season, school, user: user._id, role, year: "2026학년도", term: "1학기",
    formEvaluation: FORM, permissionEvaluationV2: true, permissionSyllabusV2: true,
  });

beforeAll(async () => {
  await startEvalMongo();
  await Enrollment(EVAL_ACADEMY).init();
});
afterAll(stopEvalMongo);
beforeEach(async () => {
  [school, season] = [oid(), oid()];
  teacher = { _id: oid(), academyId: EVAL_ACADEMY, auth: "member", schools: [] };
  student = { _id: oid(), academyId: EVAL_ACADEMY, auth: "member", schools: [] };
  await register(teacher, "teacher");
  await register(student, "student");
});

const enroll = (extra = {}) =>
  Enrollment(EVAL_ACADEMY).create({
    syllabus: oid(), season, school, year: "2026학년도", term: "1학기", classTitle: "과학", subject: ["과학"],
    teachers: [{ _id: teacher._id, userId: "t1", userName: "김교사" }],
    student: student._id, studentId: "s1", studentName: "학생", evaluation: { 멘토평가: "", 성취도: "", 자기평가: "" },
    ...extra,
  });
const read = (one) => Enrollment(EVAL_ACADEMY).findById(one._id);
const evaluationOf = async (one) => (await read(one)).evaluation;
const call = async (handler, user, one, body = {}) => {
  const res = httpMocks.createResponse();
  await handler({ user, body, params: { _id: String(one._id) }, query: {} }, res);
  return { status: res._getStatusCode(), body: res._getData() };
};
const save = (user, one, evaluation) => call(enrollments.updateEvaluation, user, one, { evaluation });

/** 다음 findById 한 번이 문서를 읽은 직후, 그 요청이 저장하기 전에 다른 저장을 끼워 넣는다. */
const betweenReadAndSave = (other) => {
  const Model = Enrollment(EVAL_ACADEMY);
  const original = Model.findById.bind(Model);
  jest.spyOn(Model, "findById").mockImplementationOnce((...args) => {
    const query = original(...args);
    const exec = query.exec.bind(query);
    query.exec = async () => {
      const doc = await exec();
      await other();
      return doc;
    };
    return query;
  });
};
afterEach(() => jest.restoreAllMocks());

describe("학생이 평가가 아닌 칸을 바꾸는 사이 교사가 평가를 저장하면", () => {
  test.each([
    ["메모", enrollments.updateMemo, { memo: "준비물" }, { memo: "준비물" }],
    ["숨김", enrollments.hideFromCalendar, {}, { isHiddenFromCalendar: true }],
    ["다시 보이기", enrollments.showOnCalendar, {}, { isHiddenFromCalendar: false }],
  ])("%s 저장 뒤에도 평가가 남는다", async (_name, handler, body, expected) => {
    const one = await enroll({ isHiddenFromCalendar: handler === enrollments.showOnCalendar });
    betweenReadAndSave(() => save(teacher, one, { 멘토평가: "새 평가" }));
    expect((await call(handler, student, one, body)).status).toBe(200);
    const after = await read(one);
    expect(after.evaluation.멘토평가).toBe("새 평가");
    expect(after.hasEvaluation).toBe(true);
    expect(after).toMatchObject(expected);
  });

  test("본인이 아니면 바꾸지 못한다", async () => {
    const one = await enroll();
    expect((await call(enrollments.updateMemo, teacher, one, { memo: "x" })).status).toBe(403);
    expect((await read(one)).memo).toBeUndefined();
  });
});

describe("평가 저장끼리 겹치면", () => {
  test("먼저 저장된 다른 항목 위에 다시 얹는다", async () => {
    const one = await enroll();
    betweenReadAndSave(() => save(student, one, { 자기평가: "학생 글" }));
    expect((await save(teacher, one, { 멘토평가: "교사 글" })).status).toBe(200);
    expect(await evaluationOf(one)).toEqual({ 멘토평가: "교사 글", 성취도: "", 자기평가: "학생 글" });
  });

  test("교사와 학생이 동시에 저장해도 둘 다 남는다", async () => {
    const list = await Promise.all(Array.from({ length: 10 }, () => enroll({ student: student._id, subject: [] })));
    const results = await Promise.all(
      list.flatMap((one) => [save(teacher, one, { 멘토평가: "교사 글", 성취도: "A" }), save(student, one, { 자기평가: "학생 글" })])
    );
    expect(results.every((one) => one.status === 200)).toBe(true);
    for (const one of list) expect(await evaluationOf(one)).toEqual({ 멘토평가: "교사 글", 성취도: "A", 자기평가: "학생 글" });
  });

  test("계속 겹치면 503으로 알리고 저장하지 않는다", async () => {
    const one = await enroll();
    const conflict = Object.assign(new Error("겹침"), { name: "VersionError" });
    jest.spyOn(mongoose.Model.prototype, "save").mockRejectedValue(conflict);
    const result = await save(teacher, one, { 멘토평가: "교사 글" });
    jest.restoreAllMocks();
    expect(result).toMatchObject({ status: 503, body: { message: "EVALUATION_SAVE_BUSY" } });
    expect((await evaluationOf(one)).멘토평가).toBe("");
  });

  test("그사이 수강이 지워졌으면 404이고 되살리지 않는다", async () => {
    const one = await enroll();
    betweenReadAndSave(() => Enrollment(EVAL_ACADEMY).deleteOne({ _id: one._id }));
    expect((await save(teacher, one, { 멘토평가: "교사 글" })).status).toBe(404);
    expect(await read(one)).toBeNull();
  });
});

test("같은 교과목 수강에는 학기 항목은 그 학기에만, 학년도 항목은 모두에 넣는다", async () => {
  const one = await enroll();
  const sameTerm = await enroll({ evaluation: { 자기평가: "그대로" } });
  const otherTerm = await enroll({ season: oid(), term: "2학기", evaluation: { 멘토평가: "2학기 글" } });
  const otherSubject = await enroll({ subject: ["국어"], evaluation: { 멘토평가: "국어 글" } });
  await save(teacher, one, { 멘토평가: "1학기 글", 성취도: "A" });
  expect(await evaluationOf(sameTerm)).toEqual({ 멘토평가: "1학기 글", 성취도: "A", 자기평가: "그대로" });
  expect(await evaluationOf(otherTerm)).toEqual({ 멘토평가: "2학기 글", 성취도: "A" });
  expect(await evaluationOf(otherSubject)).toEqual({ 멘토평가: "국어 글" });
});

describe("평가 가져오기", () => {
  /** 가져오기가 명단을 모두 읽은 직후(첫 저장 전)에 다른 저장을 끼워 넣는다. */
  const afterRosterRead = (other) => {
    const Model = Enrollment(EVAL_ACADEMY);
    const original = Model.find.bind(Model);
    jest.spyOn(Model, "find").mockImplementationOnce((...args) => {
      const query = original(...args);
      const exec = query.exec.bind(query);
      query.exec = async () => {
        const docs = await exec();
        await other();
        return docs;
      };
      return query;
    });
  };

  test("CSV: 명단을 읽은 뒤 교사가 쓴 칸은 두고, 남은 빈 칸만 채운다", async () => {
    const one = await enroll();
    const sibling = await enroll({ evaluation: { 성취도: "B" } });
    afterRosterRead(() => save(teacher, { _id: one._id }, { 멘토평가: "교사 글" }));
    const stats = await importEvaluationFromCsv(EVAL_ACADEMY, {
      syllabus: { _id: one.syllabus },
      rows: [{ studentId: "s1", evaluation: { 멘토평가: "CSV 글", 성취도: "A" } }],
      formEvaluation: FORM,
    });
    expect(stats).toMatchObject({ filled: 1, skippedExisting: 1 });
    expect(await evaluationOf(one)).toEqual({ 멘토평가: "교사 글", 성취도: "A", 자기평가: "" });
    expect((await evaluationOf(sibling)).성취도).toBe("B");
  });

  test("보드 응답: 명단을 읽은 뒤 학생이 쓴 자기평가가 남는다", async () => {
    const one = await enroll();
    const [board, fieldId, formId] = [oid(), oid(), oid()];
    await AltForm(EVAL_ACADEMY).collection.insertOne({
      _id: formId, board, isActive: true, fields: [{ _id: fieldId, type: "text", label: "소감" }],
    });
    await AltSheetRow(EVAL_ACADEMY).collection.insertOne({
      form: formId, _respondent: student._id, isActive: true, _submittedAt: new Date(), data: { [fieldId]: "응답 글" },
    });
    afterRosterRead(() => save(student, one, { 자기평가: "학생 글" }));
    const stats = await importEvaluationFromBoardForm(EVAL_ACADEMY, {
      syllabus: { _id: one.syllabus, altBoard: board },
      formId,
      mappings: [{ fieldId: String(fieldId), evaluationLabel: "멘토평가" }],
      formEvaluation: FORM,
    });
    expect(stats.filled).toBe(1);
    expect(await evaluationOf(one)).toEqual({ 멘토평가: "응답 글", 성취도: "", 자기평가: "학생 글" });
  });
});

describe("수업을 고칠 때", () => {
  const openSyllabus = () =>
    Syllabus(EVAL_ACADEMY).create({
      season, school, schoolId: "s", schoolName: "학교", year: "2026학년도", term: "1학기",
      user: teacher._id, userId: "t1", userName: "김교사", classTitle: "과학", subject: ["과학"], point: 1, limit: 10, count: 1,
      time: [], classroom: "", info: { 목표: "처음" }, teachers: [{ _id: teacher._id, userId: "t1", userName: "김교사", confirmed: true }],
    });

  test("수업 정보를 바꾸면 수강의 정보만 바뀌고 평가와 버전은 그대로다", async () => {
    const syllabus = await openSyllabus();
    const one = await enroll({ syllabus: syllabus._id, info: { 목표: "처음" }, evaluation: { 멘토평가: "교사 글" } });
    const { classTitle, time, point, classroom, subject, teachers, limit } = syllabus.toObject();
    const body = { classTitle, time, point, classroom, subject, teachers, limit, info: { 목표: "고침" } };
    const edit = (more) => call(syllabuses.updateV2, teacher, syllabus, { ...body, ...more });
    expect((await edit({ classTitle: "물리", limit: 20 })).status).toBe(200);
    const after = await read(one);
    expect(after).toMatchObject({ classTitle: "물리", limit: 20, info: { 목표: "고침" }, evaluation: { 멘토평가: "교사 글" } });
    expect(after.teachers[0].confirmed).toBe(true);
    expect(after.__v).toBe(one.__v);
    expect((await edit({ classTitle: "물리", limit: 20, info: {} })).status).toBe(200);
    expect((await read(one)).info ?? {}).toEqual({});
  });

  test("교과목을 바꾸면 상대의 값은 받고, 상대의 빈 칸에는 내 값을 넣는다", async () => {
    const syllabus = await openSyllabus();
    const one = await enroll({ syllabus: syllabus._id, evaluation: { 멘토평가: "내 글", 성취도: "B" } });
    const partner = await enroll({ subject: ["국어"], evaluation: { 멘토평가: "", 성취도: "A", 자기평가: "상대 글" } });
    const { status, body } = await call(syllabuses.updateSubject, teacher, syllabus, { subject: ["국어"] });
    expect(status).toBe(200);
    expect(body.changes).toMatchObject([{ labels: ["성취도", "자기평가"], before: ["B", ""], after: ["A", "상대 글"] }]);
    expect(await read(one)).toMatchObject({ subject: ["국어"], evaluation: { 멘토평가: "내 글", 성취도: "A", 자기평가: "상대 글" } });
    expect(await evaluationOf(partner)).toEqual({ 멘토평가: "내 글", 성취도: "A", 자기평가: "상대 글" });
    expect((await Syllabus(EVAL_ACADEMY).findById(syllabus._id)).subject).toEqual(["국어"]);
  });
});

test("읽어 둔 수강이 낡았으면 다시 읽고 고침을 다시 정한다", async () => {
  const one = await enroll();
  const stale = await read(one);
  await save(teacher, one, { 성취도: "A" });
  const seen = [];
  await changeEvaluation(EVAL_ACADEMY, stale, (evaluation) => {
    seen.push(evaluation.성취도);
    return { 멘토평가: "글" };
  });
  expect(seen).toEqual(["", "A"]);
  expect(await evaluationOf(one)).toMatchObject({ 멘토평가: "글", 성취도: "A" });
});
