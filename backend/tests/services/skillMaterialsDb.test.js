/** 초안 스킬이 스스로 읽는 보드의 수업 자료(메모리 DB)와 활동 형태 정하기. */
import mongoose from "mongoose";
import { EVAL_ACADEMY, startEvalMongo, stopEvalMongo } from "../../src/alter/eval/mongo.js";
import { AltForm, Board, Season, Syllabus } from "../../src/models/index.js";
import { activityShape } from "../../src/services/activityShape.js";
import { inferActivityFormType } from "../../src/services/aiSkills.js";
import { loadBoardMaterial, materialSection } from "../../src/services/skillMaterials.js";

const oid = () => new mongoose.Types.ObjectId();
const school = oid();
const teacher = { _id: oid(), userId: "t1", userName: "교사", auth: "member", schools: [] };
const stranger = { _id: oid(), userId: "x1", userName: "다른 사람", auth: "member", schools: [] };
const add = async (model, doc) => {
  const _id = oid();
  await model(EVAL_ACADEMY).collection.insertOne({ _id, ...doc });
  return _id;
};
let boardId;

beforeAll(async () => {
  await startEvalMongo();
  const season = await add(Season, {
    school,
    formSyllabus: { type: "syllabus", data: [{ type: "table", data: { table: [[{ type: "input", id: "goal", name: "수업 목표" }], [{ type: "input", id: "memo", name: "교사 메모" }]] } }] },
  });
  const syllabus = await add(Syllabus, { season, school, classTitle: "2학년 과학", subject: ["과학"], info: { goal: "상태 변화를 입자로 설명한다" } });
  boardId = await add(Board, {
    school, schoolId: "s1", schoolName: "시험중", name: "2학년 과학", isActive: true, scope: "school", boardMode: "alt", syllabus,
    creator: teacher._id, creatorId: "t1", members: { groups: {}, users: [{ user: teacher._id, userId: "t1", userName: "교사" }] },
  });
  await add(AltForm, { board: boardId, title: "얼음 녹이기 관찰", isActive: true, isDraft: false, createdAt: new Date(), fields: [{ type: "content", label: "안내" }, { type: "number", label: "녹는 데 걸린 시간" }] });
  await add(AltForm, { board: boardId, title: "아직 초안인 활동", isActive: true, isDraft: true, createdAt: new Date(), fields: [] });
});
afterAll(stopEvalMongo);

test("수업 이름, 강의계획서, 앞서 한 활동을 읽는다", async () => {
  const text = await loadBoardMaterial({ academyId: EVAL_ACADEMY, user: teacher, boardId: String(boardId) });
  expect(text).toContain("2학년 과학 (과학)");
  expect(text).toContain("상태 변화를 입자로 설명한다");
  expect(text).toContain("「얼음 녹이기 관찰」: 녹는 데 걸린 시간");
  expect(text).not.toContain("아직 초안인 활동");
  expect(text).not.toContain("교사 메모");
  expect(materialSection(text)).toContain("이 보드의 수업 자료");
});

test("그 보드를 볼 수 없거나 보드가 없으면 싣지 않는다", async () => {
  expect(await loadBoardMaterial({ academyId: EVAL_ACADEMY, user: stranger, boardId: String(boardId) })).toBe("");
  expect(await loadBoardMaterial({ academyId: EVAL_ACADEMY, user: teacher, boardId: "" })).toBe("");
  expect(materialSection("")).toBe("");
});

test("활동 형태는 고른 것, 요청 말, 모델이 정한 설정 순서로 정한다", () => {
  expect(activityShape("survey", "quiz").formType).toBe("survey");
  expect(activityShape("", inferActivityFormType("상태 변화 퀴즈 5문항 만들어 줘")).formType).toBe("quiz");
  expect(inferActivityFormType("형성평가 퀴즈 만들어 줘")).toBe("quiz");
  const open = activityShape("", null);
  expect(open.label).toContain("요청에 맞는 것을 고르세요");
  expect(open.of({ settings: { quizMode: true } })).toBe("quiz");
  expect(open.of({ settings: {} })).toBe("general");
  expect(activityShape("general", null).of({ settings: { quizMode: true } })).toBe("general");
});
