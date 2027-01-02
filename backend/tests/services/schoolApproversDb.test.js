/**
 * 결재자를 학교 전체에서 고르는 활동: 보드 밖 교사를 고를 수 있고, 그 교사는 자기에게 온 응답만 본다.
 * 메모리 Mongo에서 컨트롤러를 그대로 부른다.
 */
jest.mock("../../src/services/notifications.js", () => ({
  isBoardNotificationEnabled: async () => false,
  sendAutoNotification: async () => {},
}));

import mongoose from "mongoose";
import httpMocks from "node-mocks-http";
import { startEvalMongo, stopEvalMongo, EVAL_ACADEMY } from "../../src/alter/eval/mongo.js";
import { AltForm, AltSheet, AltSheetRow, Board, Registration, School, User } from "../../src/models/index.js";
import * as altForms from "../../src/controllers/altForms.js";
import * as boards from "../../src/controllers/boards.js";
import * as rows from "../../src/controllers/altSheetRows.js";
import { fullCounterFormIds } from "../../src/services/formCounterFull.js";

const oid = () => new mongoose.Types.ObjectId();
const plain = (value) => JSON.parse(JSON.stringify(value ?? null));
const call = async (handler, user, req = {}) => {
  const res = httpMocks.createResponse();
  await handler({ user, body: {}, params: {}, query: {}, ...req }, res);
  return { status: res._getStatusCode(), body: plain(res._getData()) };
};

let school;
let board;
let people;
beforeAll(startEvalMongo);
afterAll(stopEvalMongo);
beforeEach(async () => {
  await Promise.all([AltForm, AltSheet, AltSheetRow, Board, Registration, School, User].map((model) => model(EVAL_ACADEMY).deleteMany({})));
  school = await School(EVAL_ACADEMY).create({ schoolId: "s1", schoolName: "시험학교" });
  const season = oid();
  const person = async (userId, role, more = {}) => {
    const doc = { _id: oid(), userId, userName: `이름-${userId}`, auth: "member", isActive: true, schools: [], academyId: EVAL_ACADEMY, academyName: "시험", ...more };
    await User(EVAL_ACADEMY).collection.insertOne(doc);
    await Registration(EVAL_ACADEMY).collection.insertOne({ user: doc._id, userId, userName: doc.userName, role, school: school._id, schoolId: "s1", season, isActivated: true });
    return doc;
  };
  people = {
    owner: await person("owner", "teacher"),
    vice: await person("vice", "teacher"),
    other: await person("other", "teacher"),
    gone: await person("gone", "teacher", { isActive: false }),
    kid: await person("kid", "student"),
  };
  const member = ({ _id, userId, userName }) => ({ user: _id, userId, userName });
  board = await Board(EVAL_ACADEMY).create({
    school: school._id, schoolId: "s1", schoolName: "시험학교", name: "2학년 1반", slug: `b-${oid()}`, boardMode: "alt", scope: "school",
    creator: people.owner._id, creatorId: "owner", creatorName: people.owner.userName,
    members: { groups: { manager: false, teacher: false, student: false }, users: [member(people.owner), member(people.kid)] },
  });
});

const makeForm = async (settings = { approverRange: "school" }) => {
  const field = { _id: oid(), label: "결재", type: "approval", permission: "respondent", required: true, visibleToRespondent: true, order: 1, approvalLine: { steps: [{ order: 0, label: "교감", mode: "pick" }] } };
  const text = { _id: oid(), label: "까닭", type: "text", permission: "respondent", visibleToRespondent: true, order: 0 };
  const form = await AltForm(EVAL_ACADEMY).create({ board: board._id, school: school._id, creator: people.owner._id, title: "체험학습 신청", fields: [text, field], settings, isDraft: false });
  form.sheet = (await AltSheet(EVAL_ACADEMY).create({ form: form._id, board: board._id, school: school._id, name: form.title }))._id;
  await form.save();
  return { form, field, text };
};
const submit = ({ form, field, text }, approver) =>
  call(rows.create, people.kid, {
    body: { form: String(form._id), data: { [text._id]: "가족 여행", [field._id]: { version: 2, steps: [{ order: 0, label: "교감", mode: "pick", approver: { user: String(approver._id), userId: approver.userId, userName: approver.userName } }] } } },
  });
