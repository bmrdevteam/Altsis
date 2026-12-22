/**
 * 자료 모아보기(#2386): 자료 탭을 열 때마다 도는 조회가 해당 없는 문서를 열어 보지 않아야 한다.
 *  - 내 Alter 초안: 초안 없는 메시지가 대부분이고 문서가 커서, 하나씩 열면 전체 범위 목록이 응답하지 못한다.
 *  - 글 첨부: 첨부 없는 글(본문이 큰 문서)까지 훑으면 글이 많은 보드에서 느려진다.
 */
import mongoose from "mongoose";
import { AlterConversation, AlterMessage, Post, School } from "../../src/models/index.js";
import { loadAlterResults } from "../../src/services/materialSources.js";
import { EVAL_ACADEMY, startEvalMongo, stopEvalMongo } from "../../src/alter/eval/mongo.js";

const academyId = EVAL_ACADEMY;
const oid = () => new mongoose.Types.ObjectId();
const me = { _id: oid(), userId: "teacher1", userName: "조은길", academyId };

beforeAll(startEvalMongo);
afterAll(stopEvalMongo);

test("reading my drafts examines only messages that carry a draft", async () => {
  await Promise.all([AlterConversation, AlterMessage, School].map((Model) => Model(academyId).deleteMany({})));
  await AlterMessage(academyId).syncIndexes();
  const school = { _id: oid() };
  const conversations = Array.from({ length: 20 }, () => ({ _id: oid(), user: me._id, school: school._id, title: "대화" }));
  await AlterConversation(academyId).collection.insertMany(conversations);
  const messages = [];
  conversations.forEach((conversation, c) => {
    for (let n = 0; n < 30; n += 1) {
      const withDraft = c < 3 && n === 0;
      messages.push({
        conversation: conversation._id,
        role: n % 2 ? "assistant" : "user",
        content: "x".repeat(200),
        draft: withDraft ? { title: `초안 ${c}` } : null,
        ...(withDraft ? { role: "assistant" } : {}),
        isDeleted: false,
        createdAt: new Date(Date.UTC(2026, 11, 1, 0, c, n)),
      });
    }
  });
  await AlterMessage(academyId).collection.insertMany(messages);

  const result = await loadAlterResults({ academyId, user: me, school, before: null, pattern: null, limit: 30 });
  expect(result.items.map((item) => item.name).sort()).toEqual(["초안 0", "초안 1", "초안 2"]);

  const plan = await AlterMessage(academyId)
    .find({
      conversation: { $in: conversations.map((conversation) => conversation._id) },
      role: "assistant",
      isDeleted: { $ne: true },
      draft: { $type: "object" },
    })
    .sort({ createdAt: -1 })
    .limit(31)
    .explain("executionStats");
  expect(JSON.stringify(plan.queryPlanner.winningPlan)).toContain("draft_by_conversation");
  expect(plan.executionStats.totalDocsExamined).toBe(3);
});

test("reading post files examines only posts that carry a file", async () => {
  await Post(academyId).deleteMany({});
  await Post(academyId).syncIndexes();
  const board = oid();
  const posts = Array.from({ length: 200 }, (_, n) => ({
    board,
    isActive: true,
    title: `글 ${n}`,
    content: "x".repeat(500),
    attachments:
      n % 50 === 0
        ? [{ type: "file", fileName: `첨부 ${n}.pdf`, key: `k/posts/${n}.pdf` }]
        : n % 50 === 1
          ? [{ type: "link", url: "https://example.com" }]
          : [],
    createdAt: new Date(Date.UTC(2026, 11, 1, 0, n)),
  }));
  await Post(academyId).collection.insertMany(posts);

  const plan = await Post(academyId)
    .find({ board: { $in: [board] }, isActive: true, "attachments.key": { $type: "string" } })
    .sort({ createdAt: -1 })
    .limit(31)
    .explain("executionStats");
  expect(JSON.stringify(plan.queryPlanner.winningPlan)).toContain("attached_by_board");
  expect(plan.executionStats.totalDocsExamined).toBe(4);
  expect(plan.executionStats.nReturned).toBe(4);
});
