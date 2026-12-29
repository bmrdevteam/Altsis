/** 잠금화면 알림은 기기마다 따로다: 한 기기에서 꺼도 다른 기기의 등록은 남는다. */
import mongoose from "mongoose";
import { startEvalMongo, stopEvalMongo, EVAL_ACADEMY } from "../../src/alter/eval/mongo.js";
import { NotificationSetting, PushSubscription } from "../../src/models/index.js";
import { isPushDeviceOn, removePushSubscription, upsertPushSubscription } from "../../src/services/pushDevices.js";

const PHONE = "https://push.example/phone";
const LAPTOP = "https://push.example/laptop";
const user = { _id: new mongoose.Types.ObjectId(), userId: "sample-teacher-01" };
const keys = { p256dh: "p", auth: "a" };
const accountOn = async () => (await NotificationSetting(EVAL_ACADEMY).findOne({ user: user._id }).lean()).settings.webPushEnabled;

beforeAll(startEvalMongo);
afterAll(stopEvalMongo);

test("한 기기를 끄면 그 기기만 꺼지고, 마지막 기기를 끄면 계정 설정도 꺼진다", async () => {
  await NotificationSetting(EVAL_ACADEMY).create({ user: user._id, userId: user.userId, userName: "김하늘", settings: { webPushEnabled: true } });
  await upsertPushSubscription(EVAL_ACADEMY, user, { endpoint: PHONE, keys });
  await upsertPushSubscription(EVAL_ACADEMY, user, { endpoint: LAPTOP, keys });

  await removePushSubscription(EVAL_ACADEMY, user, LAPTOP);
  expect(await isPushDeviceOn(EVAL_ACADEMY, user, PHONE)).toBe(true);
  expect(await isPushDeviceOn(EVAL_ACADEMY, user, LAPTOP)).toBe(false);
  expect(await accountOn()).toBe(true);

  // 등록한 적 없는 기기에서 꺼도 다른 기기는 그대로다.
  await removePushSubscription(EVAL_ACADEMY, user, "https://push.example/unknown");
  expect(await PushSubscription(EVAL_ACADEMY).countDocuments({ user: user._id })).toBe(1);

  await removePushSubscription(EVAL_ACADEMY, user, PHONE);
  expect(await accountOn()).toBe(false);
});
