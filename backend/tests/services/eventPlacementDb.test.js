/**
 * 일정을 고칠 때 고른 캘린더로 실제로 옮겨지는지 메모리 Mongo로 본다. 화면이 부르는 컨트롤러를 그대로 부른다.
 * 학교 일정과 개인 일정 사이를 옮길 때 권한과 보이는 범위가 함께 바뀌는지가 핵심이다.
 */
import mongoose from "mongoose";
import { create, update } from "../../src/controllers/calendarEvents.js";
import { CalendarEvent, UserCalendar } from "../../src/models/index.js";
import { EVAL_ACADEMY, startEvalMongo, stopEvalMongo } from "../../src/alter/eval/mongo.js";

jest.mock("../../src/services/schedulerQueue.js", () => ({
  registerEventNotification: async () => {},
  removeEventNotification: async () => {},
  registerEventReminder: async () => {},
  removeEventReminder: async () => {},
}));

const academyId = EVAL_ACADEMY;
const oid = () => new mongoose.Types.ObjectId();
const school = oid();
const managerOf = () => ({ _id: oid(), academyId, auth: "manager", schools: [{ school, schoolAuth: "manager" }] });
const member = { _id: oid(), academyId, auth: "member", schools: [] };
const manager = managerOf();
const otherManager = managerOf();

const calendars = {};
const newEvent = (owner, extra = {}) =>
  CalendarEvent(academyId).create({
    title: "회의",
    user: owner._id,
    school,
    scope: "personal",
    start: new Date("2026-12-07T01:00:00.000Z"),
    end: new Date("2026-12-07T02:00:00.000Z"),
    ...extra,
  });
const save = async (user, event, body) => {
  const out = {};
  const res = {
    status: (code) => ((out.status = code), res),
    send: (sent) => ((out.body = sent), res),
  };
  await update({ user, params: { _id: event._id }, body }, res);
  return { ...out, saved: await CalendarEvent(academyId).findById(event._id).lean() };
};

beforeAll(async () => {
  await startEvalMongo();
  const [club, secret, sports] = await UserCalendar(academyId).create([
    { user: member._id, name: "동아리", scope: "personal" },
    { user: member._id, name: "상담", scope: "personal", isPrivate: true },
    { user: manager._id, name: "체육", scope: "school", school },
  ]);
  Object.assign(calendars, { club, secret, sports });
}, 60000);
afterAll(stopEvalMongo);

test("만든 캘린더로 옮기고, 기본 캘린더로 되돌린다", async () => {
  const event = await newEvent(member);
  const moved = await save(member, event, { scope: "personal", calendarId: String(calendars.club._id) });
  expect(moved.status).toBe(200);
  expect(String(moved.saved.calendarId)).toBe(String(calendars.club._id));
  const back = await save(member, event, { scope: "personal", calendarId: null });
  expect(back.saved.calendarId).toBeUndefined();
});

test("학교 관리자는 개인 일정을 학교 일정으로 옮기고, 되돌리면 옮긴 사람의 개인 일정이 된다", async () => {
  const event = await newEvent(manager);
  expect((await save(manager, event, { scope: "school", calendarId: null })).saved.scope).toBe("school");

  const back = await save(otherManager, event, { scope: "personal", calendarId: null });
  expect(back.saved).toMatchObject({ scope: "personal", notifySchool: false });
  expect(String(back.saved.user)).toBe(String(otherManager._id));
});

test("학교 캘린더를 고르면 scope를 잘못 보내도 학교 일정이 된다", async () => {
  const { saved } = await save(manager, await newEvent(manager), { scope: "personal", calendarId: String(calendars.sports._id) });
  expect(saved.scope).toBe("school");
});

test("관리자가 아니면 학교 일정으로 옮길 수 없고, 아무것도 바뀌지 않는다", async () => {
  for (const body of [{ scope: "school" }, { scope: "school", calendarId: null }, { calendarId: String(calendars.sports._id) }]) {
    const { status, saved } = await save(member, await newEvent(member), { ...body, title: "바뀐 제목" });
    expect(status).toBe(403);
    expect(saved).toMatchObject({ scope: "personal", title: "회의" });
  }
});

