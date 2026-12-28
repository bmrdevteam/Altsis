/**
 * 퀴즈의 정답·점수는 활동의 공개 설정이 열릴 때만 응답자에게 간다(services/quizReveal.js).
 * 실제 API와 메모리 Mongo로 본다: 활동 하나·목록, 응답을 낸 답, 함께 보는 응답, Alter 활동 읽기.
 */
jest.mock("../../src/services/notifications.js", () => ({ isBoardNotificationEnabled: async () => false }));
// 보드 접근 판정은 자기 시험이 있다(boardAccess.test.js). 여기서는 누구나 학생으로 들어온 보드로 본다.
jest.mock("../../src/services/boardAccess.js", () => {
  const judge = async () => ({ allowed: true, role: "student", canRead: true, canWrite: false });
  return { boardAccess: judge, boardAccessJudge: () => judge };
});

import mongoose from "mongoose";
import httpMocks from "node-mocks-http";
import { startEvalMongo, stopEvalMongo, EVAL_ACADEMY } from "../../src/alter/eval/mongo.js";
import { boardActivityPairs } from "../../src/alter/tools/lib/activityPairs.js";
import { AltForm, AltSheet, AltSheetRow, Board } from "../../src/models/index.js";
import * as altForms from "../../src/controllers/altForms.js";
import * as sheetRows from "../../src/controllers/altSheetRows.js";
import { formForViewer, quizReveal } from "../../src/services/quizReveal.js";

const oid = () => new mongoose.Types.ObjectId();
const plain = (value) => JSON.parse(JSON.stringify(value));
const person = (userId) => ({ _id: oid(), academyId: EVAL_ACADEMY, userId, userName: userId, auth: "member", schools: [] });
const PAST = new Date(Date.now() - 60 * 60 * 1000);
const FUTURE = new Date(Date.now() + 60 * 60 * 1000);

