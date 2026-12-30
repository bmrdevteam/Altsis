/**
 * 시간표 → 캘린더 동기화가 누구의 일정을 어디까지 바꾸는지 메모리 Mongo로 본다. 화면이 부르는 컨트롤러를 그대로 부른다.
 * 내 캘린더는 시간표와 똑같이 맞추고, 다른 사람의 캘린더는 빠진 수업만 채우는지가 핵심이다.
 */
import mongoose from "mongoose";
import { syncEnrollments } from "../../src/controllers/calendarEvents.js";
import { CalendarEvent, Enrollment, Registration, Season, Syllabus } from "../../src/models/index.js";
import { EVAL_ACADEMY, startEvalMongo, stopEvalMongo } from "../../src/alter/eval/mongo.js";

jest.mock("../../src/services/schedulerQueue.js", () => ({}));

const academyId = EVAL_ACADEMY;
const oid = () => new mongoose.Types.ObjectId();
const school = oid();
const person = (extra = {}) => ({ _id: oid(), academyId, auth: "member", schools: [], ...extra });
const student = person();
const classmate = person();
const teacher = person();
const outsider = person();
const parent = person({ isParent: true });
const otherParent = person({ isParent: true });
const manager = person({ auth: "manager", schools: [{ school, schoolAuth: "manager" }] });

const lastSeason = oid();
const thisSeason = oid();
const PERIOD = {
  [lastSeason]: { start: "2026-03-02", end: "2026-07-17" },
  [thisSeason]: { start: "2026-08-17", end: "2026-12-31" },
};
const MONDAY = { day: "월", start: "09:00", end: "10:00" };
const TUESDAY = { day: "화", start: "13:00", end: "14:00" };

const math = oid();
const art = oid();
const oldMath = oid();
const lesson = oid();
const memo = oid();
let studentRegistration;

const sync = async (user, body) => {
  const out = {};
  const res = {
    status: (code) => ((out.status = code), res),
    send: (sent) => ((out.body = sent), res),
  };
  await syncEnrollments({ user, body }, res);
  return out;
};
const allEvents = async () => JSON.stringify(await CalendarEvent(academyId).find({}).sort({ _id: 1 }).lean());
const eventsOf = (user) => CalendarEvent(academyId).find({ user: user._id }).sort({ sourceId: 1 }).lean();
const titlesOf = async (user) => (await eventsOf(user)).map((event) => event.title).sort();
const ofOther = (owner, season = thisSeason) => ({ season: String(season), targetUser: String(owner._id) });
const event = (owner, title, extra = {}) => ({
  title,
  user: owner._id,
  school,
  scope: "personal",
  start: new Date("2026-08-17T00:00:00.000Z"),
  end: new Date("2026-08-17T01:00:00.000Z"),
  ...extra,
});

beforeAll(async () => {
  await startEvalMongo();
  const insert = (model, docs) => model(academyId).collection.insertMany(docs);
  const enroll = (_id, user, season, classTitle, time) => ({ _id, student: user._id, season, school, syllabus: oid(), classTitle, time });
  studentRegistration = oid();
  await Season(academyId).init(); // 겹침 막는 색인이 늘 먼저 있게 한다(늦게 만들어질 때만 통과하던 시험)
  await insert(Season, [
    { _id: lastSeason, school, year: "2026학년도", term: "1학기" },
    { _id: thisSeason, school, year: "2026학년도", term: "2학기" },
  ]);
  await insert(Registration, [
    { user: student._id, season: lastSeason, school, role: "student", period: PERIOD[lastSeason] },
    {
      _id: studentRegistration,
      user: student._id,
      season: thisSeason,
      school,
      role: "student",
      period: PERIOD[thisSeason],
      parents: [{ user: parent._id }],
      memos: [{ _id: memo, title: "나만 볼 메모", ...TUESDAY }],
    },
    { user: classmate._id, season: lastSeason, school, role: "student", period: PERIOD[lastSeason] },
    { user: classmate._id, season: thisSeason, school, role: "student", period: PERIOD[thisSeason] },
    { user: teacher._id, season: thisSeason, school, role: "teacher", period: PERIOD[thisSeason] },
    { user: parent._id, season: thisSeason, school, role: "parent", period: PERIOD[thisSeason] },
    { user: otherParent._id, season: thisSeason, school, role: "parent", period: PERIOD[thisSeason] },
  ]);
  await insert(Enrollment, [
    enroll(math, student, thisSeason, "수학", [MONDAY, TUESDAY]),
    enroll(art, student, thisSeason, "미술", [TUESDAY]),
    enroll(oldMath, student, lastSeason, "지난 수학", [MONDAY]),
  ]);
  await insert(Syllabus, [
    { _id: lesson, season: thisSeason, school, classTitle: "담당 수업", time: [MONDAY], teachers: [{ _id: teacher._id }] },
  ]);
}, 60000);

