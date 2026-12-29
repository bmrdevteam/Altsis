/** 메모지: 만들기·고치기·알림 켜고 끄기·끝내기·지우기, 그리고 붙인 파일이 드라이브에서 어떻게 되는지. 메모리 Mongo와 가짜 S3로 본다. */
jest.mock("../../src/_s3/fileBucket.js", () => require("../helpers/driveWorld.js").mockBucket());
jest.mock("../../src/_database/redis/index.js", () => require("../helpers/driveWorld.js").mockRedis());
jest.mock("../../src/models/Academy.js", () => require("../helpers/driveWorld.js").mockAcademy());
jest.mock("../../src/services/schedulerQueue.js", () => ({
  registerStandaloneReminder: jest.fn(),
  removeStandaloneReminder: jest.fn(),
}));

import mongoose from "mongoose";
import { academy, driveWorld } from "../helpers/driveWorld.js";
import * as notes from "../../src/controllers/notes.js";
import { reminderOfText, textOfReminder } from "../../src/services/personalNotes.js";
import { registerStandaloneReminder, removeStandaloneReminder } from "../../src/services/schedulerQueue.js";

const HOUR = 60 * 60 * 1000;
const inHours = (hours) => new Date(Date.now() + hours * HOUR).toISOString();

const world = driveWorld();
const me = () => world.people.writer;
const { models } = world;
const reminders = () => models.Reminder(world.HOME);
const memos = () => models.PersonalNote(world.HOME);

/** 화면이 부르듯 컨트롤러를 부른다. */
const call = async (work, { user = me(), note, body, query = {} } = {}) => {
  const answer = {};
  const res = { status: (status) => Object.assign(answer, { status }) && res, send: (sent) => Object.assign(answer, { body: sent }) };
  await work({ user, params: note ? { kind: note.kind, id: note.id } : {}, body, query, method: "", path: "" }, res);
  return answer;
};
const write = async (body, user) => (await call(notes.create, { body, user })).body.note;
const change = async (note, body) => (await call(notes.update, { note, body })).body.note;
const list = async (query, user) => (await call(notes.find, { query, user })).body.notes;
const texts = async (query, user) => (await list(query, user)).map(({ text }) => text);

const folderOf = (name = "메모") => world.as(me())("POST", "/folders", { space: "me", parent: null, name, reuse: true }).then(({ body }) => body.item);
const upload = async (name) => world.upload(me(), name, { parent: (await folderOf()).id });
const isLive = async (id) => (await models.DriveItem(world.HOME).findById(id).lean())?.live === true;

beforeEach(async () => {
  // 설정(resetMocks)이 시험마다 구현을 지우므로 여기서 준다.
  registerStandaloneReminder.mockResolvedValue();
  removeStandaloneReminder.mockResolvedValue();
  await Promise.all([reminders().deleteMany({}), memos().deleteMany({})]);
});

test.each([["한 줄", "한 줄", ""], ["제목\n둘째\n셋째", "제목", "둘째\n셋째"]])("리마인더의 제목·메모와 한 글은 서로 바뀐다", (text, title, memo) => {
  expect(reminderOfText(text)).toEqual({ title, memo });
  expect(textOfReminder({ title, memo })).toBe(text);
});

test("메모 칸에 제목을 그대로 되풀이한 리마인더는 한 번만 보인다", () => {
  expect(textOfReminder({ title: "시약 점검", memo: "시약 점검 " })).toBe("시약 점검");
});

