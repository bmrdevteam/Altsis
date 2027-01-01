/**
 * 학부모에게 보이는 보드 명단과 발급본(메모리 Mongo, 화면이 부르는 컨트롤러까지).
 * - 명단·보드·읽을 사람·채팅 참여자에 교직원과 나만, 보드 설정을 켜면 모두
 * - 남의 로그인 아이디는 나가지 않고, 고른 사람은 저장 전에 원래 아이디로 돌아온다
 * - 학부모에게 공개하지 않은 양식의 발급본은 목록·한 건·파일 모두 닫힌다
 */
jest.mock("../../src/services/notifications.js", () => ({
  ...jest.requireActual("../../src/services/notifications.js"),
  sendAutoNotification: jest.fn(async () => []),
}));

jest.mock("p-queue", () => ({ __esModule: true, default: class { add(run) { return run(); } on() {} } }));

import * as boards from "../../src/controllers/boards.js";
import * as posts from "../../src/controllers/posts.js";
import * as chats from "../../src/controllers/boardChats.js";
import * as messenger from "../../src/controllers/chats.js";
import * as docs from "../../src/controllers/docs.js";
import { parentGuard } from "../../src/middleware/parentGuard.js";
import { Board, DocIssue, Form, Post, Registration, School, Season, User } from "../../src/models/index.js";
import { EVAL_ACADEMY, startEvalMongo, stopEvalMongo } from "../../src/alter/eval/mongo.js";

const academyId = EVAL_ACADEMY;
const at = {};

/** 학부모 관문을 지나 컨트롤러를 부른다(app.js와 같은 차례). */
const call = async (who, handler, { method = "GET", path, params = {}, query = {}, body = {} }) => {
  const user = await User(academyId).findById(who._id);
  user.academyId = academyId;
  const req = { user, method, path, params, query, body };
  const res = {
    code: 200,
    status(code) { this.code = code; return this; },
    json(value) { this.body = JSON.parse(JSON.stringify(value)); return this; },
    send(value) { return value && typeof value === "object" ? this.json(value) : this; },
  };
  let passed = false;
  await parentGuard(req, res, () => { passed = true; });
  if (passed) await handler(req, res);
  return { code: res.code, body: res.body, req };
};

const names = (people) => people.map((one) => one.userName).filter(Boolean).sort();
const entry = (user) => ({ user: user._id, userId: user.userId, userName: user.userName });
const setOpen = (parentsSeeMembers) => Board(academyId).updateOne({ _id: at.board._id }, { parentsSeeMembers });
const boardPath = () => ({ path: `/boards/${at.board._id}`, params: { _id: String(at.board._id) } });

beforeAll(async () => {
  await startEvalMongo();
  const school = await School(academyId).create({ schoolId: "pr1", schoolName: "명단중" });
  const season = await Season(academyId).create({ school: school._id, schoolId: "pr1", schoolName: "명단중", year: "2026학년도", term: "1학기", period: { start: "2000-01-01", end: "2999-12-31" }, isActivated: true });
  const mk = async (userId, role, extra = {}) => {
    const user = await User(academyId).create({ userId, userName: `이름${userId}`, auth: "member", academyId, schools: [{ school: school._id, schoolId: "pr1", schoolName: "명단중", schoolAuth: "member" }], ...extra });
    const registration = await Registration(academyId).create({ season: season._id, school: school._id, schoolId: "pr1", schoolName: "명단중", year: "2026학년도", term: "1학기", period: season.period, user: user._id, userId, userName: user.userName, role, isActivated: true });
    return Object.assign(user, { registration });
  };
  at.teacher = await mk("teacher", "teacher");
  at.student = await mk("student", "student");
  at.mother = await mk("mother", "parent", { isParent: true });
  at.father = await mk("father", "parent", { isParent: true });
  await Registration(academyId).updateOne({ _id: at.student.registration._id }, { parents: [entry(at.mother)] });
  const everyone = [at.teacher, at.student, at.mother, at.father].map(entry);
  at.board = await Board(academyId).create({
    school: school._id, schoolId: "pr1", schoolName: "명단중", scope: "school", name: "학부모 보드", slug: "parents", chatEnabled: true,
    creator: at.teacher._id, creatorId: "teacher", creatorName: at.teacher.userName,
    members: { groups: {}, users: everyone }, writers: { groups: {}, users: [entry(at.teacher), entry(at.father)] },
    altBoardRole: new Map([[String(at.teacher._id), "admin"], [String(at.father._id), "writer"]]),
  });
  at.post = await Post(academyId).create({
    board: at.board._id, school: school._id, schoolId: "pr1", title: "글", content: "내용", author: at.teacher._id, authorId: "teacher", authorName: at.teacher.userName,
    permissionRead: { groups: {}, users: everyone },
  });
  const issue = async (title, permissionView) => {
    const form = await Form(academyId).create({ type: "print", title, data: [], school: school._id, permissionView });
    return DocIssue(academyId).create({
      school: school._id, form: form._id, formTitle: title, edition: 1, no: title, status: "issued", issuedAt: new Date(), sourceAt: new Date(),
      target: { registration: at.student.registration._id, user: at.student._id, userId: "student", userName: at.student.userName },
      from: { kind: "direct" }, issuedBy: entry(at.teacher), render: { form: { title, data: [] }, dbData: {}, filled: {} }, files: [],
    });
  };
  at.open = await issue("열린 문서", { teacher: true, student: true, parent: true, exceptions: [] });
  at.closed = await issue("닫힌 문서", { teacher: true, student: true, parent: false, exceptions: [] });
}, 120000);
afterAll(stopEvalMongo);
beforeEach(() => setOpen(false));

