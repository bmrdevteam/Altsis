/** 보관 기간이 지난 AI 대화를 지운다. 메모리 Mongo와 가짜 S3로 본다. */
jest.mock("../../src/_s3/fileBucket.js", () => require("../helpers/driveWorld.js").mockBucket());
jest.mock("../../src/_database/redis/index.js", () => require("../helpers/driveWorld.js").mockRedis());
jest.mock("../../src/models/Academy.js", () => require("../helpers/driveWorld.js").mockAcademy());

import mongoose from "mongoose";
import { academy, s3 } from "../helpers/driveWorld.js";
import { EVAL_ACADEMY as HOME, startEvalMongo, stopEvalMongo } from "../../src/alter/eval/mongo.js";
import { AIChatMessage } from "../../src/models/AIChatMessage.js";
import { AIChatSession } from "../../src/models/AIChatSession.js";
import { AlterConversation } from "../../src/models/AlterConversation.js";
import { AltSheetRow } from "../../src/models/AltSheetRow.js";
import { Board } from "../../src/models/Board.js";
import { School } from "../../src/models/School.js";
import { Season } from "../../src/models/Season.js";
import { expireAiChats, retentionInfo, withExpiry } from "../../src/services/aiChatRetention.js";
import { purgeDeletedConversations } from "../../src/services/alterConversationPurge.js";
import { assertAiChatRequiredOnSubmit } from "../../src/services/formAiChat.js";

const oid = () => new mongoose.Types.ObjectId();
const ago = (days) => new Date(Date.now() - days * 24 * 60 * 60 * 1000);
const models = [AIChatMessage, AIChatSession, AlterConversation, AltSheetRow, Board, School, Season];
const user = oid();
const LONG_AGO = ago(2000);

const addSchool = async (retention) => {
  const _id = oid();
  await School(HOME).collection.insertOne({ _id, schoolId: String(_id), aiConfig: retention ? { retention } : {} });
  return _id;
};
const talk = async (school, lastMessageAt, more = {}) => {
  const _id = oid();
  await AlterConversation(HOME).collection.insertOne({ _id, user, school, isDeleted: false, ...(lastMessageAt ? { lastMessageAt } : {}), ...more });
  return _id;
};
/** 활동 챗봇 대화 하나와 그 응답. */
const chat = async (school, lastMessageAt) => {
  const board = oid();
  const field = String(oid());
  // 500일 전에 낸 응답. 같은 초에 만들어도 id가 겹치지 않게 뒤쪽은 새 id에서 가져온다.
  const row = new mongoose.Types.ObjectId(Math.floor(ago(500).getTime() / 1000).toString(16).padStart(8, "0") + oid().toString().slice(8));
  const _id = oid();
  const form = oid();
  const key = `${HOME}/alter/${_id}.png`;
  s3.files.set(key, "12345");
  await Board(HOME).collection.insertOne({ _id: board, school, slug: String(board) });
  await AltSheetRow(HOME).collection.insertOne({ _id: row, form, isActive: true, data: { [field]: { sessionId: String(_id), studentMessageCount: 3, lastMessagePreview: "비밀 이야기" }, other: "답" } });
  await AIChatSession(HOME).collection.insertOne({ _id, board, form, fieldId: field, row, student: user, studentId: "s", studentName: "학생", studentMessageCount: 3, lastMessageAt });
  await AIChatMessage(HOME).collection.insertOne({ session: _id, board, senderType: "student", senderName: "학생", content: "비밀 이야기", isDeleted: false, attachments: [{ kind: "image", key }] });
  return { _id, field, row, form, key };
};
const alive = async (id) => (await AlterConversation(HOME).findById(id).lean())?.isDeleted === false;
const chatAlive = async ({ _id }) => !!(await AIChatSession(HOME).exists({ _id }));
const rule = (months, since = LONG_AGO) => ({ months, since });

const kept = process.env.AI_CHAT_RETENTION;
beforeAll(startEvalMongo);
afterAll(async () => {
  if (kept === undefined) delete process.env.AI_CHAT_RETENTION;
  else process.env.AI_CHAT_RETENTION = kept;
  await stopEvalMongo();
});
beforeEach(async () => {
  for (const model of models) await model(HOME).deleteMany({});
  s3.files.clear();
  s3.fail = null;
  academy.doc = { plans: { shift: { usedBytes: 100 } } };
  process.env.AI_CHAT_RETENTION = "on";
});

test("기간을 정하지 않은 학교의 대화는 아무리 오래돼도 남는다", async () => {
  const school = await addSchool();
  const broken = await addSchool({ alter: { months: 0, since: LONG_AGO }, formChat: { months: 6 } });
  const talks = [await talk(school, ago(1900)), await talk(broken, ago(1900))];
  const chats = [await chat(school, ago(1900)), await chat(broken, ago(1900))];
  expect(await expireAiChats(HOME)).toEqual({ alter: 0, formChat: 0 });
  for (const id of talks) expect(await alive(id)).toBe(true);
  for (const one of chats) expect(await chatAlive(one)).toBe(true);
});

