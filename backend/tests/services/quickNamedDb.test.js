/** 이름을 부른 1:1 메시지: 받는 사람이 누구인지 코드가 먼저 찾아, 학부모 계정이면 바로 답하고 아니면 이름을 모델에 알린다(#4107). */
import mongoose from "mongoose";
import { EVAL_ACADEMY, startEvalMongo, stopEvalMongo } from "../../src/alter/eval/mongo.js";
import { Registration, User } from "../../src/models/index.js";
import { findQuick, makeQuickCard } from "../../src/alter/runners/chat/quickDelegate.js";

const season = new mongoose.Types.ObjectId();
let sender;
beforeAll(async () => {
  await startEvalMongo();
  const join = async (userId, userName, role) => {
    const user = (await User(EVAL_ACADEMY).create({ userId, userName, auth: "member" })).toObject();
    await Registration(EVAL_ACADEMY).create({ season, user: user._id, userId, userName, role });
    return user;
  };
  sender = await join("qnTeach", "보내는교사", "teacher");
  await join("qnStu", "학부모회장김하나", "student");
  await join("qnParent", "시험학부모", "parent");
}, 120000);
afterAll(stopEvalMongo);

const ask = async (message) => {
  const seen = [];
  const prepared = { input: { message, history: [] }, ctx: { academyId: EVAL_ACADEMY, user: sender, seasonId: String(season), timeZone: "Asia/Seoul", pageContext: { pageType: "calendar" } } };
  const complete = async (req) => (seen.push(req.messages[0].content), { text: "<<<PASS>>>" });
  return { out: await makeQuickCard({ prepared, quick: findQuick({ prepared }), complete }), seen };
};

test("학부모 계정이면 모델을 부르지 않고 받을 수 없는 까닭을 답한다", async () => {
  const { out, seen } = await ask("시험학부모에게 1:1 메시지로 「겨울 방학 중에는 학교 건물에 들어올 수 없습니다.」라고 보내 줘.");
  expect(out.text).toContain("「시험학부모」는 학부모 계정이라 1:1 메시지를 받을 수 없습니다.");
  expect(seen).toHaveLength(0);
});

test("등록된 사람이면 이름을 모델에 알려 무리로 읽지 않게 한다", async () => {
  const { seen } = await ask("학부모회장김하나에게 1:1 메시지로 「내일 봐요.」라고 보내 줘.");
  expect(seen[0]).toMatch(/<people[^>]*>[^<]*학부모회장김하나/);
});