describe("보드 명단", () => {
  const STAFF_AND_ME = ["이름mother", "이름teacher"];

  test("학부모에게는 교직원과 나만, 남의 아이디 없이", async () => {
    const list = await call(at.mother, boards.findMemberList, { ...boardPath(), path: `/boards/${at.board._id}/members/list` });
    expect(names(list.body.users)).toEqual(STAFF_AND_ME);
    const ids = Object.fromEntries(list.body.users.map((one) => [one.userName, one.userId]));
    expect(ids).toEqual({ 이름mother: "mother", 이름teacher: String(at.teacher._id) });

    const { body } = await call(at.mother, boards.find, boardPath());
    for (const people of [body.board.members.users, body.board.circulationCandidates]) expect(names(people)).toEqual(STAFF_AND_ME);
    expect(names(body.board.writers.users)).toEqual(["이름teacher"]);
    const sent = JSON.stringify(body);
    for (const hidden of ["father", "이름student", 'Id":"student"', 'Id":"teacher"', String(at.father._id), String(at.student._id)]) expect(sent).not.toContain(hidden);
  });

  test("보드 목록과 글·읽을 사람·채팅방에서도 다른 학부모와 학생의 이름이 나가지 않는다", async () => {
    const one = { path: `/posts/${at.post._id}`, params: { _id: String(at.post._id) } };
    const answers = await Promise.all([
      call(at.mother, boards.find, { path: "/boards", query: { school: String(at.board.school) } }),
      call(at.mother, posts.find, one),
      call(at.mother, posts.find, { path: "/posts", query: { board: String(at.board._id) } }),
      call(at.mother, posts.findReaders, { ...one, path: `${one.path}/readers` }),
      call(at.mother, chats.getBoardChatRooms, { ...boardPath(), path: `/boards/${at.board._id}/chat/rooms` }),
    ]);
    expect(answers.map((answer) => answer.code)).toEqual([200, 200, 200, 200, 200]);
    for (const { body } of answers) {
      expect(JSON.stringify(body)).not.toMatch(/이름father|이름student/);
      expect(JSON.stringify(body)).not.toContain('"userId":"father"');
    }
    expect(answers[0].body.boards).toHaveLength(1);
    // 읽음 수를 세도록 참여자 수는 그대로다
    expect(answers[4].body.rooms[0].participants).toHaveLength(4);
  });

  test("메시지의 보드 채팅방 목록도 열리고, 학부모에게는 교직원과 내 이름만 온다", async () => {
    await call(at.teacher, chats.getBoardChatRooms, { ...boardPath(), path: `/boards/${at.board._id}/chat/rooms` });
    const rooms = async (who) => (await call(who, messenger.findBoardRooms, { path: "/chats/board-rooms" })).body.rooms;
    const [mine] = await rooms(at.mother);
    expect(names(mine.participants)).toEqual(STAFF_AND_ME);
    expect(mine.participants).toHaveLength(4);
    const [all] = await rooms(at.teacher);
    expect(names(all.participants)).toHaveLength(4);
  });

  test("보드 설정을 켜면 모두 보이고 아이디는 그래도 가린다", async () => {
    await setOpen(true);
    const { body } = await call(at.mother, boards.findMemberList, { ...boardPath(), path: `/boards/${at.board._id}/members/list` });
    expect(names(body.users)).toEqual(["이름father", "이름mother", "이름student", "이름teacher"]);
    expect(body.users.filter((one) => one.userId !== String(one.user)).map((one) => one.userId)).toEqual(["mother"]);
  });

  test("교사와 학생에게는 전과 같다", async () => {
    for (const who of [at.teacher, at.student]) {
      const { body } = await call(who, boards.findMemberList, { ...boardPath(), path: `/boards/${at.board._id}/members/list` });
      expect(body.users.map((one) => one.userId).sort()).toEqual(["father", "mother", "student", "teacher"]);
    }
  });

  test("보드 관리자만 설정을 바꾼다", async () => {
    const change = { ...boardPath(), method: "PUT", body: { parentsSeeMembers: true } };
    expect((await call(at.mother, boards.update, change)).code).toBe(403);
    expect((await call(at.teacher, boards.update, change)).body.board.parentsSeeMembers).toBe(true);
  });

  test("학부모가 고른 사람은 저장하기 전에 원래 아이디로 돌아온다", async () => {
    const handle = String(at.teacher._id);
    const { req } = await call(at.mother, async (_req, res) => res.send({}), {
      method: "POST", path: "/alt-sheet-rows", body: { form: "f", data: { a: [{ user: handle, userId: handle, userName: "이름teacher" }], b: { user: String(at.mother._id), userId: "mother" } } },
    });
    expect(req.body.data.a[0].userId).toBe("teacher");
    expect(req.body.data.b.userId).toBe("mother");
  });

  test("응답 행의 제출자와 할 일의 현재 승인자도 아이디 없이 나간다", async () => {
    const row = (user) => ({ _respondent: user._id, _respondentId: user.userId, _respondentName: user.userName });
    const sent = { rows: [row(at.student), row(at.mother)], outgoing: [{ currentApproverName: at.teacher.userName, currentApproverId: "teacher" }] };
    const { body } = await call(at.mother, async (_req, res) => res.send(sent), { path: "/alt-sheet-rows" });
    expect(body.rows.map((one) => one._respondentId)).toEqual([String(at.student._id), "mother"]);
    expect(body.outgoing).toEqual([{ currentApproverName: at.teacher.userName, currentApproverId: "" }]);
  });
});

