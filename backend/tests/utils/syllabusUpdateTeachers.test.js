/**
 * 강의계획서 교사 목록 수정이 기존 교사의 승인(confirmed)을 풀지 않는지 확인한다.
 * (2026-12 버그: 교사 선택 화면이 confirmed를 빼고 보내면 서버가 그대로 저장해
 *  모든 교사의 승인이 false가 되었다.)
 */
import httpMocks from "node-mocks-http";
import mongoose from "mongoose";

const mock_syllabusFindById = jest.fn();
const mock_syllabusFindOne = jest.fn();
const mock_syllabusCreate = jest.fn();
const mock_registrationFindOne = jest.fn();
// 학기의 교사 등록(role: "teacher"). find·exists는 이 명단에서 찾는다.
const mockSeasonTeachers = [];
const mock_enrollmentFind = jest.fn();
const mock_enrollmentUpdateMany = jest.fn();

jest.mock("../../src/log/logger.js", () => ({
  logger: { error: jest.fn(), warn: jest.fn(), info: jest.fn() },
}));
jest.mock("../../src/_s3/courseMulter.js", () => ({
  courseMulter: { single: jest.fn() },
}));
jest.mock("../../src/services/academyStorage.js", () => ({
  tryCommitUpload: jest.fn(),
}));
jest.mock("../../src/services/notifications.js", () => ({
  sendAutoNotification: jest.fn(),
}));
jest.mock("../../src/services/boardChat.js", () => ({
  syncBoardChatParticipants: jest.fn(),
}));
jest.mock("../../src/services/boards.js", () => ({
  canManageBoard: jest.fn(),
}));
jest.mock("../../src/services/evaluationImport.js", () => ({
  importEvaluationFromBoardForm: jest.fn(),
  importEvaluationFromCsv: jest.fn(),
}));
jest.mock("../../src/services/schoolCourseTodos.js", () => ({
  getCourseTodosForUser: jest.fn(),
}));
// 모델 팩토리는 jest.fn이 아닌 함수로 둔다(resetMocks가 구현을 지우지 않도록).
jest.mock("../../src/models/index.js", () => ({
  Board: () => ({}),
  School: () => ({}),
  Season: () => ({}),
  Syllabus: () => ({
    findById: (...args) => mock_syllabusFindById(...args),
    findOne: (...args) => mock_syllabusFindOne(...args),
    create: (...args) => mock_syllabusCreate(...args),
  }),
  Registration: () => ({
    findOne: (...args) => mock_registrationFindOne(...args),
    find: ({ role, user }) => {
      const rows = role === "teacher" ? mockSeasonTeachers.filter((row) => user.$in.includes(String(row.user))) : [];
      return { select: () => ({ lean: async () => rows }) };
    },
    exists: async ({ role, user }) =>
      role === "teacher" && mockSeasonTeachers.some((row) => String(row.user) === String(user)),
  }),
  Enrollment: () => ({
    updateMany: (...args) => mock_enrollmentUpdateMany(...args),
  }),
}));

import { confirm, create, importEvaluationFromCsvHandler, updateV2 } from "../../src/controllers/syllabuses.js";

const kooId = new mongoose.Types.ObjectId();
const choId = new mongoose.Types.ObjectId();
const authorId = new mongoose.Types.ObjectId();
mockSeasonTeachers.push(
  { user: kooId, userId: "koo", userName: "구본길" },
  { user: choId, userId: "cho", userName: "조은길" }
);

const baseBody = {
  classTitle: "공통국어로 하나가 되자",
  time: [{ label: "월2", day: "월", start: "09:00", end: "09:50" }],
  point: 2,
  classroom: "104호",
  subject: ["국어", "공통국어"],
  info: {},
  limit: 0,
};