afterAll(stopEvalMongo);

beforeEach(async () => {
  await CalendarEvent(academyId).deleteMany({});
});

/** 주인이 이번 학기로 맞춘 뒤 제목을 고치고 한 회차를 뺀 캘린더. 직접 만든 일정과 활동 마감도 있다. */
const settledCalendar = async () => {
  expect((await sync(student, { season: String(thisSeason) })).status).toBe(200);
  await CalendarEvent(academyId).updateOne(
    { user: student._id, sourceId: `enrollment_${math}_0` },
    { $set: { title: "내가 고친 수학", "recurrence.exdates": ["2026-09-07"] } }
  );
  await CalendarEvent(academyId).updateOne({ user: student._id, sourceId: `enrollment_${art}_0` }, { $set: { dismissed: true } });
  await CalendarEvent(academyId).create([
    event(student, "직접 만든 일정"),
    event(student, "활동 마감", { sourceType: "altForm", sourceId: "altForm-1-1" }),
    event(manager, "예전 활동 마감", { scope: "school", sourceType: "altForm", sourceId: "altForm-2" }),
  ]);
};

test("내 캘린더는 시간표와 똑같이 맞춘다", async () => {
  await CalendarEvent(academyId).create([
    event(student, "바뀌기 전 수학", { sourceType: "enrollment", sourceId: `enrollment_${math}_0` }),
    event(student, "겹친 수학", { sourceType: "enrollment", sourceId: `enrollment_${math}_1` }),
    event(student, "겹친 수학", { sourceType: "enrollment", sourceId: `enrollment_${math}_1` }),
    event(student, "취소한 수업", { sourceType: "enrollment", sourceId: `enrollment_${oid()}_0` }),
    event(student, "직접 만든 일정"),
    event(classmate, "친구의 수업", { sourceType: "enrollment", sourceId: `enrollment_${oid()}_0` }),
  ]);
  const { status, body } = await sync(student, { season: String(thisSeason) });
  expect(status).toBe(200);
  expect(body).toEqual({ synced: 2, updated: 2, removed: 2, total: 4 });
  expect(await titlesOf(student)).toEqual(["나만 볼 메모", "미술", "수학", "수학", "직접 만든 일정"]);
  expect(await titlesOf(classmate)).toEqual(["친구의 수업"]);

  const again = await sync(student, { season: String(thisSeason), targetUser: String(student._id) });
  expect(again.body).toEqual({ synced: 0, updated: 0, removed: 0, total: 4 });
});

test("수업 시간이나 강의실이 바뀌면 고친 수를 알려 준다(화면이 다시 읽는다)", async () => {
  const season = String(thisSeason);
  await sync(student, { season });
  await Enrollment(academyId).updateOne({ _id: art }, { $set: { classroom: "미술실", time: [{ ...TUESDAY, start: "14:00", end: "15:00" }] } });
  try {
    expect((await sync(student, { season })).body).toEqual({ synced: 0, updated: 1, removed: 0, total: 4 });
    const moved = (await eventsOf(student)).find((one) => one.title === "미술");
    expect(moved.start.toISOString()).toBe("2026-08-18T05:00:00.000Z");
    expect(moved.description).toBe("강의실: 미술실");
    expect((await sync(student, { season })).body.updated).toBe(0);
  } finally {
    await Enrollment(academyId).updateOne({ _id: art }, { $set: { time: [TUESDAY] }, $unset: { classroom: "" } });
  }
});

