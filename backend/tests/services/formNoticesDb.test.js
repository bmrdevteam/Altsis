/**
 * 교사에게 가는 활동 알림(services/formNotices.js)과 그 알림의 Alter 제안(services/alterNoticeSuggest.js)을 이어서 본다.
 * 마감 알림 → 「미제출 알림」 제안 → 모델 없이 만든 확인 카드 → 받는 사람·글을 고쳐 보내기 → 결과 알림.
 * 큐(Redis)와 알림 발송은 기록만 하는 가짜이고, 활동·응답·대화는 메모리 Mongo다.
 */
import mongoose from "mongoose";
import {
  AlterMessage, AltForm, AltSheetRow, Board, CalendarEvent, FormReminder, Notification, Post, Season, Syllabus, User,
} from "../../src/models/index.js";
import { EVAL_ACADEMY, startEvalMongo, stopEvalMongo } from "../../src/alter/eval/mongo.js";
import { redeemDispatch } from "../../src/alter/skills/dispatch.js";
import "../../src/alter/tools/registry.js";
import { listNoticeSuggestions, startNoticeSuggestion } from "../../src/services/alterNoticeSuggest.js";
import { recordFormReminder, sendFormNotice, syncFormDeadlineNotice } from "../../src/services/formNotices.js";

const mockQueue = new Map();
const mockSent = [];
const mockScope = {};
jest.mock("../../src/_database/redis/index.js", () => ({
  isConnected: true,
  client: {
    v4: {
      zAdd: async (_key, { score, value }) => (mockQueue.set(value, score), 1),
      zRem: async (_key, value) => Number(mockQueue.delete(value)),
    },
  },
}));
jest.mock("../../src/services/notifications.js", () => ({
  isBoardNotificationEnabled: async () => false,
  sendAutoNotification: async (args) => (mockSent.push(args), args.toUserList),
}));
jest.mock("../../src/services/schoolNotifications.js", () => ({
  SCHOOL_NOTIFICATION_OFF: "SCHOOL_NOTIFICATION_OFF",
  isSchoolNotificationOn: async () => true,
}));
jest.mock("../../src/alter/policy/access.js", () => ({
  ...jest.requireActual("../../src/alter/policy/access.js"),
  resolveAlterContext: async () => mockScope.access,
}));

const academyId = EVAL_ACADEMY;
const oid = () => new mongoose.Types.ObjectId();
const HOUR = 60 * 60 * 1000;
const school = { _id: oid(), schoolId: "s1", schoolName: "햇살중" };
const season = { _id: oid(), school: school._id, year: "2026학년도", term: "2학기", isActivated: true };
const person = (userId, userName) => ({ _id: oid(), academyId, userId, userName, auth: "member", schools: [{ school: school._id, schoolId: "s1" }] });
const maker = person("maker", "김만듦");
const mentor = person("mentor", "이멘토");
const stranger = person("other", "박다른");
const kids = [person("kim", "김하늘"), person("lee", "이바다"), person("park", "박구름")];
const asMember = (user) => ({ user: user._id, userId: user.userId, userName: user.userName });
const queued = (type) => [...mockQueue].filter(([value]) => JSON.parse(value).type === type).map(([value, score]) => ({ ...JSON.parse(value), score }));

let board;
let form;

const setForm = async (settings) => {
  await AltForm(academyId).updateOne({ _id: form._id }, { $set: { settings } });
  form = await AltForm(academyId).findById(form._id).lean();
};
const submit = (kid) =>
  AltSheetRow(academyId).collection.insertOne({
    form: form._id, board: board._id, sheet: oid(), data: {}, isActive: true, status: "submitted", _respondent: kid._id, _respondentId: kid.userId, _respondentName: kid.userName, _submittedAt: new Date(),
  });
const notice = async (extra) => {
  const row = { _id: oid(), type: "received", user: maker._id, userId: maker.userId, userName: maker.userName, checked: false, title: "알림", createdAt: new Date(Date.now() - 1000), ...extra };
  await Notification(academyId).collection.insertOne(row);
  return row;
};
const suggestions = () => listNoticeSuggestions({ academyId, user: maker, seasonId: String(season._id) });

