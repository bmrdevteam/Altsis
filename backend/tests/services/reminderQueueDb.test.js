/**
 * 시각을 고친 알림이 새 시각에 한 번 울리는지, 큐(가짜 Redis)와 스케줄러를 이어서 본다.
 * 가짜 Redis는 진짜처럼 명령을 보낸 차례대로 처리하고 답은 나중에 준다.
 */
import mongoose from "mongoose";
import { CalendarEvent, NotificationSetting, Reminder, User } from "../../src/models/index.js";
import { EVAL_ACADEMY, startEvalMongo, stopEvalMongo } from "../../src/alter/eval/mongo.js";
import {
  completePersonalReminder,
  deletePersonalReminder,
  reopenPersonalReminder,
  updatePersonalReminder,
} from "../../src/services/personalReminders.js";
import { refreshDefaultReminders, registerEventReminder, registerStandaloneReminder, removeEventReminder } from "../../src/services/schedulerQueue.js";
import { processReminders } from "../../src/services/scheduler.js";

const mockQueue = new Map();
const mockKeys = new Map();
const mockSent = [];
const mockTexts = [];
jest.mock("../../src/_database/redis/index.js", () => {
  const later = (value) => new Promise((done) => setTimeout(() => done(value), 1));
  const setOf = (key) => mockKeys.get(key) || mockKeys.set(key, new Set()).get(key);
  return {
    isConnected: true,
    client: {
      v4: {
        zAdd: (_key, { score, value }) => (mockQueue.set(value, score), later(1)),
        zRem: (_key, value) => later(Number(mockQueue.delete(value))),
        zRangeByScoreWithScores: (_key, min, max) =>
          later([...mockQueue].filter(([, score]) => score >= min && score <= max).map(([value, score]) => ({ value, score }))),
        sAdd: (key, value) => (setOf(key).add(value), later(1)),
        sMembers: (key) => later([...setOf(key)]),
        expire: () => later(1),
        del: (key) => later(Number(mockKeys.delete(key))),
        set: (key, value) => {
          if (mockKeys.has(key)) return later(null);
          mockKeys.set(key, value);
          return later("OK");
        },
      },
    },
  };
});
jest.mock("../../src/services/notifications.js", () => ({
  sendAutoNotification: async ({ relatedEntity, title }) => {
    mockSent.push(String(relatedEntity.id));
    mockTexts.push(JSON.stringify(title));
  },
}));

const academyId = EVAL_ACADEMY;
const MINUTE = 60 * 1000;
const settle = () => new Promise((done) => setTimeout(done, 30));
const inMinutes = (minutes) => new Date(Date.now() + minutes * MINUTE);
/** 큐에 든 시각들 */
const queued = () => [...mockQueue.values()];
/** 큐의 시각을 지금으로 당겨 울린다. */
const ring = async () => {
  for (const member of mockQueue.keys()) mockQueue.set(member, Date.now());
  await processReminders();
};

let user;
const newReminder = async (minutes = 60) => {
  const reminder = await Reminder(academyId).create({
    user: user._id, userId: user.userId, userName: user.userName, title: "약", reminderTime: inMinutes(minutes),
  });
  await registerStandaloneReminder(academyId, reminder);
  return reminder;
};
const move = async (reminder, reminderTime) => {
  await updatePersonalReminder({ academyId, user, id: reminder._id, patch: { reminderTime } });
  await settle();
};

beforeAll(async () => {
  await startEvalMongo();
  const { insertedId } = await User(academyId).collection.insertOne({ userId: "u1", userName: "김교사" });
  user = { _id: insertedId, userId: "u1", userName: "김교사" };
}, 60000);
beforeEach(() => {
  mockQueue.clear();
  mockKeys.clear();
  mockSent.length = 0;
  mockTexts.length = 0;
});
afterAll(stopEvalMongo);

test("시각을 고치면 큐에 새 시각 하나만 남는다", async () => {
  const reminder = await newReminder();
  const later = inMinutes(90);
  await move(reminder, later);
  expect(queued()).toEqual([later.getTime()]);
});

