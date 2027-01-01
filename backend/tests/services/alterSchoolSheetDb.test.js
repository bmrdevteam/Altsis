/** 시간표를 맞춰 볼 말에 붙는 한 장: 말한 교사의 시간표, 쉬는 날과 지난 교시를 뺀 남은 수업, 함께 비는 교시. 메모리 Mongo로 본다. */
import mongoose from "mongoose";
import { EVAL_ACADEMY, startEvalMongo, stopEvalMongo } from "../../src/alter/eval/mongo.js";
import { loadBesideBlanks } from "../../src/alter/tools/lib/besideBlanks.js";
import { loadSchoolSheet } from "../../src/alter/tools/lib/schoolSheet.js";
import { AltForm, AltSheetRow, Board, CalendarEvent, Enrollment, Registration, Season, Syllabus } from "../../src/models/index.js";

const oid = () => new mongoose.Types.ObjectId();
const [school, season, me, han, seo, physics, history, art, gaon, nari, board, report] = Array.from({ length: 12 }, oid);
const clock = (period) => ({ start: `${String(8 + period).padStart(2, "0")}:00`, end: `${String(8 + period).padStart(2, "0")}:45` });
const at = (...labels) => labels.map((label) => ({ label, day: label[0], ...clock(Number(label.slice(1))) }));
const ctx = { academyId: EVAL_ACADEMY, school: { _id: school }, seasonId: String(season), user: { _id: me }, now: "2027-04-30T01:50:00Z" }; // 4월 30일 금요일 10:50
const sheet = (message, history_ = []) => loadSchoolSheet(ctx, { message, history: history_ });

beforeAll(async () => {
  await startEvalMongo();
  const course = (_id, classTitle, _teacher, userName, time) => ({ _id, season, school, classTitle, user: _teacher, teachers: [{ _id: _teacher, userName }], time });
  await Syllabus(EVAL_ACADEMY).collection.insertMany([
    course(physics, "3학년 물리", me, "나교사", at("금1", "금3", "수2")),
    course(history, "3학년 역사", han, "한바다", at("월1", "수3")),
    course(art, "1학년 미술", seo, "서들", at("수1")),
  ]);
  await Season(EVAL_ACADEMY).collection.insertOne({ _id: season, school, period: { start: "2027-03-01", end: "2027-07-20" }, formTimetable: { data: [] } });
  const allDay = (title, from, to) => ({ title, scope: "school", school, isAllDay: true, start: new Date(`${from}T00:00:00Z`), end: new Date(`${to}T00:00:00Z`), recurrence: { type: "none" } });
  await CalendarEvent(EVAL_ACADEMY).collection.insertOne(allDay("1학기 중간고사", "2027-05-13", "2027-05-14"));
  await Registration(EVAL_ACADEMY).collection.insertMany([gaon, nari].map((user) => ({ user, school, season, role: "student", grade: "3학년", group: "2반", teacher: me })));
  await Board(EVAL_ACADEMY).collection.insertOne({ _id: board, slug: "physics", syllabus: physics, isActive: true });
  await AltForm(EVAL_ACADEMY).collection.insertOne({ _id: report, title: "진자 보고서", board, isActive: true, isDraft: false, fields: [{ type: "textarea" }] });
  await AltSheetRow(EVAL_ACADEMY).collection.insertOne({ form: report, board, _respondentId: "nari", isDraft: false, isActive: true });
  for (const [syllabus, student, studentId, studentName] of [[physics, gaon, "gaon", "가온"], [physics, nari, "nari", "나리"], [history, gaon, "gaon", "가온"]])
    await new (Enrollment(EVAL_ACADEMY))({ syllabus, season, school, student, studentId, studentName, evaluation: {} }).save({ validateBeforeSave: false });
});
afterAll(stopEvalMongo);

test("남은 내 수업에서 끝난 교시와 공휴일을 빼고, 시험 앞까지만 센다", async () => {
  const text = await sheet("중간고사 전까지 내 수업 몇 번 남았어?");
  expect(text).toContain("오늘 이미 끝난 교시: 1교시, 2교시");
  expect(text).toContain("5월 5일(수): 어린이날(쉬는 날, 수업 없음)");
  expect(text).toContain("5월 13일(목) 시험 전날까지");
  expect(text).toContain("3학년 물리: 4교시 (4월 30일(금) 3교시, 5월 7일(금) 1교시, 5월 7일(금) 3교시, 5월 12일(수) 2교시)");
});

test("내 수업의 일을 시험 전에 끝낼 수 있는지 물으면 「수업」이라고 하지 않아도 붙인다", async () => {
  expect(await sheet("물리 발표 네 모둠을 중간고사 전에 다 할 수 있어?")).toContain("3학년 물리: 4교시");
});

test("말한 교사의 시간표와 함께 비는 교시를 주고, 앞말에서 말한 사람을 이어 간다", async () => {
  const text = await sheet("한바다 선생님이 수업을 바꿔 달래. 언제가 비어?");
  expect(text).toContain("한바다 선생님 수업 시간표: 월 1교시 3학년 역사 / 수 3교시 3학년 역사");
  expect(text).toContain("5월 12일(수): 1개 — 1교시");
  expect(text).not.toContain("서들");
  expect(await sheet("서들 선생님도 같이 봐 줘. 몇 교시가 좋아?", [{ role: "user", content: "한바다 선생님이랑 회의하려고" }])).toContain("나와 서들·한바다 선생님이 모두 수업이 없는 교시");
});

test("우리 반이면 학생들이 듣는 수업을 모은다", async () => {
  expect(await sheet("우리 반 5월 3일 시간표 알려 줘")).toContain("내 담임 반(3학년 2반, 2명) 학생들이 듣는 수업: 월 1교시 3학년 역사(1명만)");
});

test("시간표와 상관없는 글에는 붙이지 않는다", async () => {
  expect(await sheet("물리 수업안 하나 써 줘")).toBe("");
  expect(await sheet("시험 전에 나눠 줄 안내문 써 줘")).toBe("");
  expect(await sheet("학부모 안내문 써 줘")).toBe("");
  expect(await loadSchoolSheet({ ...ctx, user: null }, { message: "시간표 알려 줘" })).toBe("");
});

test("평가가 빈 학생 옆에 내지 않은 활동을 놓고, 전원이 빈 항목은 뺀다", async () => {
  const items = [{ label: "수행평가", left: 1 }, { label: "세특", left: 2 }];
  const found = { enrolled: 2, courses: [{ classTitle: "3학년 물리", items }], students: [{ name: "가온", missing: ["수행평가", "세특"] }, { name: "나리", missing: ["세특"] }] };
  const rows = await loadBesideBlanks({ academyId: EVAL_ACADEMY, schoolId: school, seasonId: season, userId: me, schoolWide: false, found });
  expect(rows).toEqual([{ name: "가온", blank: ["수행평가"], notSubmitted: ["진자 보고서"], otherCourses: [] }]);
});