test("내가 캘린더에서 고친 메모는 다시 맞춰도 그대로다", async () => {
  const season = String(thisSeason);
  await sync(student, { season });
  await CalendarEvent(academyId).updateOne({ user: student._id, sourceType: "memo" }, { $set: { title: "고친 메모" } });
  expect((await sync(student, { season })).body.updated).toBe(0);
  expect(await titlesOf(student)).toContain("고친 메모");
});

test("수업 일정은 학기 동안 매주 반복하고, 담당 수업도 들어간다", async () => {
  await sync(teacher, { season: String(thisSeason) });
  const [first, ...rest] = await eventsOf(teacher);
  expect(rest).toHaveLength(0);
  expect(first).toMatchObject({ title: "담당 수업", sourceType: "syllabus", sourceId: `syllabus_${lesson}_0`, scope: "personal" });
  expect(first.start.toISOString()).toBe("2026-08-17T00:00:00.000Z");
  expect(first.recurrence.type).toBe("weekly");
});

test("다른 사람이 어느 학기로 불러도 이미 있는 일정은 고치거나 지우지 않는다", async () => {
  await settledCalendar();
  const before = await allEvents();
  for (const viewer of [classmate, teacher, manager, parent]) {
    const { status, body } = await sync(viewer, ofOther(student));
    expect(status).toBe(200);
    expect(body).toEqual({ synced: 0, updated: 0, removed: 0, total: 3 });
  }
  expect(await allEvents()).toBe(before);

  // 지난 학기를 보던 사람이 열어도 이번 학기 일정이 그대로 있다
  const mine = new Set((await eventsOf(student)).map((one) => String(one._id)));
  const { body } = await sync(classmate, ofOther(student, lastSeason));
  expect(body).toEqual({ synced: 1, updated: 0, removed: 0, total: 1 });
  const after = (await eventsOf(student)).filter((one) => !mine.has(String(one._id)));
  expect(after.map((one) => one.title)).toEqual(["지난 수학"]);
  const kept = JSON.parse(await allEvents()).filter((one) => one.title !== "지난 수학");
  expect(JSON.stringify(kept)).toBe(before);
});

test("캘린더를 연 적 없는 사람은 빠진 수업만 채운다. 메모는 본인만 만든다", async () => {
  const { status, body } = await sync(classmate, ofOther(student));
  expect(status).toBe(200);
  expect(body).toEqual({ synced: 3, updated: 0, removed: 0, total: 3 });
  expect(await titlesOf(student)).toEqual(["미술", "수학", "수학"]);
  await sync(student, { season: String(thisSeason) });
  expect(await titlesOf(student)).toEqual(["나만 볼 메모", "미술", "수학", "수학"]);
});

test("그 사람의 수강을 볼 수 없으면 채우지도 못한다", async () => {
  for (const viewer of [outsider, otherParent]) {
    expect((await sync(viewer, ofOther(student))).status).toBe(403);
  }
  expect((await sync(teacher, ofOther(student, lastSeason))).status).toBe(403);
  expect(await eventsOf(student)).toHaveLength(0);
});

test("학기나 사용자의 모양이 틀리면 아무 일정도 바꾸지 않고 거절한다", async () => {
  await settledCalendar();
  const before = await allEvents();
  const season = String(thisSeason);
  const wrong = [
    {},
    { season: "x" },
    { season: { $ne: null } },
    { season: [season] },
    { season, targetUser: "x" },
    { season, targetUser: { $ne: null } },
    { season, targetUser: { $ne: String(student._id) } },
    { season, targetUser: { $in: [String(student._id)] } },
    { season, targetUser: [String(student._id)] },
  ];
  for (const body of wrong) {
    expect((await sync(classmate, body)).status).toBe(400);
  }
  expect((await sync(classmate, { season: String(oid()), targetUser: String(student._id) })).status).toBe(404);
  expect(await allEvents()).toBe(before);
});
