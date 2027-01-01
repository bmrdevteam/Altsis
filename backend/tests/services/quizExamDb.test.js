/**
 * 퀴즈의 시험을 실제 API와 메모리 Mongo로 본다: 시작해야 문항이 오고, 한 번만 내고, 교사가 채점하면 점수가 열린다.
 * 시간 셈과 갈래는 quizExam.test.js, quizExamRules.test.js에 있다.
 */
jest.mock("../../src/services/notifications.js", () => ({ isBoardNotificationEnabled: async () => false }));
jest.mock("../../src/services/boardAccess.js", () => {
  const judge = async () => ({ allowed: true, role: "student", canRead: true, canWrite: false });
  return { boardAccess: judge, boardAccessJudge: () => judge };
});

import mongoose from "mongoose";
import httpMocks from "node-mocks-http";
import { startEvalMongo, stopEvalMongo, EVAL_ACADEMY } from "../../src/alter/eval/mongo.js";
import { AltForm, AltSheet, AltSheetRow, Board, QuizAttempt } from "../../src/models/index.js";
import * as altForms from "../../src/controllers/altForms.js";
import * as sheetRows from "../../src/controllers/altSheetRows.js";
import * as exams from "../../src/controllers/quizExams.js";

const oid = () => new mongoose.Types.ObjectId();
const plain = (value) => JSON.parse(JSON.stringify(value));
const person = (userId) => ({ _id: oid(), academyId: EVAL_ACADEMY, userId, userName: userId, auth: "member", schools: [] });

let teacher;
let student;
let board;
beforeAll(startEvalMongo);
afterAll(stopEvalMongo);
beforeEach(async () => {
  await Promise.all([AltForm, AltSheet, AltSheetRow, Board, QuizAttempt].map((model) => model(EVAL_ACADEMY).deleteMany({})));
  [teacher, student] = ["sample-teacher", "sample-student"].map(person);
  board = await Board(EVAL_ACADEMY).create({ school: oid(), schoolId: "sample-school", schoolName: "시험학교", name: "[시험] 보드", slug: `exam-${oid()}`, creator: teacher._id, members: { groups: { student: true }, users: [] } });
});

const call = async (handler, user, req) => {
  const res = httpMocks.createResponse();
  await handler({ user, body: {}, params: {}, query: {}, ...req }, res);
  const data = res._getData();
  return { status: res._getStatusCode(), body: data ? plain(data) : {} };
};
const ok = async (...args) => {
  const { status, body } = await call(...args);
  expect({ status, message: body.message }).toEqual({ status: 200, message: undefined });
  return body;
};
const makeExam = async (exam = {}) =>
  (
    await ok(altForms.create, teacher, {
      body: {
        board: String(board._id),
        title: "[시험] 단원 평가",
        isDraft: false,
        fields: [
          { _id: "word", label: "양분을 만드는 일", type: "text", correctAnswer: ["광합성"], points: 5, permission: "respondent" },
          { _id: "why", label: "까닭", type: "textarea", points: 10, permission: "respondent" },
        ],
        settings: {
          allowResubmit: true,
          shareResponses: true,
          quizMode: true,
          quizSettings: { scoreReveal: "afterGrading", answerReveal: "never", showWrongMarks: true, exam: { enabled: true, minutes: 40, ...exam } },
        },
      },
    })
  ).form;

test("시작해야 문항이 오고, 내면 다시 낼 수 없고, 교사가 채점하면 점수가 열린다", async () => {
  const form = await makeExam();
  expect(form.settings).toMatchObject({ allowResubmit: false, shareResponses: false });
  const params = { form: form._id };

  expect((await ok(altForms.find, student, { params: { _id: form._id } })).form.fields).toEqual([]);
  const ready = await ok(exams.findMine, student, { params });
  expect(ready).toMatchObject({ exam: { stage: "ready", questionCount: 2 }, form: { fields: [] }, row: null });

  const started = await ok(exams.start, student, { params });
  expect(started.exam.stage).toBe("active");
  expect(started.form.fields.map((field) => field._id)).toEqual(["word", "why"]);
  expect(started.form.fields[0].correctAnswer).toBeUndefined();

  await ok(exams.saveAnswers, student, { params, body: { data: { word: "광합성" } } });
  const refused = await call(sheetRows.create, student, { body: { form: form._id, data: { word: "광합성" } } });
  expect(refused.status).toBe(409);

  const { row } = await ok(exams.finish, student, { params, body: { data: { word: "광 합성", why: "빛 쪽으로" } } });
  expect(row.data._quiz_score).toBeUndefined();
  expect((await call(exams.finish, student, { params, body: { data: {} } })).status).toBe(409);

  const denied = await call(exams.gradeByHand, student, { params: { ...params, row: row._id }, body: { scores: { why: 10 } } });
  expect(denied.status).toBe(403);
  const graded = await ok(exams.gradeByHand, teacher, { params: { ...params, row: row._id }, body: { scores: { why: 7 } } });
  expect(graded.row.data).toMatchObject({ _quiz_score: 12, _quiz_total: 15, _quiz_pending: 0 });
  expect((await ok(exams.findMine, student, { params })).row.data._quiz_score).toBe(12);
});

test("활동의 구성원이 아니면 시험 화면도 열리지 않는다", async () => {
  const form = await makeExam();
  await AltForm(EVAL_ACADEMY).updateOne(
    { _id: form._id },
    { $set: { members: { groups: {}, users: [{ user: oid(), userId: "sample-other", userName: "sample-other" }] } } }
  );
  expect((await call(exams.findMine, student, { params: { form: form._id } })).status).toBe(403);
});

test("교사만 응시 목록을 보고, 벗어난 기록이 담긴다", async () => {
  const form = await makeExam();
  const params = { form: form._id };
  await ok(exams.start, student, { params });
  await ok(exams.leave, student, { params, body: { away: true } });
  expect((await call(exams.findAttempts, student, { params })).status).toBe(403);
  const { attempts } = await ok(exams.findAttempts, teacher, { params });
  expect(attempts).toHaveLength(1);
  expect(attempts[0]).toMatchObject({ userId: "sample-student", extraMinutes: 0, leaves: [{ seconds: 0 }] });
  expect(attempts[0].submittedAt).toBeUndefined();
});
