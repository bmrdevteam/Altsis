/** 알림 설정은 사람마다 하나다: 처음에 한꺼번에 여러 번 불러도 모두 같은 설정을 받는다(메모리 Mongo). */
jest.mock("p-queue", () => ({ __esModule: true, default: class { add(run) { return run(); } on() {} } }));

import mongoose from "mongoose";
import { NotificationSetting } from "../../src/models/index.js";
import { getOrCreateNotificationSetting } from "../../src/services/notifications.js";
import { EVAL_ACADEMY, startEvalMongo, stopEvalMongo } from "../../src/alter/eval/mongo.js";

beforeAll(async () => {
  await startEvalMongo();
  await NotificationSetting(EVAL_ACADEMY).init();
});
afterAll(stopEvalMongo);

test("처음에 동시에 불러도 실패하지 않고 하나만 만든다", async () => {
  const user = { _id: new mongoose.Types.ObjectId(), userId: "first", userName: "처음" };
  const got = await Promise.all(Array.from({ length: 5 }, () => getOrCreateNotificationSetting(EVAL_ACADEMY, user)));
  expect(new Set(got.map((one) => String(one._id))).size).toBe(1);
  expect(await NotificationSetting(EVAL_ACADEMY).countDocuments({ user: user._id })).toBe(1);
});