test("연달아 고치면 마지막 시각이 남는다", async () => {
  const reminder = await newReminder();
  const last = inMinutes(30);
  await updatePersonalReminder({ academyId, user, id: reminder._id, patch: { reminderTime: inMinutes(120) } });
  await move(reminder, last);
  expect(queued()).toEqual([last.getTime()]);
});

test("한 번 울린 리마인더도 시각을 고치면 다시 울린다", async () => {
  const reminder = await newReminder();
  await ring();
  expect(mockSent).toEqual([String(reminder._id)]);
  await ring();
  expect(mockSent).toHaveLength(1);
  await settle();
  await move(reminder, inMinutes(10));
  await ring();
  expect(mockSent).toHaveLength(2);
});

test("끝내거나 지우면 큐에서 빠지고, 끝낸 것을 바로 되돌리면 다시 든다", async () => {
  const reminder = await newReminder();
  await completePersonalReminder({ academyId, user, id: reminder._id });
  await settle();
  expect(queued()).toEqual([]);

  await reopenPersonalReminder({ academyId, user, id: reminder._id });
  await completePersonalReminder({ academyId, user, id: reminder._id });
  await reopenPersonalReminder({ academyId, user, id: reminder._id });
  await settle();
  expect(queued()).toHaveLength(1);

  await deletePersonalReminder({ academyId, user, id: reminder._id });
  await settle();
  expect(queued()).toEqual([]);
});

test("한 번 울린 일정 알림도 일정 시각을 고치면 다시 울린다", async () => {
  const event = await CalendarEvent(academyId).create({
    title: "상담", user: user._id, school: new mongoose.Types.ObjectId(), scope: "personal",
    start: inMinutes(60), end: inMinutes(90),
    reminder: { enabled: true, useDefault: false, minutesBefore: 10 },
  });
  await registerEventReminder(academyId, event);
  await ring();
  expect(mockSent).toEqual([String(event._id)]);

  await settle();
  event.start = inMinutes(120);
  event.end = inMinutes(150);
  await event.save();
  await removeEventReminder(academyId, String(event._id));
  await registerEventReminder(academyId, event);
  await ring();
  expect(mockSent).toHaveLength(2);
});

describe("「기본 설정」을 따르는 일정 리마인더", () => {
  const setDefault = (minutes) =>
    NotificationSetting(academyId).collection.updateOne(
      { user: user._id },
      { $set: { userId: user.userId, "settings.eventReminderDefault": minutes } },
      { upsert: true }
    );
  const eventIn = (minutes) =>
    CalendarEvent(academyId).create({
      title: "면담", user: user._id, school: new mongoose.Types.ObjectId(), scope: "personal",
      start: inMinutes(minutes), end: inMinutes(minutes + 30),
      reminder: { enabled: true, useDefault: true },
    });
  const beforeStart = (event, minutes) => event.start.getTime() - minutes * MINUTE;

  beforeEach(() => CalendarEvent(academyId).deleteMany({}));
  afterAll(() => NotificationSetting(academyId).deleteMany({}));

  test("부르는 쪽이 알려 주지 않아도 일정 주인이 정한 시간에 건다", async () => {
    await setDefault(60);
    const event = await eventIn(180);
    await registerEventReminder(academyId, event);
    expect(queued()).toEqual([beforeStart(event, 60)]);
  });

  test("기본 시간을 바꾸면 이미 건 것도 새 시간으로 옮긴다", async () => {
    await setDefault(15);
    const event = await eventIn(180);
    await registerEventReminder(academyId, event);
    await setDefault(30);
    await refreshDefaultReminders(academyId, user._id);
    expect(queued()).toEqual([beforeStart(event, 30)]);
  });

  test("알림 글은 설정값이 아니라 실제로 남은 시간을 적는다", async () => {
    await setDefault(15);
    await registerEventReminder(academyId, await eventIn(20));
    await setDefault(60);
    await ring(); // 시작 20분 전에 울린다
    expect(mockTexts).toHaveLength(1);
    expect(mockTexts[0]).toMatch(/20/);
    expect(mockTexts[0]).not.toMatch(/60/);
  });
});
