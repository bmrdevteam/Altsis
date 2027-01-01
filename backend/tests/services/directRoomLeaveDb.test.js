/**
 * 1:1 방은 한 사람이 닫을 수 없다: 「나가기」 요청은 그 사람의 목록에서만 치우고(보관) 상대의 방과 대화는 그대로 둔다.
 * 화면이 부르는 컨트롤러를 메모리 Mongo로 그대로 부른다.
 */
import mongoose from "mongoose";
import { createRoom, deleteRoom, deleteRoomByCreator, findRooms } from "../../src/controllers/chats.js";
import { ChatRoom, User } from "../../src/models/index.js";
import { EVAL_ACADEMY, startEvalMongo, stopEvalMongo } from "../../src/alter/eval/mongo.js";

jest.mock("../../src/utils/webSocket.js", () => ({
  getIoChat: () => null,
  getIoNotification: () => null,
}));

const academyId = EVAL_ACADEMY;
const school = new mongoose.Types.ObjectId();
const person = (userId) => ({
  _id: new mongoose.Types.ObjectId(),
  academyId,
  userId,
  userName: userId,
  auth: "member",
  schools: [{ school, schoolId: "s1", schoolName: "학교" }],
});
const asParticipant = ({ _id, userId, userName }) => ({ user: _id, userId, userName });
const mina = person("mina");
const joon = person("joon");

const call = async (handler, user, { params = {}, query = {}, body = {} } = {}) => {
  const out = {};
  const res = {
    status: (code) => ((out.status = code), res),
    send: (sent) => ((out.body = sent), res),
  };
  await handler({ user, params, query, body }, res);
  return out;
};
const roomIds = async (user, query) =>
  (await call(findRooms, user, { query })).body.rooms.map((room) => String(room._id));

beforeAll(async () => {
  await startEvalMongo();
  await User(academyId).collection.insertMany([{ ...mina }, { ...joon }]);
});
afterAll(stopEvalMongo);
beforeEach(() => ChatRoom(academyId).deleteMany({}));

test("leaving a 1:1 room only archives it for the one who left", async () => {
  const talk = { type: "direct", participants: [asParticipant(joon)] };
  const { body } = await call(createRoom, mina, { body: talk });
  const roomId = String(body.room._id);
  await ChatRoom(academyId).updateOne(
    { _id: roomId, "participants.user": mina._id },
    { $set: { "participants.$.isPinned": true } }
  );

  expect((await call(deleteRoom, mina, { params: { roomId } })).status).toBe(200);

  expect(await roomIds(joon)).toEqual([roomId]);
  expect(await roomIds(mina)).toEqual([]);
  expect(await roomIds(mina, { archived: "true" })).toEqual([roomId]);
  const mine = (await ChatRoom(academyId).findById(roomId)).participants.find((p) => p.userId === "mina");
  expect(mine).toMatchObject({ isArchived: true, isPinned: false });

  // 다시 말을 걸면 빈 새 방이 아니라 나누던 방이 열린다
  const again = await call(createRoom, mina, { body: talk });
  expect(String(again.body.room._id)).toBe(roomId);
});

test("the one who started a 1:1 room cannot delete it", async () => {
  const room = await ChatRoom(academyId).create({
    type: "direct",
    creator: mina._id,
    participants: [asParticipant(mina), asParticipant(joon)],
  });
  expect((await call(deleteRoomByCreator, mina, { params: { roomId: room._id } })).status).toBe(403);
  expect((await ChatRoom(academyId).findById(room._id)).isActive).toBe(true);
});

test("leaving a group room still removes only that person", async () => {
  const room = await ChatRoom(academyId).create({
    type: "group",
    name: "교무",
    creator: mina._id,
    participants: [asParticipant(mina), asParticipant(joon)],
  });
  expect((await call(deleteRoom, joon, { params: { roomId: room._id } })).status).toBe(200);
  const left = await ChatRoom(academyId).findById(room._id);
  expect(left.isActive).toBe(true);
  expect(left.participants.map((p) => p.userId)).toEqual(["mina"]);
});
