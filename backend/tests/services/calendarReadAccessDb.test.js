/**
 * 일정과 캘린더를 누가 어디까지 읽는지 메모리 Mongo로 본다. 화면이 부르는 컨트롤러를 그대로 부른다.
 * 요청 꼴(scope × user)마다 다른 사람의 개인 일정이 섞이지 않는지가 핵심이다.
 */
import mongoose from "mongoose";
import { find as findEvents } from "../../src/controllers/calendarEvents.js";
import { findUpcoming } from "../../src/controllers/reminders.js";
import { find as findCalendars, remove as removeCalendar } from "../../src/controllers/userCalendars.js";
import { CalendarEvent, Registration, UserCalendar } from "../../src/models/index.js";
import { EVAL_ACADEMY, startEvalMongo, stopEvalMongo } from "../../src/alter/eval/mongo.js";

jest.mock("../../src/services/schedulerQueue.js", () => ({}));

const academyId = EVAL_ACADEMY;
const oid = () => new mongoose.Types.ObjectId();
const school = oid();
const person = (extra = {}) => ({ _id: oid(), academyId, auth: "member", schools: [], ...extra });
const me = person();
const friend = person();
const stranger = person();
const parent = person({ isParent: true });
const manager = person({ auth: "manager", schools: [{ school, schoolAuth: "manager" }] });

const RANGE = { startDate: "2026-12-01T00:00:00.000Z", endDate: "2026-12-31T00:00:00.000Z" };

const call = async (controller, user, query, params = {}) => {
  const out = {};
  const res = {
    status: (code) => ((out.status = code), res),
    send: (body) => ((out.body = body), res),
  };
  await controller({ user, query, params }, res);
  return out;
};
const titles = async (user, query = {}) => {
  const { status, body } = await call(findEvents, user, { ...RANGE, ...query });
  expect(status).toBe(200);
  return body.calendarEvents.map((event) => event.title).sort();
};

beforeAll(async () => {
  await startEvalMongo();
  const [hidden, open] = await UserCalendar(academyId).create([
    { user: friend._id, name: "나만", isPrivate: true },
    { user: friend._id, name: "공개", isPrivate: false },
  ]);
  const event = (owner, title, extra = {}) => ({
    title,
    user: owner._id,
    school,
    scope: "personal",
    start: new Date("2026-12-10T01:00:00.000Z"),
    end: new Date("2026-12-10T02:00:00.000Z"),
    ...extra,
  });
  await CalendarEvent(academyId).create([
    event(me, "내 일정"),
    event(me, "내 메모", { sourceType: "memo", sourceId: "memo_1" }),
    event(friend, "친구 일정"),
    event(friend, "친구 공개 캘린더", { calendarId: open._id }),
    event(friend, "친구 비공개", { calendarId: hidden._id }),
    event(friend, "친구 비공개 반복", {
      calendarId: hidden._id,
      recurrence: { type: "weekly", endDate: new Date("2026-12-12T00:00:00.000Z") },
    }),
    event(friend, "친구 메모", { sourceType: "memo", sourceId: "memo_2" }),
    event(stranger, "모르는 사람 일정"),
    event(manager, "학교 행사", { scope: "school" }),
  ]);
  await Registration(academyId).collection.insertOne({
    user: friend._id,
    role: "student",
    parents: [{ user: parent._id }],
  });
}, 60000);

afterAll(stopEvalMongo);

const MINE = ["내 메모", "내 일정"];
const FRIENDS = ["친구 공개 캘린더", "친구 일정"];
const withSchool = (list) => [...list, "학교 행사"].sort();

test("내 일정은 비공개·메모까지 전부 보인다", async () => {
  expect(await titles(me)).toEqual(withSchool(MINE));
  expect(await titles(me, { scope: "personal" })).toEqual(MINE);
  expect(await titles(me, { scope: "personal", user: String(me._id) })).toEqual(MINE);
  expect(await titles(friend, { scope: "personal" })).toHaveLength(5);
});

test("다른 사람을 골라도 그 사람 것만, 비공개 캘린더와 메모를 빼고 보인다", async () => {
  const user = String(friend._id);
  for (const viewer of [me, manager]) {
    expect(await titles(viewer, { user })).toEqual(withSchool(FRIENDS));
    expect(await titles(viewer, { scope: "personal", user })).toEqual(FRIENDS);
  }
});

test("학교 일정만 달라고 하면 개인 일정은 나오지 않는다", async () => {
  expect(await titles(me, { scope: "school" })).toEqual(["학교 행사"]);
  expect(await titles(me, { scope: "school", user: String(friend._id) })).toEqual(["학교 행사"]);
});

test("없는 사람을 고르면 개인 일정이 비어 있다", async () => {
  expect(await titles(me, { scope: "personal", user: String(oid()) })).toEqual([]);
});