const todosOf = async (user) => (await call(rows.findSchoolTodos, user, { query: { school: String(school._id) } })).body.items;

test("후보는 그 학교의 교사다. 학생과 비활성 계정은 없고, 활동을 만들 수 없는 사람은 보지 못한다", async () => {
  const query = { board: String(board._id) };
  const { status, body } = await call(altForms.findSchoolApprovers, people.owner, { query });
  expect(status).toBe(200);
  expect(body.users.map(({ userId }) => userId).sort()).toEqual(["other", "owner", "vice"]);
  expect(Object.keys(body.users[0]).sort()).toEqual(["user", "userId", "userName"]);
  for (const one of [people.kid, people.vice]) expect((await call(altForms.findSchoolApprovers, one, { query })).status).toBe(403);
});

test("켠 활동의 양식에만 후보가 함께 온다", async () => {
  const on = await makeForm();
  const off = await makeForm({});
  const read = (form) => call(altForms.find, people.kid, { params: { _id: String(form._id) } });
  expect((await read(on.form)).body.schoolApprovers.map(({ userId }) => userId)).toContain("vice");
  expect((await read(off.form)).body.schoolApprovers).toBeUndefined();
});

test("켜지 않은 활동에서는 보드 밖 교사를 결재자로 낼 수 없고, 켠 활동에서도 학생은 안 된다", async () => {
  expect((await submit(await makeForm({}), people.vice)).status).toBe(400);
  expect((await submit(await makeForm(), { ...people.gone })).status).toBe(400);
  expect((await submit(await makeForm(), { _id: oid(), userId: "stranger", userName: "모름" })).status).toBe(400);
});

test("보드 밖 결재자는 할 일에서 받아 승인하고, 끝나면 할 일에서 사라진다. 다른 교사에게는 보이지 않는다", async () => {
  const made = await makeForm();
  const sent = await submit(made, people.vice);
  expect({ status: sent.status, message: sent.body?.message }).toEqual({ status: 200, message: undefined });
  const rowId = String(sent.body.row._id);

  const [todo, ...more] = await todosOf(people.vice);
  expect(more).toEqual([]);
  expect(todo).toMatchObject({ kind: "approve", outside: true, rowId, boardTitle: "2학년 1반", formTitle: "체험학습 신청" });
  expect(await todosOf(people.other)).toEqual([]);

  const params = { _id: rowId };
  expect((await call(rows.findById, people.vice, { params })).status).toBe(200);
  expect((await call(boards.find, people.vice, { params: { _id: String(board._id) } })).status).toBe(403);
  expect((await call(rows.findById, people.other, { params })).status).toBe(403);

  const waiting = (await call(rows.findPendingApprovals, people.vice, { query: { board: String(board._id) } })).body;
  expect(waiting.items.map((item) => item.rowId)).toEqual([rowId]);
  expect(waiting.items[0].rowData[String(made.text._id)]).toBe("가족 여행");

  const body = { data: { [made.field._id]: { status: "approved", reason: "" } } };
  expect((await call(rows.update, people.other, { params, body })).status).toBe(403);
  expect((await call(rows.update, people.vice, { params, body })).status).toBe(200);
  expect(await todosOf(people.vice)).toEqual([]);
});

test("결재를 받던 중에 범위를 보드로 돌려도, 이미 받은 결재는 할 일에 남아 승인할 수 있다", async () => {
  const made = await makeForm({ approverRange: "school", allowMultipleResponses: true });
  const rowId = String((await submit(made, people.vice)).body.row._id);
  made.form.settings.approverRange = "board";
  await made.form.save();
  expect((await submit(made, people.other)).status).toBe(400);
  expect((await todosOf(people.vice)).map((item) => item.rowId)).toEqual([rowId]);
  const body = { data: { [made.field._id]: { status: "approved", reason: "" } } };
  expect((await call(rows.update, people.vice, { params: { _id: rowId }, body })).status).toBe(200);
});