describe("발급본", () => {
  const registration = () => String(at.student.registration._id);
  const titles = async (who) => (await call(who, docs.findIssues, { path: "/doc-issues", query: { registration: registration() } })).body.issues.map((one) => String(one._id)).sort();
  const both = () => [at.open, at.closed].map((one) => String(one._id)).sort();
  const openOne = (who, issue, handler = docs.findIssue) => call(who, handler, { path: `/doc-issues/${issue._id}`, params: { _id: String(issue._id) }, query: { key: "x" } });

  test("학부모에게 공개하지 않은 양식의 발급본은 보이지 않는다", async () => {
    expect(await titles(at.mother)).toEqual([String(at.open._id)]);
    expect((await openOne(at.mother, at.open)).code).toBe(200);
    expect((await openOne(at.mother, at.closed)).code).toBe(403);
    expect((await openOne(at.mother, at.closed, docs.signIssueFile)).code).toBe(403);
  });

  test("학생 본인과 교사는 전과 같다", async () => {
    for (const who of [at.student, at.teacher]) {
      expect(await titles(who)).toEqual(both());
      expect((await openOne(who, at.closed)).code).toBe(200);
    }
  });

  test("양식을 지우면 학부모에게 닫힌다", async () => {
    await Form(academyId).deleteOne({ _id: at.open.form });
    expect(await titles(at.mother)).toEqual([]);
  });
});