describe("쓰고 보기", () => {
  test("알림이 없으면 메모, 있으면 리마인더가 되고 큐에 든다", async () => {
    const memo = await write({ text: "  열쇠는 서랍\r\n두 번째  " });
    expect(memo).toEqual({ id: expect.any(String), kind: "memo", text: "열쇠는 서랍\n두 번째", at: null, completed: false, files: [] });
    expect(registerStandaloneReminder).not.toHaveBeenCalled();

    const at = inHours(3);
    const alarmed = await write({ text: "버스 인원\n두 번 세기", at });
    expect(alarmed).toMatchObject({ kind: "reminder", text: "버스 인원\n두 번 세기", at });
    expect(await reminders().findById(alarmed.id).lean()).toMatchObject({ title: "버스 인원", memo: "두 번 세기", userId: "writer" });
    expect(registerStandaloneReminder).toHaveBeenCalledTimes(1);
  });

  test("전에 만든 리마인더도 메모지로 나오고, 오래 지난 알림은 맨 뒤다", async () => {
    const { _id, userId, userName } = me();
    const old = (title, hours) => reminders().create({ user: _id, userId, userName, title, reminderTime: inHours(hours) });
    await old("지난주", -170);
    await old("그저께", -50);
    await old("조금 전", -1);
    await old("내일", 20);
    await write({ text: "먼저 쓴 메모" });
    await write({ text: "나중 메모" });
    expect(await texts()).toEqual(["조금 전", "내일", "나중 메모", "먼저 쓴 메모", "그저께", "지난주"]);
  });

  test("본인 것만 보이고 고칠 수 있다", async () => {
    const note = await write({ text: "내 것" });
    const other = world.people.other;
    expect(await list({}, other)).toEqual([]);
    for (const work of [notes.update, notes.complete, notes.reopen, notes.remove]) {
      expect((await call(work, { user: other, note, body: { text: "남" } })).status).toBe(404);
    }
    expect(await texts()).toEqual(["내 것"]);
  });

  test.each([
    ["빈 글", { text: "  " }],
    ["글이 아닌 것", { text: { $gt: "" } }],
    ["너무 긴 글", { text: "가".repeat(2001) }],
    ["틀린 시각", { text: "글", at: "내일" }],
    ["파일이 아닌 것", { text: "글", files: ["x"] }],
  ])("%s은 받지 않는다", async (_name, body) => {
    expect((await call(notes.create, { body })).status).toBe(400);
    expect(await list()).toEqual([]);
  });

  test.each([["other", "1"], ["memo", "1"], ["reminder", "1"]])("없는 것(%s)은 404", async (kind, id) => {
    expect((await call(notes.remove, { note: { kind, id } })).status).toBe(404);
  });
});

describe("고치기", () => {
  test("알림을 켜면 리마인더로, 끄면 메모로 옮기고 하나만 남는다", async () => {
    const memo = await write({ text: "열쇠\n서랍" });
    const at = inHours(5);
    const alarmed = await change(memo, { at });
    expect(alarmed).toMatchObject({ kind: "reminder", text: "열쇠\n서랍", at });
    expect(await list()).toEqual([alarmed]);

    const back = await change(alarmed, { at: null });
    expect(back).toMatchObject({ kind: "memo", text: "열쇠\n서랍", at: null });
    expect(await list()).toEqual([back]);
    expect(removeStandaloneReminder).toHaveBeenCalledTimes(1);
  });

  test("시각이 그대로면 이미 울린 알림이 다시 울리지 않는다", async () => {
    const at = inHours(-1);
    const note = await write({ text: "글", at });
    await reminders().updateOne({ _id: note.id }, { notified: true });
    registerStandaloneReminder.mockClear();
    await change(note, { text: "고친 글", at });
    expect(await reminders().findById(note.id).lean()).toMatchObject({ title: "고친 글", notified: true });
    expect(registerStandaloneReminder).not.toHaveBeenCalled();
    await change(note, { at: inHours(1) });
    expect(await reminders().findById(note.id).lean()).toMatchObject({ notified: false });
    expect(registerStandaloneReminder).toHaveBeenCalledTimes(1);
  });

  test("끝내면 목록에서 빠지고 되돌리면 돌아온다", async () => {
    const made = [await write({ text: "메모" }), await write({ text: "알림", at: inHours(2) })];
    for (const note of made) expect((await call(notes.complete, { note })).status).toBe(200);
    expect(await list()).toEqual([]);
    expect((await texts({ range: "done" })).sort()).toEqual(["메모", "알림"].sort());
    for (const note of made) await call(notes.reopen, { note });
    expect((await texts()).sort()).toEqual(["메모", "알림"].sort());
  });
});

