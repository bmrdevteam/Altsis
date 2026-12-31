/** 근거가 없어 초안을 쓰지 못한 학생의 실마리: 안 낸 활동과 내가 맡은 다른 수업의 글을 찾는다. 메모리 Mongo로 본다. */
import mongoose from "mongoose";
import { EVAL_ACADEMY, startEvalMongo, stopEvalMongo } from "../../src/alter/eval/mongo.js";
import { AltForm, AltSheetRow, Board, Enrollment, Syllabus } from "../../src/models/index.js";
import { draftLeads } from "../../src/services/evaluationDraftLeads.js";

const oid = () => new mongoose.Types.ObjectId();
const [season, school, me, other, science, project, music, board, report, club, sheet] = Array.from({ length: 11 }, oid);
const LABEL = "세부 능력 및 특기 사항";
const rows = [{ studentId: "s1", studentName: "가온" }, { studentId: "s2", studentName: "나루" }];
const find = (args = {}) => draftLeads({ rows, title: "과학", labels: [LABEL], academyId: EVAL_ACADEMY, syllabusId: science, seasonId: season, schoolId: school, userId: me, schoolWide: false, ...args });

beforeAll(async () => {
  await startEvalMongo();
  const course = (_id, classTitle, teacher) => ({ _id, season, school, classTitle, teachers: [{ _id: teacher }] });
  await Syllabus(EVAL_ACADEMY).collection.insertMany([course(science, "과학", me), course(project, "프로젝트", me), course(music, "음악", other)]);
  await Board(EVAL_ACADEMY).collection.insertOne({ _id: board, syllabus: science, isActive: true });
  const form = (_id, title, extra = {}) => ({ _id, title, board, isActive: true, isDraft: false, fields: [{ type: "textarea" }], ...extra });
  await AltForm(EVAL_ACADEMY).collection.insertMany([
    form(report, "관찰 보고서"),
    form(club, "동아리 신청", { members: { groups: { student: false }, users: [{ user: oid() }] } }),
    form(oid(), "쓰는 중인 활동", { isDraft: true }),
  ]);
  await AltSheetRow(EVAL_ACADEMY).collection.insertOne({ sheet, form: report, board, _respondentId: "s2", isDraft: false, isActive: true });
  for (const [syllabus, studentId, text] of [[project, "s1", "모둠의 자료를 표로 정리함."], [music, "s1", "합창에서 알토를 맡음."], [project, "s2", ""]])
    await new (Enrollment(EVAL_ACADEMY))({ syllabus, season, school, student: oid(), studentId, studentName: studentId, evaluation: { [LABEL]: text } }).save({ validateBeforeSave: false });
});
afterAll(stopEvalMongo);

test("안 낸 활동과 내가 맡은 다른 수업의 글을 학생마다 보인다", async () => {
  const text = await find();
  expect(text).toContain("| 가온 | 관찰 보고서 | 프로젝트: 모둠의 자료를 표로 정리함. |");
  expect(text).toContain("| 나루 | 없음 | 없음 |");
});

test("내가 맡지 않은 수업의 글은 학교 관리자에게만, 받을 사람을 정한 활동과 비공개 활동은 보이지 않는다", async () => {
  const mine = await find();
  expect(mine).not.toContain("알토");
  expect(mine).not.toContain("동아리 신청");
  expect(mine).not.toContain("쓰는 중인 활동");
  expect(await find({ schoolWide: true })).toContain("음악: 합창에서 알토를 맡음.");
});
