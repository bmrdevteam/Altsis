/** 앞 발표·시트·홈페이지 초안을 대화에서 읽는다(carriedSources). 메모리 Mongo로 본다. */
jest.mock("../../src/_s3/fileBucket.js", () => require("../helpers/driveWorld.js").mockBucket());
jest.mock("../../src/_database/redis/index.js", () => require("../helpers/driveWorld.js").mockRedis());

import mongoose from "mongoose";
import { EVAL_ACADEMY, startEvalMongo, stopEvalMongo } from "../../src/alter/eval/mongo.js";
import { AlterConversation } from "../../src/models/AlterConversation.js";
import { AlterMessage } from "../../src/models/AlterMessage.js";
import { carriedSources } from "../../src/services/alterCarriedAttachments.js";

const oid = () => new mongoose.Types.ObjectId();
const deck = (title) => ({ kind: "deck", title, pages: [{ title, layout: "cover" }] });

beforeAll(startEvalMongo);
afterAll(stopEvalMongo);

test("종류마다 마지막 초안을 읽고, 남의 대화나 초안이 없는 대화에서는 읽지 않는다", async () => {
  const user = oid();
  const talk = await AlterConversation(EVAL_ACADEMY).create({ user, season: oid(), title: "텃밭" });
  const drafts = [
    { ...deck("첫 판"), earlier: [{ kind: "sheet", fresh: true, title: "장부", ops: [{ op: "sheet", name: "4월" }] }] },
    deck("둘째 판"),
    { kind: "document", title: "안내문", content: "글" },
  ];
  for (const [at, draft] of drafts.entries()) {
    await AlterMessage(EVAL_ACADEMY).create({ conversation: talk._id, role: "assistant", content: "답", draft, createdAt: new Date(Date.UTC(2026, 0, 1, at)) });
  }
  const read = (userId, conversationId) => carriedSources({ academyId: EVAL_ACADEMY, userId, conversationId: String(conversationId) });
  const found = await read(user, talk._id);
  expect(found.deck).toMatchObject({ title: "둘째 판", pages: [{ layout: "cover" }] });
  expect(found.sheet.title).toBe("장부");
  expect(await read(oid(), talk._id)).toBeNull();
  const empty = await AlterConversation(EVAL_ACADEMY).create({ user, season: oid(), title: "빈 대화" });
  expect(await read(user, empty._id)).toBeNull();
});