test("켜 두지 않은 서버(시험 서버)에서는 기간이 지나도 지우지 않고, 지워진다고 알리지도 않는다", async () => {
  delete process.env.AI_CHAT_RETENTION;
  const school = await addSchool({ alter: rule(6), formChat: rule(6) });
  const id = await talk(school, ago(1900));
  const one = await chat(school, ago(1900));
  expect(await expireAiChats(HOME)).toEqual({ alter: 0, formChat: 0 });
  expect(await alive(id)).toBe(true);
  expect(await chatAlive(one)).toBe(true);
  expect((await withExpiry(HOME, school, "alter", [{ lastMessageAt: ago(1900) }]))[0]).not.toHaveProperty("expiresAt");
  expect((await retentionInfo(HOME, await School(HOME).findById(school).lean())).deletes).toBe(false);
});

test("정한 학교의 기간이 지난 Alter 대화만 지우고, 다른 학교와 때가 적히지 않은 대화는 남긴다", async () => {
  const school = await addSchool({ alter: rule(12) });
  const other = await addSchool({ alter: rule(36) });
  const season = oid();
  await Season(HOME).collection.insertOne({ _id: season, school, year: "2024", term: "1" });
  const gone = [await talk(school, ago(400)), await talk(undefined, ago(400), { season })];
  const stay = [await talk(school, ago(300)), await talk(school), await talk(other, ago(400)), await talk(undefined, ago(400))];
  expect(await expireAiChats(HOME)).toEqual({ alter: 2, formChat: 0 });
  for (const id of gone) expect(await alive(id)).toBe(false);
  for (const id of stay) expect(await alive(id)).toBe(true);
  expect(await purgeDeletedConversations(HOME, new Date(Date.now() + 1000))).toBe(2);
  expect(await AlterConversation(HOME).countDocuments({})).toBe(4);
});

test("기간을 정한 지 30일이 안 됐으면 아직 지우지 않고, 곧 지워질 수를 센다", async () => {
  const school = await addSchool({ alter: rule(6, ago(29)), formChat: rule(6, ago(1)) });
  const id = await talk(school, ago(900));
  await talk(school, ago(10));
  await chat(school, ago(900));
  expect(await expireAiChats(HOME)).toEqual({ alter: 0, formChat: 0 });
  expect(await alive(id)).toBe(true);
  expect(await retentionInfo(HOME, await School(HOME).findById(school).lean())).toEqual({ deletes: true, soon: { alter: 1, formChat: 1 } });
  const [row] = await withExpiry(HOME, school, "alter", [{ lastMessageAt: ago(900) }]);
  expect(row.expiresAt.getTime() - Date.now()).toBeLessThan(2 * 24 * 60 * 60 * 1000);
});

test("활동 챗봇 대화는 말·첨부·요약의 글까지 지우고, 응답과 나눈 횟수는 남긴다", async () => {
  const school = await addSchool({ formChat: rule(12) });
  const old = await chat(school, ago(400));
  const recent = await chat(school, ago(100));
  expect(await expireAiChats(HOME)).toEqual({ alter: 0, formChat: 1 });
  expect(await chatAlive(old)).toBe(false);
  expect(await AIChatMessage(HOME).countDocuments({ session: old._id })).toBe(0);
  expect(s3.files.has(old.key)).toBe(false);
  const row = await AltSheetRow(HOME).collection.findOne({ _id: old.row });
  expect(row.data).toEqual({ [old.field]: { expiredAt: expect.any(String), studentMessageCount: 3 }, other: "답" });
  expect(await chatAlive(recent)).toBe(true);
  expect(s3.files.has(recent.key)).toBe(true);
});

test("대화가 지워진 응답은 필수 챗봇이어도 고쳐 낼 수 있고, 새 응답에 지어 넣은 표시는 통하지 않는다", async () => {
  const school = await addSchool({ formChat: rule(12) });
  const { form, field, row } = await chat(school, ago(400));
  await expireAiChats(HOME);
  const ask = (rowId) => assertAiChatRequiredOnSubmit({ academyId: HOME, form: { _id: form, board: oid() }, row: rowId, field: { _id: field, type: "aiChat", label: "챗봇", required: true }, visible: true, user: { _id: user } });
  expect(await ask(row)).toBeNull();
  const fresh = oid();
  await AltSheetRow(HOME).collection.insertOne({ _id: fresh, form, isActive: true, data: { [field]: { expiredAt: "2020-01-01" } } });
  expect(await ask(fresh)).toMatchObject({ code: "REQUIRED_FIELD_MISSING" });
});
