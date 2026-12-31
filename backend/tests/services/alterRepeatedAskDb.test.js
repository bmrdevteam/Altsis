/** 답을 받지 못한 말을 같은 대화로 다시 보내면 내 말이 한 줄만 남는다(#746). 메모리 Mongo로 본다. */
import mongoose from "mongoose";
import { EVAL_ACADEMY, startEvalMongo, stopEvalMongo } from "../../src/alter/eval/mongo.js";
import { AlterConversation } from "../../src/models/AlterConversation.js";
import { AlterMessage } from "../../src/models/AlterMessage.js";
import { Season } from "../../src/models/index.js";
import { appendAlterTurn } from "../../src/services/alterConversations.js";

const oid = () => new mongoose.Types.ObjectId();
const user = oid();
const ASK = "첫 수업 활동 추천해 줘";
let seasonId;

beforeAll(async () => {
  await startEvalMongo();
  const season = { _id: oid(), school: oid(), year: "2026학년도", term: "2학기" };
  await Season(EVAL_ACADEMY).collection.insertOne(season);
  seasonId = String(season._id);
});
afterAll(stopEvalMongo);

const turn = (args) => appendAlterTurn({ academyId: EVAL_ACADEMY, userId: String(user), seasonId, assistantMessage: null, ...args });
const start = async (args = {}) => String((await turn({ userMessage: ASK, markWorking: true, ...args })).conversation._id);
const rows = (conversation) => AlterMessage(EVAL_ACADEMY).find({ conversation }).sort({ createdAt: 1, _id: 1 }).lean();
const count = async (id) => (await AlterConversation(EVAL_ACADEMY).findById(id).lean()).messageCount;

test("답 없이 끝난 말을 다시 보내면 그 줄을 이어 쓴다", async () => {
  const conversationId = await start();
  await turn({ conversationId, userMessage: ASK, skill: "agent", markWorking: true });
  await turn({ conversationId, userMessage: null, assistantMessage: "답이에요." });
  expect((await rows(conversationId)).map((row) => [row.role, row.content, row.skill])).toEqual([["user", ASK, "agent"], ["assistant", "답이에요.", "chat"]]);
  expect(await count(conversationId)).toBe(2);
});

test("답을 받은 뒤에 같은 말을 또 하면 새 줄이다", async () => {
  const conversationId = await start();
  await turn({ conversationId, userMessage: null, assistantMessage: "답이에요." });
  await turn({ conversationId, userMessage: ASK });
  expect(await rows(conversationId)).toHaveLength(3);
  expect(await count(conversationId)).toBe(3);
});

test("다른 말이나 파일이 다른 말은 새 줄이다", async () => {
  const conversationId = await start({ attachments: [{ kind: "text", name: "명단.txt" }] });
  await turn({ conversationId, userMessage: ASK });
  await turn({ conversationId, userMessage: "두 번째 수업 활동도" });
  expect(await rows(conversationId)).toHaveLength(3);
});