beforeAll(async () => {
  await startEvalMongo();
  await User(academyId).collection.insertMany([maker, mentor, stranger, ...kids].map((user) => ({ ...user })));
  await Season(academyId).collection.insertOne({ ...season });
  const syllabus = { _id: oid(), school: school._id, season: season._id, user: maker._id, classTitle: "과학", teachers: [{ _id: mentor._id, userId: "mentor", userName: "이멘토" }] };
  await Syllabus(academyId).collection.insertOne(syllabus);
  board = {
    _id: oid(), school: school._id, schoolId: "s1", schoolName: "햇살중", name: "2학년 과학", isActive: true, scope: "class", syllabus: syllabus._id, creator: maker._id,
    altBoardRole: { [String(maker._id)]: "admin", [String(mentor._id)]: "writer" },
    writers: { users: [asMember(maker), asMember(mentor)], groups: {} }, members: { users: [maker, mentor, ...kids].map(asMember), groups: {} },
  };
  await Board(academyId).collection.insertOne(board);
  mockScope.access = { academy: { academyId, aiEnabled: true, ctrlEnabled: true }, school, season, registration: { role: "teacher" }, role: "teacher" };
}, 120000);
afterAll(stopEvalMongo);
beforeEach(async () => {
  mockQueue.clear();
  mockSent.length = 0;
  await Promise.all([AltForm, AltSheetRow, FormReminder, Notification].map((model) => model(academyId).deleteMany({})));
  form = { _id: oid(), board: board._id, school: school._id, title: "광합성 퀴즈", isActive: true, isDraft: false, creator: maker._id, fields: [], settings: { requiredMode: true, closeAt: new Date(Date.now() + 72 * HOUR) } };
  await AltForm(academyId).collection.insertOne(form);
});

describe("마감 알림", () => {
  test("큐에 활동마다 하나만 두고, 마감이 바뀌면 시각을 옮기고, 필수가 아니면 뺀다", async () => {
    await syncFormDeadlineNotice(academyId, form);
    const [first] = queued("formDeadline");
    expect(first.id).toBe(String(form._id));
    await setForm({ requiredMode: true, closeAt: new Date(form.settings.closeAt.getTime() + 48 * HOUR) });
    await syncFormDeadlineNotice(academyId, form);
    expect(queued("formDeadline")).toEqual([{ ...first, score: first.score + 48 * HOUR }]);
    await setForm({ requiredMode: false, closeAt: form.settings.closeAt });
    await syncFormDeadlineNotice(academyId, form);
    expect(queued("formDeadline")).toEqual([]);
  });

  test("안 낸 사람이 있으면 만든 사람과 수업 교사에게만 알리고, 모두 냈으면 알리지 않는다", async () => {
    await submit(kids[0]);
    await syncFormDeadlineNotice(academyId, form);
    const [{ score, ...member }] = queued("formDeadline");
    await sendFormNotice(member, score);
    expect(mockSent).toHaveLength(1);
    expect(mockSent[0].toUserList.map((to) => to.userId).sort()).toEqual(["maker", "mentor"]);
    expect(mockSent[0]).toMatchObject({ notificationType: "formDeadline", title: "광합성 퀴즈 · 내일 마감", description: "3명 중 2명이 아직 내지 않았습니다." });
    await submit(kids[1]);
    await submit(kids[2]);
    await sendFormNotice(member, score);
    expect(mockSent).toHaveLength(1);
  });

  test("큐에 넣은 뒤 마감이 바뀌었으면 울리지 않고 새 시각으로 다시 넣는다", async () => {
    await syncFormDeadlineNotice(academyId, form);
    const [{ score, ...member }] = queued("formDeadline");
    mockQueue.clear();
    await setForm({ requiredMode: true, closeAt: new Date(form.settings.closeAt.getTime() + 24 * HOUR) });
    await sendFormNotice(member, score);
    expect(mockSent).toEqual([]);
    expect(queued("formDeadline")[0].score).toBe(score + 24 * HOUR);
  });
});

describe("제출 요청 결과", () => {
  test("다시 보내면 요청 하나로 묶고, 요청한 사람 가운데 몇 명이 냈는지 보낸 사람에게 한 번 알린다", async () => {
    const send = (to) => recordFormReminder({ academyId, form, sender: maker, toUserList: to.map(asMember) });
    await send([kids[0], kids[1]]);
    await send([kids[1], kids[2]]);
    const waiting = await FormReminder(academyId).find({ followupAt: { $ne: null } }).lean();
    expect(waiting).toHaveLength(1);
    expect(waiting[0].to).toHaveLength(3);
    await submit(kids[0]);
    const { score, ...member } = queued("formFollowup").find((one) => one.id === String(waiting[0]._id));
    await sendFormNotice(member, score);
    await sendFormNotice(member, score);
    expect(mockSent).toHaveLength(1);
    expect(mockSent[0]).toMatchObject({ title: "광합성 퀴즈 · 제출 요청 결과", description: "요청한 3명 중 1명이 냈습니다." });
    expect(mockSent[0].toUserList.map((to) => to.userId)).toEqual(["maker"]);
  });
});

