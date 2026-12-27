/** 지운 Alter 대화를 30일 뒤 실제로 지운다. 메모리 Mongo와 가짜 S3로 본다. */
jest.mock("../../src/_s3/fileBucket.js", () => require("../helpers/driveWorld.js").mockBucket());
jest.mock("../../src/_database/redis/index.js", () => require("../helpers/driveWorld.js").mockRedis());
jest.mock("../../src/models/Academy.js", () => require("../helpers/driveWorld.js").mockAcademy());

import mongoose from "mongoose";
import { academy, s3 } from "../helpers/driveWorld.js";
import { EVAL_ACADEMY, startEvalMongo, stopEvalMongo } from "../../src/alter/eval/mongo.js";
import { AIChatMessage } from "../../src/models/AIChatMessage.js";
import { AlterConfirmation } from "../../src/models/AlterConfirmation.js";
import { AlterConversation } from "../../src/models/AlterConversation.js";
import { AlterMessage } from "../../src/models/AlterMessage.js";
import { purgeDeletedConversations } from "../../src/services/alterConversationPurge.js";
import { DELETED_CONVERSATION_DAYS } from "../../src/services/alterConversationTrash.js";
import { bulkDeleteAlterConversations, deleteAlterConversation } from "../../src/services/alterConversations.js";

const HOME = EVAL_ACADEMY;
const oid = () => new mongoose.Types.ObjectId();
const later = (days) => new Date(Date.now() + days * 24 * 60 * 60 * 1000);
const due = later(DELETED_CONVERSATION_DAYS + 1);
const user = oid();
const models = [AIChatMessage, AlterConfirmation, AlterConversation, AlterMessage];
const count = (model, filter = {}) => model(HOME).countDocuments(filter);

const file = (name, text = "12345") => {
  const key = `${HOME}/alter/${name}`;
  s3.files.set(key, text);
  return key;
};
const converse = async ({ owner = user, keys = [], card } = {}) => {
  const conversation = await AlterConversation(HOME).create({ user: owner, season: oid(), title: "가학생 상담" });
  await AlterMessage(HOME).create({
    conversation: conversation._id,
    role: "user",
    content: "가학생 상담 기록",
    attachments: keys.map((key) => ({ kind: "image", name: "사진", key })),
  });
  await AlterMessage(HOME).create({ conversation: conversation._id, role: "assistant", content: "답", ...(card ? { confirmation: { id: card } } : {}) });
  return conversation;
};
const remove = (conversation) => deleteAlterConversation({ academyId: HOME, userId: user, conversationId: String(conversation._id) });

beforeAll(startEvalMongo);
afterAll(stopEvalMongo);
beforeEach(async () => {
  for (const model of models) await model(HOME).deleteMany({});
  s3.files.clear();
  s3.fail = null;
  academy.doc = { plans: { shift: { usedBytes: 100 } } };
});

describe("지운 Alter 대화 정리", () => {
  test("기간 안에는 남기고, 지나면 메시지·첨부·확인 카드까지 지우며 용량을 돌려준다", async () => {
    const key = file("season/a.png");
    const conversation = await converse({ keys: [key], card: "card-1" });
    // 첫 턴의 카드는 conversationId가 비어 있고, 뒤 턴의 카드는 적혀 있다.
    await AlterConfirmation(HOME).create({ confirmationId: "card-1", user, request: "가학생 상담" });
    await AlterConfirmation(HOME).create({ confirmationId: "card-2", user, request: "가학생 상담", conversationId: String(conversation._id) });
    await AlterConfirmation(HOME).create({ confirmationId: "card-3", user, request: "다른 일" });
    await remove(conversation);

    expect(await purgeDeletedConversations(HOME, later(DELETED_CONVERSATION_DAYS - 1))).toBe(0);
    expect([await count(AlterMessage), s3.files.size]).toEqual([2, 1]);

    expect(await purgeDeletedConversations(HOME, due)).toBe(1);
    expect([await count(AlterConversation), await count(AlterMessage), s3.files.size]).toEqual([0, 0, 0]);
    expect((await AlterConfirmation(HOME).find({}).lean()).map((row) => row.confirmationId)).toEqual(["card-3"]);
    expect(academy.doc.plans.shift.usedBytes).toBe(95);
  });

  test("지우지 않은 대화와, 지울 시각이 없는 옛 삭제 대화는 건드리지 않는다", async () => {
    await converse();
    const old = await converse();
    await AlterConversation(HOME).updateOne({ _id: old._id }, { $set: { isDeleted: true } });
    expect(await purgeDeletedConversations(HOME, later(3650))).toBe(0);
    expect([await count(AlterConversation), await count(AlterMessage)]).toEqual([2, 4]);
  });

  test("한꺼번에 지운 대화도 기한이 붙는다", async () => {
    const rows = [await converse(), await converse()];
    await bulkDeleteAlterConversations({ academyId: HOME, userId: user, conversationIds: rows.map((row) => String(row._id)) });
    expect(await purgeDeletedConversations(HOME, due)).toBe(2);
    expect(await count(AlterMessage)).toBe(0);
  });

  test("다른 대화나 활동 챗봇이 쓰는 파일, 이 대화의 것이 아닌 자리의 파일은 남긴다", async () => {
    const shared = file("season/shared.png");
    const form = file("season/form.png");
    const others = file(`generated/${oid()}/other.png`);
    const mine = file(`generated/${user}/mine.png`);
    s3.files.set(`${HOME}/drive/x.png`, "x");
    await converse({ keys: [shared] });
    await AIChatMessage(HOME).create({ session: oid(), board: oid(), senderType: "student", senderName: "학생", content: "글", attachments: [{ kind: "image", name: "사진", key: form }] });
    await remove(await converse({ keys: [shared, form, others, mine, `${HOME}/drive/x.png`] }));
    expect(await purgeDeletedConversations(HOME, due)).toBe(1);
    expect([...s3.files.keys()].sort()).toEqual([shared, form, others, `${HOME}/drive/x.png`].sort());
  });

  test("파일을 지우지 못하면 대화를 남기고, 다음에 이어서 지운다", async () => {
    await remove(await converse({ keys: [file("season/a.png")] }));
    await remove(await converse());
    s3.fail = "delete";
    expect(await purgeDeletedConversations(HOME, due)).toBe(1);
    expect([await count(AlterConversation), await count(AlterMessage)]).toEqual([1, 2]);
    s3.fail = null;
    expect(await purgeDeletedConversations(HOME, due)).toBe(1);
    expect([await count(AlterConversation), s3.files.size]).toEqual([0, 0]);
  });
});
