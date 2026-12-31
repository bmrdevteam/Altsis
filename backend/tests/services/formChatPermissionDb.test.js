/**
 * 활동 안의 AI 챗봇이 닫힌 학생: 메시지는 막히고, 필수 문항이어도 대화 없이 낸다. 메모리 DB에서만 돈다(alter/eval/mongo.js).
 */
import mongoose from "mongoose";
import { startEvalMongo, stopEvalMongo, EVAL_ACADEMY } from "../../src/alter/eval/mongo.js";
import { Board, Registration, School, Season } from "../../src/models/index.js";
import { resolveBoardAiSeason } from "../../src/services/boardAiSeason.js";
import { boardAccess } from "../../src/services/boardAccess.js";
import { assertAiChatRequiredOnSubmit, assertFormAiChatOpen } from "../../src/services/formAiChat.js";

let mockAcademy;
jest.mock("../../src/services/aiCredentials.js", () => ({
  ...jest.requireActual("../../src/services/aiCredentials.js"),
  loadAcademyForAi: async () => mockAcademy,
}));

const oid = () => new mongoose.Types.ObjectId();
const ON = { enabled: true, permission: { teacher: true, student: true } };

let school;
let user;
beforeAll(startEvalMongo);
afterAll(stopEvalMongo);
beforeEach(() => {
  school = oid();
  user = { _id: oid(), userId: "u1", userName: "학생", auth: "member", schools: [] };
  mockAcademy = {
    academyId: EVAL_ACADEMY,
    aiEnabled: true,
    aiApiKey: "k",
    alterStudentModeEnabled: true,
    plans: { ctrl: { enabled: true } },
  };
});

// 검사와 상관없는 필수 칸까지 채우지 않도록 모델의 저장 훅을 지나지 않고 넣는다.
const addSeason = async (aiSettings, of = school, isActivated = false) => {
  const _id = oid();
  await Season(EVAL_ACADEMY).collection.insertOne({ _id, school: of, year: String(_id), term: "1학기", isActivated, aiSettings });
  return String(_id);
};
const register = (season, { role = "student", isActivated = true, of = school, createdAt = new Date() } = {}) =>
  Registration(EVAL_ACADEMY).collection.insertOne({
    season: new mongoose.Types.ObjectId(season),
    school: of,
    schoolId: String(of),
    user: user._id,
    userId: user.userId,
    role,
    isActivated,
    createdAt,
  });
const addSchool = (fields) => School(EVAL_ACADEMY).collection.insertOne({ _id: school, schoolId: String(school), aiBySchool: true, ...fields });

const field = { _id: oid(), type: "aiChat", label: "챗봇", required: true, permission: "respondent" };
/** 학교 보드의 활동 하나를 학생이 연다. */
const scene = async (aiConfig, { role = "student", settings = {}, ...schoolFields } = {}) => {
  const board = { _id: oid(), school, schoolId: String(school), scope: "school", isActive: true, creator: oid(), members: { groups: { student: true, teacher: true }, users: [] } };
  await Board(EVAL_ACADEMY).collection.insertOne(board);
  await addSchool({ aiEnabled: true, aiConfig, ...schoolFields });
  const seasonId = await addSeason(ON, school, true);
  await register(seasonId, { role });
  const form = { _id: oid(), board: board._id, fields: [field], settings };
  const submit = () => assertAiChatRequiredOnSubmit({ academyId: EVAL_ACADEMY, form, row: null, field, visible: true, user });
  const send = async () => {
    const [schoolDoc, season, viewer] = await Promise.all([
      School(EVAL_ACADEMY).findById(school),
      resolveBoardAiSeason(EVAL_ACADEMY, board, user),
      boardAccess(EVAL_ACADEMY, board, user),
    ]);
    return assertFormAiChatOpen({ academyId: EVAL_ACADEMY, form, user, season, school: schoolDoc, viewer, checkQuota: false }).then(
      () => "열림",
      (err) => `${err.status} ${err.code}`
    );
  };
  return { submit, send };
};

test("스위치가 생기기 전부터 쓰던 학교는 그대로 열려 있고, 필수면 대화해야 낸다", async () => {
  const { submit, send } = await scene({ permission: { teacher: true, student: false } });
  expect(await send()).toBe("열림");
  expect(await submit()).toMatchObject({ code: "REQUIRED_FIELD_MISSING" });
});

test("학생의 활동 챗봇을 끄면 학생은 막히고 대화 없이 낸다", async () => {
  const { submit, send } = await scene({ permission: { teacher: true, student: true, formChat: false } });
  expect(await send()).toBe("403 PERMISSION_DENIED");
  expect(await submit()).toBeNull();
});

test("꺼도 교사는 쓴다", async () => {
  const { submit, send } = await scene({ permission: { teacher: true, formChat: false } }, { role: "teacher" });
  expect(await send()).toBe("열림");
  expect(await submit()).toMatchObject({ code: "REQUIRED_FIELD_MISSING" });
});

test("켜진 학교에서도 예외 목록의 비허용 학생은 막히고 대화 없이 낸다", async () => {
  const exceptions = [{ user: String(user._id), userId: user.userId, isAllowed: false }];
  const { submit, send } = await scene({ permission: { formChat: true, exceptions } });
  expect(await send()).toBe("403 PERMISSION_DENIED");
  expect(await submit()).toBeNull();
});

test("학교의 AI를 끄면 필수 챗봇이 제출을 막지 않는다", async () => {
  const { submit } = await scene({ permission: {} }, { aiEnabled: false });
  expect(await submit()).toBeNull();
});

test("테스트용 AI를 쓰는 학원에서는 예외로 허용한 학생도 막히고 대화 없이 내며, 교사는 쓴다", async () => {
  mockAcademy.studentAiClosed = true;
  const exceptions = [{ user: String(user._id), userId: user.userId, isAllowed: true }];
  const student = await scene({ permission: { formChat: true, exceptions } });
  expect(await student.send()).toBe("403 PERMISSION_DENIED");
  expect(await student.submit()).toBeNull();
  await Registration(EVAL_ACADEMY).collection.updateOne({ user: user._id }, { $set: { role: "teacher" } });
  expect(await student.send()).toBe("열림");
});

test("AI를 불허한 활동에서는 학생만 막히고 대화 없이 내며, 허용·일부는 그대로 연다", async () => {
  const none = await scene({ permission: { formChat: true } }, { settings: { aiUse: { level: "none" } } });
  expect(await none.send()).toBe("403 PERMISSION_DENIED");
  expect(await none.submit()).toBeNull();
  await Registration(EVAL_ACADEMY).collection.updateOne({ user: user._id }, { $set: { role: "teacher" } });
  expect(await none.send()).toBe("열림");
});

test("AI를 일부만 쓰게 한 활동의 챗봇은 학생에게 열려 있다", async () => {
  const part = await scene({ permission: { formChat: true } }, { settings: { aiUse: { level: "part", can: ["ideas"] } } });
  expect(await part.send()).toBe("열림");
});