test("남의 캘린더, 없는 캘린더, 모르는 값은 거절한다", async () => {
  const event = await newEvent(manager);
  expect((await save(manager, event, { calendarId: String(calendars.club._id) })).status).toBe(403);
  expect((await save(manager, event, { calendarId: String(oid()) })).status).toBe(404);
  expect((await save(manager, event, { calendarId: "x" })).status).toBe(400);
  expect((await save(manager, event, { scope: "all" })).status).toBe(400);
});

test("지운 캘린더에 있던 일정도 제목을 고칠 수 있고, 캘린더 표시는 남는다", async () => {
  const gone = oid();
  const event = await newEvent(member, { calendarId: gone });
  const { status, saved } = await save(member, event, { title: "고친 상담", scope: "personal", calendarId: String(gone) });
  expect(status).toBe(200);
  expect(saved.title).toBe("고친 상담");
  expect(String(saved.calendarId)).toBe(String(gone));
});

test("캘린더를 보내지 않으면 지금 자리에 둔다", async () => {
  const event = await newEvent(member, { calendarId: calendars.secret._id });
  const { saved } = await save(member, event, { title: "제목만" });
  expect(saved).toMatchObject({ title: "제목만", scope: "personal" });
  expect(String(saved.calendarId)).toBe(String(calendars.secret._id));
});

test("수업에서 온 일정은 학교 일정으로 옮기지 않는다", async () => {
  const event = await newEvent(manager, { sourceType: "syllabus", sourceId: "syllabus_1_0" });
  expect((await save(manager, event, { scope: "school", calendarId: null })).status).toBe(400);
});

test("반복 일정의 한 회차만 옮기면 나머지 회차는 그대로다", async () => {
  const event = await newEvent(member, { recurrence: { type: "weekly", days: [1] } });
  const { status, body, saved } = await save(member, event, {
    applyTo: "this",
    occurrence: "2026-12-14",
    scope: "personal",
    calendarId: String(calendars.secret._id),
  });
  expect(status).toBe(200);
  expect(String(body.calendarEvent.calendarId)).toBe(String(calendars.secret._id));
  expect(saved.calendarId).toBeUndefined();
  expect(saved.recurrence.exdates).toEqual(["2026-12-14"]);
});

test("한 회차만 고쳐도 시작 알림과 학교 전체 알림이 저장되고, 보내지 않으면 반복에서 물려받는다", async () => {
  const event = await newEvent(manager, {
    scope: "school",
    recurrence: { type: "weekly", days: [1] },
    scheduleStart: { enabled: true },
    notifySchool: true,
  });
  const once = { applyTo: "this", scope: "school" };
  const kept = await save(manager, event, { ...once, occurrence: "2026-12-14" });
  expect(kept.body.calendarEvent).toMatchObject({ scheduleStart: { enabled: true }, notifySchool: true });
  const off = await save(manager, event, { ...once, occurrence: "2026-12-21", scheduleStart: { enabled: false }, notifySchool: false });
  expect(off.body.calendarEvent).toMatchObject({ scheduleStart: { enabled: false }, notifySchool: false });
  expect(off.saved).toMatchObject({ scheduleStart: { enabled: true }, notifySchool: true });
  const personal = await save(manager, event, { applyTo: "this", occurrence: "2026-12-28", scope: "personal", calendarId: null, notifySchool: true });
  expect(personal.body.calendarEvent.notifySchool).toBe(false);
});

test("새 일정도 고른 캘린더의 scope로 저장된다", async () => {
  const add = async (user, body) => {
    const out = {};
    const res = { status: (code) => ((out.status = code), res), send: (sent) => ((out.body = sent), res) };
    const start = "2026-12-07T01:00:00.000Z";
    await create({ user, body: { title: "새 일정", start, end: start, school: String(school), ...body } }, res);
    return out;
  };
  const added = await add(manager, { scope: "personal", notifySchool: true, calendarId: String(calendars.sports._id) });
  expect(added.status).toBe(200);
  expect(added.body.calendarEvent).toMatchObject({ scope: "school", notifySchool: true });
  const mine = await add(member, { scope: "school", notifySchool: true, calendarId: String(calendars.club._id) });
  expect(mine.body.calendarEvent).toMatchObject({ scope: "personal", notifySchool: false });
  expect((await add(member, { scope: "school" })).status).toBe(403);
});