test("사용자나 범위의 모양이 틀리면 읽지 않고 거절한다", async () => {
  const wrong = [
    { user: "x" },
    { user: "000000000000" },
    { user: [String(me._id), String(friend._id)] },
    { scope: "all" },
    { scope: ["personal"] },
  ];
  for (const query of wrong) {
    const { status, body } = await call(findEvents, me, { ...RANGE, ...query });
    expect(status).toBe(400);
    expect(body.calendarEvents).toBeUndefined();
  }
});

test("학부모는 자기 것과 자녀 것만 본다", async () => {
  const child = String(friend._id);
  expect(await titles(parent, { user: child })).toEqual(withSchool(FRIENDS));
  expect(await titles(parent, { scope: "personal", user: child })).toEqual(FRIENDS);
  expect(await titles(parent, { scope: "personal" })).toEqual([]);
  for (const scope of [undefined, "personal"]) {
    const { status } = await call(findEvents, parent, { ...RANGE, scope, user: String(stranger._id) });
    expect(status).toBe(403);
  }
});

test("캘린더 목록도 같은 판정을 쓴다", async () => {
  const names = async (user, query) => (await call(findCalendars, user, query)).body.userCalendars.map((one) => one.name).sort();
  const user = String(friend._id);
  expect(await names(friend, {})).toEqual(["공개", "나만"]);
  expect(await names(me, { user })).toEqual(["공개"]);
  expect(await names(parent, { user })).toEqual(["공개"]);
  expect((await call(findCalendars, parent, { user: String(stranger._id) })).status).toBe(403);
  expect((await call(findCalendars, me, { user: "x" })).status).toBe(400);
});

describe("사용자 캘린더를 지우면", () => {
  const owner = person();
  const user = String(owner._id);
  const calendarWithEvent = async (name, isPrivate) => {
    const calendar = await UserCalendar(academyId).create({ user: owner._id, name, isPrivate });
    await CalendarEvent(academyId).create({
      title: name,
      user: owner._id,
      school,
      scope: "personal",
      calendarId: calendar._id,
      start: new Date("2026-12-10T01:00:00.000Z"),
      end: new Date("2026-12-10T02:00:00.000Z"),
    });
    return calendar;
  };

  test("「본인만 보기」 캘린더의 일정은 계속 본인만 보고, 공개 캘린더의 일정은 계속 보인다", async () => {
    const calendars = [await calendarWithEvent("상담", true), await calendarWithEvent("동아리", false)];
    expect(await titles(me, { scope: "personal", user })).toEqual(["동아리"]);
    for (const { _id } of calendars) {
      expect((await call(removeCalendar, owner, {}, { _id })).status).toBe(200);
    }
    expect(await titles(owner, { scope: "personal" })).toEqual(["동아리", "상담"]);
    expect(await titles(me, { scope: "personal", user })).toEqual(["동아리"]);
  });
});

test("지금 학교를 골라도 학교를 적지 않은 활동 마감은 나온다", async () => {
  const member = person();
  const at = new Date("2026-12-10T01:00:00.000Z");
  const saved = { user: member._id, scope: "personal", start: at, end: at };
  await CalendarEvent(academyId).create([
    { ...saved, title: "예전 마감", sourceType: "altForm", sourceId: "altForm-1-1", isAllDay: true },
    { ...saved, title: "다른 학교 마감", school: oid(), sourceType: "altForm", sourceId: "altForm-2-1", isAllDay: true },
    { ...saved, title: "다른 학교 일정", school: oid() },
  ]);
  expect(await titles(member, { scope: "personal", school: String(school) })).toEqual(["예전 마감"]);
});

test("일정 알림은 내가 속한 학교의 학교 일정과 내 일정만 나온다", async () => {
  const mine = oid();
  const member = person({ schools: [{ school: mine, schoolAuth: "member" }] });
  const at = new Date(Date.now() + 2 * 60 * 60 * 1000);
  const saved = { scope: "school", user: oid(), start: at, end: at, reminder: { enabled: true, minutesBefore: 10, useDefault: false } };
  const daily = { recurrence: { type: "daily" } };
  await CalendarEvent(academyId).create([
    { ...saved, title: "우리 학교", school: mine },
    { ...saved, title: "우리 학교 반복", school: mine, ...daily },
    { ...saved, title: "다른 학교", school: oid() },
    { ...saved, title: "다른 학교 반복", school: oid(), ...daily },
    { ...saved, title: "내 일정 알림", scope: "personal", user: member._id, school: mine },
  ]);
  const { body } = await call(findUpcoming, member, {});
  expect([...new Set(body.reminders.map(({ data }) => data.title))].sort()).toEqual(["내 일정 알림", "우리 학교", "우리 학교 반복"]);
});
