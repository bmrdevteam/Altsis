/** 하루 정리의 활동 마감: 관리자도 자기가 맡은 활동만 본다. 메모리 Mongo로 본다. */
import mongoose from "mongoose";
import { EVAL_ACADEMY, startEvalMongo, stopEvalMongo } from "../../src/alter/eval/mongo.js";
import { loadClosingActivities } from "../../src/alter/tools/lib/daySources.js";
import { loadMissingActivities } from "../../src/alter/tools/lib/missingActivities.js";
import { loadSubmissionStatus } from "../../src/alter/tools/lib/submissionStatus.js";
import { AltForm, AltSheetRow, Board, Registration, Syllabus, User } from "../../src/models/index.js";

const oid = () => new mongoose.Types.ObjectId();
const [school, me, other, science, korean, scienceBoard, koreanBoard] = Array.from({ length: 7 }, oid);
const closeAt = new Date("2026-12-31T09:00:00Z");
const range = { rangeStart: new Date("2026-12-31T00:00:00Z"), rangeEnd: new Date("2026-12-31T23:00:00Z") };
const day = (schoolAuth, _id = me) =>
  loadClosingActivities({ academyId: EVAL_ACADEMY, school: { _id: school }, user: { _id, userId: "t", auth: "member", schools: [{ school, schoolAuth }] } }, range).then((rows) => rows.map((row) => row.title));

beforeAll(async () => {
  await startEvalMongo();
  await Syllabus(EVAL_ACADEMY).collection.insertMany([[science, "과학", me], [korean, "국어", other]].map(([_id, classTitle, teacher]) => ({ _id, school, classTitle, user: teacher, teachers: [{ _id: teacher }] })));
  await Board(EVAL_ACADEMY).collection.insertMany([[scienceBoard, science, me, "2학년 과학"], [koreanBoard, korean, other, "국어"]].map(([_id, syllabus, creator, name]) => ({ _id, slug: String(_id), name, school, syllabus, creator, isActive: true, altBoardRole: { [String(creator)]: "admin" } })));
  await AltForm(EVAL_ACADEMY).collection.insertMany([["관찰 보고서", scienceBoard, me], ["낭송 녹음", koreanBoard, other]].map(([title, board, creator]) => ({ title, board, creator, school, isActive: true, isDraft: false, settings: { closeAt } })));
});
afterAll(stopEvalMongo);

test("수업을 맡은 관리자의 하루에 다른 교사의 활동 마감이 섞이지 않는다", async () => {
  expect(await day("manager")).toEqual(["관찰 보고서"]);
  expect(await day("member")).toEqual(["관찰 보고서"]);
  expect(await day("manager", other)).toEqual(["낭송 녹음"]);
});

test("「2-1 과학 과제」처럼 과목으로 부르면 그 보드의 활동 이름을 알려 다음 한 번에 찾게 한다", async () => {
  const user = { _id: me, userId: "t", auth: "member", schools: [{ school, schoolAuth: "member" }] };
  const ask = (query) => loadSubmissionStatus({ academyId: EVAL_ACADEMY, user, school: { _id: school }, query });
  expect((await ask("2-1 과학 과제")).error).toContain("「관찰 보고서」(2학년 과학)");
  expect((await ask("과학")).forms.map((row) => row.form)).toEqual(["관찰 보고서"]);
  expect((await ask("관찰 숙제")).error).toContain("「관찰 보고서」(2학년 과학)");
  expect((await ask("수학여행")).error).toBe("양식을 찾을 수 없습니다.");
});

test("안 낸 학생을 가장 나중 학기의 반으로 나눠 준다", async () => {
  const [ga, na, da, ra, group] = Array.from({ length: 5 }, oid);
  const people = [[ga, "가온"], [na, "나린"], [da, "다온"], [ra, "라온"]];
  await User(EVAL_ACADEMY).collection.insertMany(people.map(([_id, userName]) => ({ _id, userId: userName, userName })));
  const reg = (user, one, season = oid()) => ({ user, school, season, role: "student", isActivated: true, grade: "2학년", group: one });
  await Registration(EVAL_ACADEMY).collection.insertMany([reg(ga, "3반"), reg(ga, "2반"), reg(na, "1반"), reg(ra, "4반")]);
  await Board(EVAL_ACADEMY).collection.insertOne({ _id: group, slug: "group", name: "봉사 모임", school, creator: me, isActive: true, altBoardRole: { [String(me)]: "admin", ...Object.fromEntries(people.map(([id]) => [String(id), "respondent"])) } });
  const report = oid();
  await AltSheetRow(EVAL_ACADEMY).collection.insertOne({ form: report, isActive: true, _respondent: ra, _respondentName: "라온", _submittedAt: new Date() });
  await AltForm(EVAL_ACADEMY).collection.insertOne({ _id: report, title: "봉사 소감", board: group, creator: me, school, isActive: true, isDraft: false, settings: {} });
  const user = { _id: me, userId: "t", auth: "member", schools: [{ school, schoolAuth: "member" }] };
  const { forms } = await loadSubmissionStatus({ academyId: EVAL_ACADEMY, user, school: { _id: school }, query: "봉사 소감" });
  expect(forms[0].missingByClass).toEqual({ "2학년 1반": ["나린"], "2학년 2반": ["가온"], "2학년 4반": [], "반 없음": ["다온"] });
});

test("활동 이름을 말하지 않으면 마감이 있고 안 낸 사람이 있는 활동을 모은다", async () => {
  const found = (schoolAuth, _id = me, now = "2026-12-31T05:00:00Z") => loadMissingActivities({ academyId: EVAL_ACADEMY, school: { _id: school }, user: { _id, userId: "t", auth: "member", schools: [{ school, schoolAuth }] }, now });
  await Board(EVAL_ACADEMY).collection.updateOne({ _id: scienceBoard }, { $set: { [`altBoardRole.${await User(EVAL_ACADEMY).findOne({ userName: "가온" }).then((one) => one._id)}`]: "respondent" } });
  const mine = await found("member");
  expect(mine.forms.map((row) => [row.form, row.missingNames])).toEqual([["관찰 보고서", ["가온"]]]);
  expect(mine.summary).toContain("되묻지 말고");
  expect(await found("member", me, "2027-06-01T00:00:00Z")).toBeNull();
});

test("내 활동은 모두 냈는데 학교의 다른 활동에 안 낸 사람이 있으면 관리자에게는 그것을 찾아 준다", async () => {
  const gaon = String((await User(EVAL_ACADEMY).findOne({ userName: "가온" }))._id);
  const roles = Board(EVAL_ACADEMY).collection;
  await roles.updateOne({ _id: scienceBoard }, { $unset: { [`altBoardRole.${gaon}`]: "" } });
  await roles.updateOne({ _id: koreanBoard }, { $set: { [`altBoardRole.${gaon}`]: "respondent" } });
  const found = (schoolAuth) => loadMissingActivities({ academyId: EVAL_ACADEMY, school: { _id: school }, user: { _id: me, userId: "t", auth: "member", schools: [{ school, schoolAuth }] }, now: "2026-12-31T05:00:00Z" });
  const wide = await found("manager");
  expect(wide.forms.map((row) => [row.form, row.missingNames])).toEqual([["낭송 녹음", ["가온"]]]);
  expect(wide.summary).toContain("관리자로 볼 수 있는");
  const narrow = await found("member");
  expect(narrow.forms).toEqual([]);
  expect(narrow.summary).toContain("낼 사람이 정해지지 않은");
});