describe("붙인 파일", () => {
  test("드라이브 파일이 그대로 나오고, 알림을 켜고 꺼도 남는다", async () => {
    const file = await upload("명단.txt");
    const note = await write({ text: "보내기", files: [file.id] });
    expect(note.files).toEqual([expect.objectContaining({ id: file.id, name: "명단.txt" })]);
    const alarmed = await change(note, { at: inHours(3) });
    const back = await change(alarmed, { at: null });
    expect([alarmed, back].map(({ files }) => files.map(({ id }) => id))).toEqual([[file.id], [file.id]]);
    expect(await isLive(file.id)).toBe(true);
  });

  test("글 없이 파일만 붙일 수 있고, 알림이면 파일 이름이 제목이 된다", async () => {
    const file = await upload("사진.png");
    expect(await write({ text: "", files: [file.id] })).toMatchObject({ kind: "memo", text: "" });
    expect(await write({ text: "", files: [file.id], at: inHours(1) })).toMatchObject({ kind: "reminder", text: "사진.png" });
  });

  test.each(["memo", "reminder"])("%s: 떼거나 지우면 휴지통에 들고, 끝낸 것의 파일은 남는다", async (kind) => {
    const [a, b] = [await upload("a.txt"), await upload("b.txt")];
    const note = await write({ text: "글", files: [a.id, b.id], at: kind === "reminder" ? inHours(1) : null });
    await change(note, { files: [b.id] });
    expect([await isLive(a.id), await isLive(b.id)]).toEqual([false, true]);
    await call(notes.complete, { note });
    expect(await isLive(b.id)).toBe(true);
    expect((await call(notes.remove, { note })).status).toBe(200);
    expect(await isLive(b.id)).toBe(false);
  });

  test("다른 폴더로 옮겨 둔 파일은 메모지를 지워도 남는다", async () => {
    const file = await upload("a.txt");
    const note = await write({ text: "글", files: [file.id] });
    const moved = await folderOf("수업");
    await world.as(me())("POST", "/items/move", { ids: [file.id], space: "me", parent: moved.id });
    expect((await list())[0].files).toHaveLength(1);
    await call(notes.remove, { note });
    expect(await isLive(file.id)).toBe(true);
  });

  test("드라이브에서 버린 파일은 메모지에서 빠지고, 드라이브를 끄면 글만 나온다", async () => {
    const [a, b] = [await upload("a.txt"), await upload("b.txt")];
    await write({ text: "글", files: [a.id, b.id] });
    await world.as(me())("POST", "/items/trash", { ids: [a.id] });
    expect((await list())[0].files.map(({ id }) => id)).toEqual([b.id]);
    academy.doc.driveEnabled = false;
    expect(await list()).toEqual([expect.objectContaining({ text: "글", files: [] })]);
    // 꺼져 있을 때 글만 고쳐도 붙인 것은 남는다
    const [note] = await list();
    await change(note, { text: "고친 글" });
    academy.doc.driveEnabled = true;
    expect((await list())[0]).toMatchObject({ text: "고친 글", files: [expect.objectContaining({ id: b.id })] });
  });

  test("남의 파일과 내 드라이브가 없는 학부모의 파일은 받지 않는다", async () => {
    const file = await upload("a.txt");
    const { other, parent } = world.people;
    for (const user of [other, parent]) expect((await call(notes.create, { user, body: { text: "글", files: [file.id] } })).status).toBe(400);
    expect((await call(notes.create, { user: parent, body: { text: "글" } })).status).toBe(200);
  });

  test("파일 칸을 모르는 전 버전이 리마인더를 고쳐 저장해도 붙인 것이 남는다", async () => {
    const file = await upload("a.txt");
    const note = await write({ text: "글", files: [file.id], at: inHours(1) });
    const { collection, db } = reminders();
    const Before = db.model(
      "ReminderBefore",
      new mongoose.Schema({ title: String, memo: String, reminderTime: Date, completed: Boolean, notified: Boolean }, { timestamps: true }),
      collection.name,
    );
    const row = await Before.findById(note.id);
    row.title = "전 버전에서";
    row.notified = true;
    await row.save();
    expect(await list()).toEqual([expect.objectContaining({ text: "전 버전에서", files: [expect.objectContaining({ id: file.id })] })]);
  });
});
