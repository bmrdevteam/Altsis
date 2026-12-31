/** 하루 정리의 활동 마감: 관리자도 자기가 맡은 활동만 본다. 메모리 Mongo로 본다. */
import mongoose from "mongoose";
import { EVAL_ACADEMY, startEvalMongo, stopEvalMongo } from "../../src/alter/eval/mongo.js";
import { loadClosingActivities } from "../../src/alter/tools/lib/daySources.js";
import { AltForm, Board, Syllabus } from "../../src/models/index.js";

const oid = () => new mongoose.Types.ObjectId();
const [school, me, other, science, korean, scienceBoard, koreanBoard] = Array.from({ length: 7 }, oid);
const closeAt = new Date("2026-12-31T09:00:00Z");
const range = { rangeStart: new Date("2026-12-31T00:00:00Z"), rangeEnd: new Date("2026-12-31T23:00:00Z") };
const day = (schoolAuth, _id = me) =>
  loadClosingActivities({ academyId: EVAL_ACADEMY, school: { _id: school }, user: { _id, userId: "t", auth: "member", schools: [{ school, schoolAuth }] } }, range).then((rows) => rows.map((row) => row.title));

beforeAll(async () => {
  await startEvalMongo();
  await Syllabus(EVAL_ACADEMY).collection.insertMany([[science, "과학", me], [korean, "국어", other]].map(([_id, classTitle, teacher]) => ({ _id, school, classTitle, user: teacher, teachers: [{ _id: teacher }] })));
  await Board(EVAL_ACADEMY).collection.insertMany([[scienceBoard, science, me], [koreanBoard, korean, other]].map(([_id, syllabus, creator]) => ({ _id, name: "수업 보드", school, syllabus, creator, isActive: true, altBoardRole: { [String(creator)]: "admin" } })));
  await AltForm(EVAL_ACADEMY).collection.insertMany([["관찰 보고서", scienceBoard, me], ["낭송 녹음", koreanBoard, other]].map(([title, board, creator]) => ({ title, board, creator, isActive: true, isDraft: true, settings: { closeAt } })));
});
afterAll(stopEvalMongo);

test("수업을 맡은 관리자의 하루에 다른 교사의 활동 마감이 섞이지 않는다", async () => {
  expect(await day("manager")).toEqual(["관찰 보고서"]);
  expect(await day("member")).toEqual(["관찰 보고서"]);
  expect(await day("manager", other)).toEqual(["낭송 녹음"]);
});