const makeSyllabus = (overrides = {}) => ({
  _id: new mongoose.Types.ObjectId(),
  user: authorId,
  season: "season-1",
  school: "school-1",
  count: 0,
  limit: 0,
  ...baseBody,
  teachers: [
    {
      _id: kooId,
      userId: "koo",
      userName: "구본길",
      confirmed: true,
      isHiddenFromCalendar: false,
    },
  ],
  save: jest.fn().mockResolvedValue(undefined),
  toObject() {
    return { ...this };
  },
  ...overrides,
});

const runUpdate = async (user, syllabus, teachers) => {
  mock_syllabusFindById.mockResolvedValue(syllabus);
  mock_syllabusFindOne.mockResolvedValue(null);
  mock_registrationFindOne.mockResolvedValue({ permissionSyllabusV2: true });
  const req = httpMocks.createRequest({
    method: "PUT",
    params: { _id: String(syllabus._id) },
    user: { academyId: "academy-1", auth: "teacher", ...user },
    body: { ...baseBody, teachers },
  });
  const res = httpMocks.createResponse();
  await updateV2(req, res);
  return res;
};

// 교사 선택 화면이 보내던 모양: confirmed 없이, 문자열 _id
const pickedKoo = { _id: String(kooId), userId: "koo", userName: "구본길" };
const pickedCho = { _id: String(choId), userId: "cho", userName: "조은길" };

describe("updateV2 teachers", () => {
  test("mentor adds a teacher: the existing teacher stays approved", async () => {
    const syllabus = makeSyllabus();
    const res = await runUpdate({ _id: kooId }, syllabus, [
      pickedKoo,
      pickedCho,
    ]);

    expect(res._getStatusCode()).toBe(200);
    expect(syllabus.save).toHaveBeenCalled();
    expect(syllabus.teachers.map((t) => [t.userId, t.confirmed])).toEqual([
      ["koo", true],
      ["cho", false],
    ]);
  });

  test("enrolled course: enrollments get the preserved approvals too", async () => {
    const syllabus = makeSyllabus({ count: 3 });

    mock_syllabusFindById.mockResolvedValue(syllabus);
    mock_syllabusFindOne.mockResolvedValue(null);
    mock_registrationFindOne.mockResolvedValue({ permissionSyllabusV2: true });
    const req = httpMocks.createRequest({
      method: "PUT",
      params: { _id: String(syllabus._id) },
      user: { academyId: "academy-1", auth: "teacher", _id: kooId },
      body: { ...baseBody, teachers: [pickedKoo, pickedCho] },
    });
    const res = httpMocks.createResponse();
    await updateV2(req, res);

    expect(res._getStatusCode()).toBe(200);
    const [filter, update] = mock_enrollmentUpdateMany.mock.calls[0];
    expect(filter).toEqual({ syllabus: syllabus._id });
    expect(update.$set.teachers.map((t) => t.confirmed)).toEqual([true, false]);
  });

  test("a client cannot approve on another teacher's behalf", async () => {
    const syllabus = makeSyllabus();
    await runUpdate({ _id: kooId }, syllabus, [
      { ...pickedKoo, confirmed: true },
      { ...pickedCho, confirmed: true },
    ]);

    expect(syllabus.teachers.find((t) => t.userId === "cho").confirmed).toBe(
      false
    );
  });

  test("author who is not a mentor keeps the mentor's approval", async () => {
    const syllabus = makeSyllabus({
      teachers: [
        { _id: kooId, userId: "koo", userName: "구본길", confirmed: true },
        { _id: choId, userId: "cho", userName: "조은길", confirmed: false },
      ],
    });
    const res = await runUpdate({ _id: authorId }, syllabus, [
      pickedKoo,
      pickedCho,
    ]);

    expect(res._getStatusCode()).toBe(200);
    expect(syllabus.teachers.map((t) => t.confirmed)).toEqual([true, false]);
  });

  test("rejects an empty teacher list before saving", async () => {
    const syllabus = makeSyllabus();
    const res = await runUpdate({ _id: kooId }, syllabus, []);

    expect(res._getStatusCode()).toBe(400);
    expect(res._getData().message).toBe("TEACHERS_REQUIRED");
    expect(syllabus.save).not.toHaveBeenCalled();
  });
});