describe("알림의 Alter 제안", () => {
  test("지금 할 수 있는 것만 내고, 할 일이 없어지면 사라진다", async () => {
    const deadline = await notice({ notificationType: "formDeadline", relatedEntity: { type: "altForm", id: form._id } });
    const post = { _id: oid(), board: board._id, title: "현장체험 안내", content: "1월 5일에 갑니다", isActive: true, author: mentor._id, authorId: "mentor", authorName: "이멘토" };
    const plain = { ...post, _id: oid(), title: "급식 안내", content: "맛있게 드세요" };
    await Post(academyId).collection.insertMany([post, plain]);
    const dated = await notice({ notificationType: "newPost", relatedEntity: { type: "post", id: post._id } });
    await notice({ notificationType: "newPost", relatedEntity: { type: "post", id: plain._id } });
    const event = { _id: oid(), title: "학부모 상담(김하늘 학부모)", user: maker._id, scope: "personal", start: new Date(), end: new Date() };
    const hidden = { ...event, _id: oid(), user: stranger._id };
    await CalendarEvent(academyId).collection.insertMany([event, hidden]);
    const consult = await notice({ notificationType: "reminder", relatedEntity: { type: "calendarEvent", id: event._id } });
    await notice({ notificationType: "reminder", relatedEntity: { type: "calendarEvent", id: hidden._id } });
    expect(await suggestions()).toEqual({
      [String(deadline._id)]: { kind: "remind", count: 3 },
      [String(dated._id)]: { kind: "addEvent", entity: { type: "post", id: String(post._id) } },
      [String(consult._id)]: { kind: "prep", entity: { type: "calendarEvent", id: String(event._id) } },
    });
    for (const kid of kids) await submit(kid);
    expect(await suggestions()).not.toHaveProperty(String(deadline._id));
  });

  test("학생에게는 내지 않고, 남의 알림으로는 시작할 수 없다", async () => {
    const mine = await notice({ notificationType: "formDeadline", relatedEntity: { type: "altForm", id: form._id } });
    const start = (user) => startNoticeSuggestion({ academyId, user, seasonId: String(season._id), notificationId: String(mine._id) });
    await expect(start(mentor)).rejects.toMatchObject({ status: 404 });
    const { access } = mockScope;
    mockScope.access = { ...access, role: "student" };
    await expect(start(maker)).rejects.toMatchObject({ status: 403 });
    mockScope.access = access;
  });

  test("누르면 모델 없이 카드가 든 대화가 열리고, 고친 사람과 글로 보낸 뒤 「보냈어요」가 된다", async () => {
    const deadline = await notice({ notificationType: "formDeadline", relatedEntity: { type: "altForm", id: form._id } });
    const { conversationId } = await startNoticeSuggestion({
      academyId, user: maker, seasonId: String(season._id), notificationId: String(deadline._id), label: "미제출 3명에게 알림 · 광합성 퀴즈",
    });
    const rows = await AlterMessage(academyId).find({ conversation: conversationId }).sort({ _id: 1 }).lean();
    expect(rows.map((row) => row.role)).toEqual(["user", "assistant"]);
    expect(rows[0].content).toBe("미제출 3명에게 알림 · 광합성 퀴즈");
    const card = rows[1].confirmation;
    expect(card.edits.people.map((one) => one.label).sort()).toEqual(["김하늘", "박구름", "이바다"]);
    expect(mockSent).toEqual([]);

    const redeem = (edits) => redeemDispatch({ academyId, actorId: maker._id, user: maker, confirmationId: card.id, action: "proceed", edits });
    // 카드에 없는 사람은 막고, 카드는 쓰지 않은 채로 둔다
    expect(await redeem({ people: [String(stranger._id)] })).toMatchObject({ ok: false, code: "INVALID" });
    const done = await redeem({ people: [String(kids[1]._id)], message: "내일까지 내 주세요" });
    expect(done).toMatchObject({ ok: true });
    expect(mockSent).toHaveLength(1);
    expect(mockSent[0]).toMatchObject({ description: "내일까지 내 주세요", notificationType: "reminder" });
    expect(mockSent[0].toUserList.map((to) => to.userId)).toEqual(["lee"]);
    expect((await suggestions())[String(deadline._id)]).toEqual({ kind: "remind", done: true, count: 1 });
  });
});
