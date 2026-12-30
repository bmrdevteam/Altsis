/** 설정 카드의 「바탕」을 메모리 DB에서 읽는다: 명단, 보드 글, 학기 일정, 그리고 볼 수 없는 사람에게는 비어 있는지. */
import mongoose from "mongoose";
import { EVAL_ACADEMY, startEvalMongo, stopEvalMongo } from "../../src/alter/eval/mongo.js";
import { AltForm, Board, CalendarEvent, Enrollment, Post, Registration, Syllabus } from "../../src/models/index.js";
import { listSkillBasis, loadSkillBasis } from "../../src/services/skillBasis.js";

const oid = () => new mongoose.Types.ObjectId();
const school = { _id: oid(), schoolId: "s1" };
const season = { _id: oid(), period: { start: "2099-03-02", end: "2099-07-20" } };
const person = (userId, userName) => ({ _id: oid(), userId, userName, auth: "member", schools: [] });
const teacher = person("t1", "교사");
const student = person("1101", "가온");
const stranger = person("x1", "다른 사람");
const add = async (model, doc) => {
  const _id = oid();
  await model(EVAL_ACADEMY).collection.insertOne({ _id, ...doc });
  return _id;
};
let boardId;

const turnOf = (user) => ({ academyId: EVAL_ACADEMY, user, season, school });
const read = (user, skill, basis) => loadSkillBasis({ ...turnOf(user), skill, context: { basis, boardId: String(boardId) } });
const names = async (user, skill) => (await listSkillBasis({ ...turnOf(user), skill, boardId: String(boardId) })).map(({ id, count }) => [id, count]);

beforeAll(async () => {
  await startEvalMongo();
  const syllabus = await add(Syllabus, { season: season._id, school: school._id, user: teacher._id, teachers: [{ _id: teacher._id }], classTitle: "2학년 과학", info: {} });
  const member = ({ _id, userId, userName }) => ({ user: _id, userId, userName });
  boardId = await add(Board, {
    school: school._id, schoolId: "s1", schoolName: "시험중", name: "2학년 과학", isActive: true, scope: "school", boardMode: "alt", syllabus,
    creator: teacher._id, creatorId: "t1", members: { groups: {}, users: [member(teacher), member(student)] },
  });
  const other = person("1102", "나래");
  for (const one of [student, other]) {
    await add(Enrollment, { syllabus, season: season._id, student: one._id });
    await add(Registration, { season: season._id, school: school._id, user: one._id, userId: one.userId, userName: one.userName, grade: "2학년", role: "student" });
  }
  await add(Registration, { season: season._id, school: school._id, user: stranger._id, userId: "x1", userName: "다른 사람", role: "student" });
  const post = (title, extra = {}) => add(Post, { board: boardId, title, content: `<p>${title} 내용</p>`, isActive: true, isDraft: false, author: teacher._id, createdAt: new Date(), ...extra });
  await post("실험실 안내");
  await post("아직 쓰는 글", { isDraft: true });
  await post("교사에게만 연 글", { targetAudience: { type: "teacher" } });
  await post("고른 사람에게만 연 글", { permissionRead: { users: [{ user: teacher._id }] } });
  await add(AltForm, { board: boardId, title: "얼음 녹이기 관찰", isActive: true, isDraft: false, createdAt: new Date(), fields: [] });
  const event = (title, day) =>
    CalendarEvent(EVAL_ACADEMY).create({ title, isAllDay: true, scope: "school", school: school._id, user: teacher._id, start: new Date(`${day}T00:00:00Z`), end: new Date(`${day}T00:00:00Z`) });
  await event("중간고사", "2099-04-27");
  await event("지난 학기 행사", "2098-10-10");
});
afterAll(stopEvalMongo);

test("수업의 교사는 그 수업의 명단을 싣는다", async () => {
  const text = await read(teacher, "sheet-draft", ["roster"]);
  expect(text).toContain("이 수업의 학생 2명");
  expect(text).toContain("1101, 가온, 2학년");
  expect(text).toContain("나래");
  expect(text).not.toContain("다른 사람");
  expect(await names(teacher, "sheet-draft")).toContainEqual(["roster", 2]);
});

test("명단은 같은 보드를 보는 학생에게도, 보드 밖 사람에게도 비어 있다", async () => {
  for (const user of [student, stranger]) {
    expect(await read(user, "sheet-draft", ["roster"])).toBe("");
    expect((await names(user, "sheet-draft")).map(([id]) => id)).not.toContain("roster");
  }
});

test("보드 글은 보드 사람 모두에게 연 것만 싣고, 볼 수 없는 사람에게는 비어 있다", async () => {
  const text = await read(teacher, "site-draft", ["posts"]);
  expect(text).toContain("「실험실 안내」 실험실 안내 내용");
  expect(text).not.toMatch(/아직 쓰는 글|교사에게만|고른 사람에게만/);
  expect(await names(teacher, "site-draft")).toContainEqual(["posts", 1]);
  expect(await read(stranger, "site-draft", ["posts"])).toBe("");
});

test("학기 일정은 이번 학기 것만 날짜와 함께 싣는다", async () => {
  const text = await read(teacher, "syllabus-draft", ["calendar"]);
  expect(text).toContain("2099-04-27 중간고사");
  expect(text).not.toContain("지난 학기 행사");
  expect(await names(teacher, "syllabus-draft")).toContainEqual(["calendar", 1]);
});

test("평가의 활동 결과는 그 수업 보드의 활동 수로 보인다", async () => {
  expect(await names(teacher, "evaluation-draft")).toContainEqual(["results", 1]);
  expect(await names(stranger, "evaluation-draft")).toEqual([]);
});
