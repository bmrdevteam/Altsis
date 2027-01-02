/**
 * 역할 그룹으로 연 보드의 구성원 목록이 실제로 볼 수 있는 사람과 같은지 메모리 Mongo로 본다.
 * 목록은 알림·채팅방 참여자·회람 후보가 쓴다. 교사만 연 보드의 목록에 학생이 들어가면 안 된다.
 */
import mongoose from "mongoose";
import { EVAL_ACADEMY, startEvalMongo, stopEvalMongo } from "../../src/alter/eval/mongo.js";
import { Board, ChatRoom, Registration, User } from "../../src/models/index.js";
import { getBoardMembers } from "../../src/services/boards.js";
import { listBoardChatRooms } from "../../src/services/boardChat.js";

const oid = () => new mongoose.Types.ObjectId();
const school = oid();
const schoolId = "roles";
const now = oid();
const past = oid();

const addUser = async (userId, more = {}) => {
  const _id = oid();
  await User(EVAL_ACADEMY).collection.insertOne({
    _id, userId, userName: userId, auth: "member", schools: [{ school, schoolId, schoolAuth: "member" }], ...more,
  });
  return _id;
};
const register = (user, userId, season, role) =>
  Registration(EVAL_ACADEMY).collection.insertOne({
    user, userId, userName: userId, school, schoolId, season, role, isActivated: true,
    period: String(season) === String(now) ? { start: "2000-01-01", end: "2999-12-31" } : { start: "1990-01-01", end: "1999-12-31" },
  });
const board = (groups, more = {}) =>
  new (Board(EVAL_ACADEMY))({
    _id: oid(), school, schoolId, schoolName: "역할", scope: "school", name: "보드", slug: "b", creatorId: "none", creatorName: "none", creator: oid(),
    members: { groups, users: [] }, ...more,
  });
const idsOf = (members) => members.map((m) => m.userId).sort();

let student;
beforeAll(async () => {
  await startEvalMongo();
  await register(await addUser("teacher"), "teacher", now, "teacher");
  student = await addUser("student");
  await register(student, "student", now, "student");
  // 지난 시즌에는 학생, 지금은 교사
  const changed = await addUser("changed");
  await register(changed, "changed", past, "student");
  await register(changed, "changed", now, "teacher");
  await addUser("office"); // 학교 소속이지만 학기 등록이 없다
  await register(await addUser("mother", { isParent: true }), "mother", now, "parent");
  await register(await addUser("father"), "father", past, "parent"); // 전용 표시가 없고 지금 학기 등록도 없는 학부모
});
afterAll(stopEvalMongo);

test("a board open to teachers lists teachers, not students", async () => {
  const teachers = { manager: false, teacher: true, student: false, parent: false };
  expect(idsOf(await getBoardMembers(EVAL_ACADEMY, board(teachers)))).toEqual(["changed", "office", "teacher"]);
});

test("a board open to students lists students, and both groups list everyone in school", async () => {
  expect(idsOf(await getBoardMembers(EVAL_ACADEMY, board({ student: true })))).toEqual(["office", "student"]);
  expect(idsOf(await getBoardMembers(EVAL_ACADEMY, board({ teacher: true, student: true })))).toEqual(["changed", "office", "student", "teacher"]);
});

test("a board without a season labels people with their current role, not one from another season", async () => {
  const changed = (await getBoardMembers(EVAL_ACADEMY, board({ teacher: true }))).find((m) => m.userId === "changed");
  expect(changed.role).toBe("teacher");
});

test("a season board follows the roles of its own season", async () => {
  const season = board({ student: true }, { scope: "season", season: past });
  expect(idsOf(await getBoardMembers(EVAL_ACADEMY, season))).toEqual(["changed"]);
});

test("opening the chat list drops people who can no longer see the board", async () => {
  const doc = board({ teacher: true });
  await ChatRoom(EVAL_ACADEMY).create({
    type: "board", board: doc._id, name: "보드", isGeneral: true, participants: [{ user: student, userId: "student", userName: "student" }],
  });
  const [room] = await listBoardChatRooms(EVAL_ACADEMY, doc, student);
  expect(room.participants.map((p) => p.userId).sort()).toEqual(["changed", "office", "teacher"]);
});

test("채팅을 켠 보드를 여럿이 동시에 처음 열어도 오류 없이 방 하나를 함께 쓴다", async () => {
  await ChatRoom(EVAL_ACADEMY).init(); // 보드마다 전체 채팅 하나라는 색인
  const opened = board({ teacher: true });
  const lists = await Promise.all(Array.from({ length: 5 }, () => listBoardChatRooms(EVAL_ACADEMY, opened, oid())));
  expect(new Set(lists.map(([room]) => String(room._id))).size).toBe(1);
  expect(await ChatRoom(EVAL_ACADEMY).countDocuments({ board: opened._id })).toBe(1);
});