let teacher;
let student;
let classmate;
let board;
beforeAll(startEvalMongo);
afterAll(stopEvalMongo);
beforeEach(async () => {
  await Promise.all([AltForm, AltSheet, AltSheetRow, Board].map((model) => model(EVAL_ACADEMY).deleteMany({})));
  [teacher, student, classmate] = ["sample-teacher", "sample-student", "sample-classmate"].map(person);
  board = await Board(EVAL_ACADEMY).create({ school: oid(), schoolId: "sample-school", schoolName: "시험학교", name: "[시험] 보드", slug: `quiz-${oid()}`, creator: teacher._id, members: { groups: { student: true }, users: [] } });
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
const FIELDS = [
  { _id: "city", label: "수도", type: "radio", options: ["서울", "부산"], correctAnswer: "서울", points: 5, permission: "respondent" },
  { _id: "sum", label: "1+1", type: "number", correctAnswer: 2, points: 5, permission: "respondent" },
];
const makeQuiz = async (reveal, settings = {}) => {
  const { form } = await ok(altForms.create, teacher, {
    body: { board: String(board._id), title: "[시험] 퀴즈", isDraft: false, fields: FIELDS, settings: { allowResubmit: true, quizMode: true, quizSettings: { scoreReveal: reveal, answerReveal: reveal, showWrongMarks: true }, ...settings } },
  });
  return form;
};
const close = (form) => AltForm(EVAL_ACADEMY).updateOne({ _id: form._id }, { $set: { "settings.closeAt": PAST } });
const answersIn = (form) => form.fields.map((field) => field.correctAnswer).filter((value) => value !== undefined);
const submit = (form, user) => ok(sheetRows.create, user, { body: { form: form._id, data: { city: "부산", sum: 2 } } });

/** 이 사람에게 정답이 가는 조회의 이름 */
const shownIn = async (form, user) => {
  const one = (await ok(altForms.find, user, { params: { _id: form._id } })).form;
  const listed = (await ok(altForms.find, user, { query: { board: String(board._id) } })).forms.find((item) => item._id === form._id);
  const { visible } = await boardActivityPairs({ academyId: EVAL_ACADEMY, user, schoolId: board.school, judge: async () => ({ allowed: true, role: "student" }) });
  const alter = visible.find((pair) => String(pair.form._id) === form._id).form;
  return Object.entries({ one, listed, alter }).filter(([, value]) => answersIn(value).length).map(([name]) => name);
};
const EVERYWHERE = ["one", "listed", "alter"];

describe("활동에 담긴 정답", () => {
  test.each(["immediately", "afterDeadline", "never"])("내기 전에는 응답자에게 가지 않고 만든 사람은 본다(%s)", async (reveal) => {
    const form = await makeQuiz(reveal, { closeAt: FUTURE });
    expect(answersIn(form)).toEqual(["서울", 2]);
    expect(await shownIn(form, student)).toEqual([]);
    expect(await shownIn(form, teacher)).toEqual(EVERYWHERE);
    // 정답만 빠지고 풀 문항은 그대로다
    const { form: seen } = await ok(altForms.find, student, { params: { _id: form._id } });
    expect(seen.fields.map(({ label, type, options, points }) => ({ label, type, options, points }))).toEqual(
      form.fields.map(({ label, type, options, points }) => ({ label, type, options, points }))
    );
  });

  test("「제출 즉시」는 낸 사람에게만, 임시 저장으로는 열리지 않는다", async () => {
    const form = await makeQuiz("immediately");
    await ok(sheetRows.saveDraft, student, { body: { form: form._id, data: { city: "부산" } } });
    expect(await shownIn(form, student)).toEqual([]);
    await submit(form, student);
    expect(await shownIn(form, student)).toEqual(EVERYWHERE);
    expect(await shownIn(form, classmate)).toEqual([]);
  });

  test("「마감 후」는 내도 마감 전이면 가지 않고, 마감이 지나면 간다", async () => {
    const form = await makeQuiz("afterDeadline", { closeAt: FUTURE });
    await submit(form, student);
    expect(await shownIn(form, student)).toEqual([]);
    await close(form);
    expect(await shownIn(form, student)).toEqual(EVERYWHERE);
  });

  test("「비공개」는 내고 마감이 지나도 가지 않는다", async () => {
    const form = await makeQuiz("never", { closeAt: FUTURE });
    await submit(form, student);
    await close(form);
    expect(await shownIn(form, student)).toEqual([]);
    expect(await shownIn(form, teacher)).toEqual(EVERYWHERE);
  });
});

describe("채점 결과", () => {
  const quizKeys = (row) => Object.keys(row.data).filter((key) => key.startsWith("_quiz_")).sort();
  const ALL = ["_quiz_fieldResults", "_quiz_fieldScores", "_quiz_pending", "_quiz_score", "_quiz_total"];

  test("응답을 낸 답(처음·다시)에도 공개 설정이 걸린다", async () => {
    const hidden = await makeQuiz("never");
    expect(quizKeys((await submit(hidden, student)).row)).toEqual([]);
    expect(quizKeys((await submit(hidden, student)).row)).toEqual([]);
    const stored = await AltSheetRow(EVAL_ACADEMY).findOne({ form: hidden._id }).lean();
    expect(stored.data).toMatchObject({ _quiz_score: 5, _quiz_total: 10 });
    expect(quizKeys((await submit(await makeQuiz("immediately"), student)).row)).toEqual(ALL);
  });

  test("응답을 함께 보는 퀴즈: 남의 채점 결과는 나도 낸 뒤에 보인다", async () => {
    const form = await makeQuiz("immediately", { shareResponses: true });
    const { row } = await submit(form, classmate);
    const seen = async (user) => {
      const { rows } = await ok(sheetRows.find, user, { query: { form: form._id } });
      const { row: single } = await ok(sheetRows.findById, user, { params: { _id: row._id } });
      return [rows.find((item) => item._id === row._id), single].map(quizKeys);
    };
    expect(await seen(student)).toEqual([[], []]);
    await submit(form, student);
    expect(await seen(student)).toEqual([ALL, ALL]);
  });
});

describe("규칙", () => {
  test("퀴즈를 끈 활동에 남은 정답도 보내지 않는다", () => {
    const form = { settings: { quizMode: false, quizSettings: { answerReveal: "immediately" } }, fields: [{ _id: "a", correctAnswer: "x" }] };
    expect(quizReveal(form, { submitted: true })).toEqual({ score: false, answer: false });
    expect(formForViewer(form, { submitted: true }).fields).toEqual([{ _id: "a" }]);
    expect(formForViewer(form, { canSeeFull: true })).toBe(form);
  });

  test("마감 시각이 없으면 「마감 후」는 열리지 않는다", () => {
    const form = { settings: { quizMode: true, quizSettings: { scoreReveal: "afterDeadline", answerReveal: "afterDeadline" } }, fields: [] };
    expect(quizReveal(form, { submitted: true })).toEqual({ score: false, answer: false });
  });
});