test("고정 단계에 승인자가 없으면 공개하지 못하고 비공개로는 저장된다. 정하면 공개된다", async () => {
  const field = (approver) => ({ _id: oid(), label: "담임 승인", type: "approval", permission: "respondent", order: 0, approvalLine: { steps: [{ order: 0, label: "담임", mode: "fixed", approver }] } });
  const make = (isDraft) => call(altForms.create, people.owner, { body: { board: String(board._id), title: "물품 신청", fields: [field()], isDraft } });
  expect(await make(false)).toMatchObject({ status: 400, body: { message: "담임 승인: 고정 승인자가 설정되지 않았습니다." } });
  const { status, body } = await make(true);
  expect(status).toBe(200);

  const save = (data) => call(altForms.update, people.owner, { params: { _id: body.form._id }, body: data });
  expect((await save({ isDraft: false })).status).toBe(400);
  expect((await AltForm(EVAL_ACADEMY).findById(body.form._id)).isDraft).toBe(true);
  const { _id: user, userId, userName } = people.owner;
  expect((await save({ fields: [field({ user: String(user), userId, userName })], isDraft: false })).status).toBe(200);
});

test("한 번만 내는 활동이라도 반려되면 새로 낼 수 있고, 반려된 응답은 기록으로 남는다. 결재 중이거나 승인되면 더 내지 못한다", async () => {
  const made = await makeForm({ approverRange: "school", allowResubmit: true });
  const act = (row, status) => call(rows.update, people.vice, { params: { _id: row }, body: { data: { [made.field._id]: { status, reason: "날짜를 고쳐 주세요" } } } });
  const first = String((await submit(made, people.vice)).body.row._id);
  const draft = () => call(rows.saveDraft, people.kid, { body: { form: String(made.form._id), data: { [made.text._id]: "고쳐 쓰는 중" } } });
  expect((await draft()).status).toBe(409);
  expect((await act(first, "rejected")).status).toBe(200);

  expect((await draft()).status).toBe(200);
  const again = await submit(made, people.vice);
  expect(again.status).toBe(200);
  const second = String(again.body.row._id);
  expect(second).not.toBe(first);
  const saved = await AltSheetRow(EVAL_ACADEMY).find({ form: made.form._id }).lean();
  expect(saved.map((row) => [String(row._id), !!row.isDraft, row.data[made.field._id].overallStatus]).sort()).toEqual([[first, false, "rejected"], [second, false, "pending"]].sort());

  expect((await act(second, "approved")).status).toBe(200);
  expect((await submit(made, people.vice)).status).toBe(403);
  expect((await draft()).status).toBe(409);
});