describe("create teachers", () => {
  test("new syllabus ignores confirmed from the client", async () => {
    mock_registrationFindOne.mockResolvedValue({
      permissionSyllabusV2: true,
      getSubdocument: () => ({ season: "season-1", user: authorId }),
    });
    mock_syllabusFindOne.mockResolvedValue(null);
    mock_syllabusCreate.mockImplementation(async (doc) => doc);

    const req = httpMocks.createRequest({
      method: "POST",
      user: { academyId: "academy-1", auth: "teacher", _id: kooId },
      body: {
        ...baseBody,
        season: "season-1",
        teachers: [{ ...pickedKoo, confirmed: true }],
      },
    });
    const res = httpMocks.createResponse();
    await create(req, res);

    expect(res._getStatusCode()).toBe(200);
    expect(mock_syllabusCreate.mock.calls[0][0].teachers[0].confirmed).toBe(
      false
    );
  });
});

/** 수업을 개설할 수 있는 학생이 담당 교사 자리로 명부와 평가에 닿지 못하게 한다. */
describe("only a teacher of the season holds the teacher seat", () => {
  const student = { _id: authorId, academyId: "academy-1", auth: "member", schools: [] };
  const asTeacher = { _id: String(authorId), userId: "stu", userName: "나학생" };
  const call = async (handler, { params = {}, body = {} }) => {
    const res = httpMocks.createResponse();
    await handler(httpMocks.createRequest({ method: "POST", params, body, user: student }), res);
    return res;
  };

  test.each([[[asTeacher]], [[pickedKoo, asTeacher]]])("create rejects %j", async (teachers) => {
    mock_registrationFindOne.mockResolvedValue({ season: "season-1", permissionSyllabusV2: true, getSubdocument: () => ({}) });
    const res = await call(create, { body: { ...baseBody, season: "season-1", teachers } });
    expect([res._getStatusCode(), res._getData().message]).toEqual([400, "TEACHERS_INVALID"]);
    expect(mock_syllabusCreate).not.toHaveBeenCalled();
  });

  test("create still lets a student pick a teacher", async () => {
    mock_registrationFindOne.mockResolvedValue({ season: "season-1", permissionSyllabusV2: true, getSubdocument: () => ({}) });
    mock_syllabusFindOne.mockResolvedValue(null);
    mock_syllabusCreate.mockImplementation(async (doc) => doc);
    const res = await call(create, { body: { ...baseBody, season: "season-1", teachers: [pickedKoo] } });
    expect(res._getStatusCode()).toBe(200);
  });

  test("the author cannot add themself later", async () => {
    const syllabus = makeSyllabus({ teachers: [{ _id: kooId, userId: "koo", userName: "구본길", confirmed: false }] });
    const res = await runUpdate(student, syllabus, [pickedKoo, asTeacher]);
    expect([res._getStatusCode(), res._getData().message]).toEqual([400, "TEACHERS_INVALID"]);
    expect(syllabus.save).not.toHaveBeenCalled();
  });

  test("a name already on the list does not approve without a teacher registration", async () => {
    const syllabus = makeSyllabus({ teachers: [{ ...asTeacher, _id: authorId, confirmed: false }] });
    mock_syllabusFindById.mockResolvedValue(syllabus);
    const res = await call(confirm, { params: { _id: String(syllabus._id) } });
    expect(res._getStatusCode()).toBe(403);
    expect(syllabus.teachers[0].confirmed).toBe(false);
  });

  test("opening a course is not a seat to write evaluations", async () => {
    mock_syllabusFindById.mockResolvedValue(makeSyllabus());
    mock_registrationFindOne.mockResolvedValue({ permissionEvaluationV2: true, formEvaluation: [] });
    const res = await call(importEvaluationFromCsvHandler, { params: { _id: "x" }, body: { rows: [{ studentId: "a" }] } });
    expect(res._getStatusCode()).toBe(403);
  });
});
