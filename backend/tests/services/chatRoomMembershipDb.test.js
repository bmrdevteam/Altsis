/**
 * 채팅방 참여자를 저장으로 바꾸면 웹소켓에 알린다(입력 중 표시 방을 맞추려고).
 * 메모리 Mongo로 실제 저장 경로를 본다.
 */
import mongoose from "mongoose";
import { ChatRoom } from "../../src/models/index.js";
import { setChatRoomMembershipListener } from "../../src/models/ChatRoom.js";
import { chatRoomMembershipDiff } from "../../src/utils/socketAuth.js";
import { EVAL_ACADEMY, startEvalMongo, stopEvalMongo } from "../../src/alter/eval/mongo.js";

const academyId = EVAL_ACADEMY;
const person = (userId) => ({ user: new mongoose.Types.ObjectId(), userId, userName: userId });
const events = [];

beforeAll(async () => {
  await startEvalMongo();
  setChatRoomMembershipListener((event) => events.push({ ...event, diff: chatRoomMembershipDiff(event.before, event.room) }));
});
afterAll(async () => {
  setChatRoomMembershipListener(null);
  await stopEvalMongo();
});

test("adding, removing and closing a room are announced with the academy and room", async () => {
  const room = await ChatRoom(academyId).create({ type: "group", name: "교무", participants: [person("a")] });
  expect(events.at(-1)).toMatchObject({ academyId, roomId: String(room._id), diff: { added: ["a"], removed: [] } });

  const loaded = await ChatRoom(academyId).findById(room._id);
  loaded.participants.push(person("b"));
  await loaded.save();
  expect(events.at(-1).diff).toEqual({ added: ["b"], removed: [] });

  loaded.participants = loaded.participants.filter((p) => p.userId !== "a");
  await loaded.save();
  expect(events.at(-1).diff).toEqual({ added: [], removed: ["a"] });

  const again = await ChatRoom(academyId).findById(room._id);
  again.isActive = false;
  await again.save();
  expect(events.at(-1).diff).toEqual({ added: [], removed: ["b"] });
});

test("a listener error does not break saving", async () => {
  setChatRoomMembershipListener(() => {
    throw new Error("socket down");
  });
  await expect(ChatRoom(academyId).create({ type: "group", name: "x", participants: [person("z")] })).resolves.toBeTruthy();
  setChatRoomMembershipListener((event) => events.push(event));
});
