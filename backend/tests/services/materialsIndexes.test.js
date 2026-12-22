/**
 * 자료 모아보기(#2386): 자료 탭을 열 때마다 도는 조회가 해당 없는 문서를 열어 보지 않아야 한다.
 *  - 글 첨부: 첨부 없는 글(본문이 큰 문서)까지 훑으면 글이 많은 보드에서 느려진다.
 */
import mongoose from "mongoose";
import { Post } from "../../src/models/index.js";
import { EVAL_ACADEMY, startEvalMongo, stopEvalMongo } from "../../src/alter/eval/mongo.js";

const academyId = EVAL_ACADEMY;
const oid = () => new mongoose.Types.ObjectId();
const me = { _id: oid(), userId: "teacher1", userName: "조은길", academyId };

beforeAll(startEvalMongo);
afterAll(stopEvalMongo);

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