describe("반려되면 잡고 있던 자리를 비운다", () => {
  const seatForm = async (mode) => {
    const made = await makeForm({ approverRange: "school", allowMultipleResponses: true });
    Object.assign(made.form.fields[0], { type: "select", options: ["1교시"], duplicateCheck: { enabled: true, mode, allowedCount: 1 } });
    made.form.markModified("fields");
    await made.form.save();
    if (mode === "preRegistration") await AltSheetRow(EVAL_ACADEMY).create({ sheet: made.form.sheet, form: made.form._id, board: board._id, _respondent: null, data: { [made.text._id]: "1교시" } });
    const take = (user = people.kid) =>
      call(rows.create, user, {
        body: { form: String(made.form._id), data: { [made.text._id]: "1교시", [made.field._id]: { version: 2, steps: [{ order: 0, label: "교감", mode: "pick", approver: { user: String(people.vice._id), userId: "vice", userName: people.vice.userName } }] } } },
      });
    const reject = (row) => call(rows.update, people.vice, { params: { _id: row }, body: { data: { [made.field._id]: { status: "rejected", reason: "다시" } } } });
    const rejectMany = (row) => call(rows.bulkApprove, people.vice, { body: { form: String(made.form._id), status: "rejected", reason: "다시", items: [{ rowId: row, fieldId: String(made.field._id) }] } });
    return { ...made, take, reject, rejectMany };
  };
  const idOf = (sent) => String(sent.body.row._id);

  test.each([["free", "reject"], ["free", "rejectMany"]])("%s · %s: 반려된 사람도 다른 사람도 다시 잡을 수 있고, 한 자리에 한 명만 들어간다", async (mode, how) => {
    const it = await seatForm(mode);
    const first = idOf(await it.take());
    expect((await it.take(people.owner)).status).toBe(409);
    expect((await it[how](first)).status).toBe(200);
    const seats = await call(rows.findAvailableOptions, people.kid, { query: { form: String(it.form._id), field: String(it.text._id) } });
    expect(seats.body.left).toEqual({ "1교시": 1 });
    const second = await it.take();
    expect(second.status).toBe(200);
    expect((await it.take(people.owner)).status).toBe(409);
    // 반려된 기록을 지워도 새로 잡은 자리까지 풀리지 않는다
    expect((await call(rows.remove, people.owner, { params: { _id: first } })).status).toBe(200);
    expect((await it.take(people.owner)).status).toBe(409);
  });

  test("미리 정한 자리: 반려된 기록은 남고 같은 자리의 빈 줄이 하나 생겨 다시 잡힌다", async () => {
    const it = await seatForm("preRegistration");
    const sent = await it.take();
    const first = String((await AltSheetRow(EVAL_ACADEMY).findOne({ form: it.form._id, _respondent: people.kid._id }))._id);
    expect(sent.status).toBe(200);
    expect((await it.reject(first)).status).toBe(200);
    const all = () => AltSheetRow(EVAL_ACADEMY).find({ form: it.form._id }).lean();
    expect((await all()).map((row) => !!row._respondent).sort()).toEqual([false, true]);
    expect((await it.take()).status).toBe(200);
    expect(await all()).toHaveLength(2);
    expect((await it.take(people.owner)).status).toBe(409);
    expect((await call(rows.remove, people.owner, { params: { _id: first } })).status).toBe(200);
    expect(await all()).toHaveLength(1);
  });
});

test("활동 전체 정원은 반려된 신청을 빼고 센다. 낼 때와 화면에 보이는 수, 목록의 마감 표시가 같다", async () => {
  const made = await makeForm({ approverRange: "school", allowMultipleResponses: true });
  made.form.fields.push({ _id: oid(), label: "모집", type: "counter", permission: "respondent", order: 2, validation: { maxCount: 1 } });
  await made.form.save();
  const count = async () => (await call(rows.findCount, people.owner, { query: { form: String(made.form._id) } })).body.count;
  const full = async () => (await fullCounterFormIds(AltSheetRow(EVAL_ACADEMY), [made.form])).size;
  const first = String((await submit(made, people.vice)).body.row._id);
  expect([await count(), await full(), (await submit(made, people.vice)).status]).toEqual([1, 1, 409]);
  const body = { data: { [made.field._id]: { status: "rejected", reason: "다시" } } };
  expect((await call(rows.update, people.vice, { params: { _id: first }, body })).status).toBe(200);
  expect([await count(), await full(), (await submit(made, people.vice)).status]).toEqual([0, 0, 200]);
  expect([await count(), await full(), (await submit(made, people.vice)).status]).toEqual([1, 1, 409]);
  // 예전 모양으로 저장된 반려도 뺀다
  await AltSheetRow(EVAL_ACADEMY).collection.updateMany({ form: made.form._id }, { $set: { [`data.${made.field._id}`]: { status: "rejected" } } });
  expect([await count(), await full()]).toEqual([0, 0]);
});
