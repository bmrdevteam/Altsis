/**
 * 공용 템플릿 저장소(#2778): 저장·목록·적용·삭제 API와 보이는 범위를 메모리 Mongo로 본다.
 * 가장 중요한 시험은 「다른 학원의 『아카데미』 템플릿이 보이지 않는다」다.
 * 자료는 지어낸 것만 쓴다(tests/fixtures/templateRoundTripForms.js).
 */
jest.mock("../../src/models/Template.js", () => require("../helpers/rootTemplateModel.js").mockTemplateModule());
// 알림 모듈은 웹소켓·수강 컨트롤러까지 불러와 jest가 읽지 못한다(altFormRoundTripDb.test.js와 같은 처리).
jest.mock("../../src/services/notifications.js", () => ({ isBoardNotificationEnabled: async () => false }));
jest.mock("../../src/services/formAiChat.js", () => ({
  ...jest.requireActual("../../src/services/formAiChat.js"),
  assertNewAiChatFieldsAllowed: async () => {},
}));

import mongoose from "mongoose";
import httpMocks from "node-mocks-http";
import { startEvalMongo, stopEvalMongo, EVAL_ACADEMY } from "../../src/alter/eval/mongo.js";
import { conn } from "../../src/_database/mongodb/index.js";
import { AltForm, AltSheet, Board, Form, School, User } from "../../src/models/index.js";
import * as templates from "../../src/controllers/templates.js";
import * as forms from "../../src/controllers/forms.js";
import { cloneAltFormToBoard } from "../../src/services/altFormClone.js";
import { FIELD_KEYS, FIELD_KEYS_LEFT, SETTING_KEYS } from "../../src/services/templateConverter/boardActivity.js";
import { TEMPLATE_FORMAT_VERSION } from "../../src/constants/templates.js";
import { conditionalFields, discussionForm, reservationForm } from "../fixtures/templateRoundTripForms.js";
import { bindTemplateModel } from "../helpers/rootTemplateModel.js";

const OTHER_ACADEMY = "other-academy";
const oid = () => new mongoose.Types.ObjectId();
const plain = (value) => JSON.parse(JSON.stringify(value));

let Template;
let teacher;
let colleague;
let admin;
let outsider;
let board;

beforeAll(async () => {
  const connection = await startEvalMongo();
  Template = bindTemplateModel(connection);
  conn[OTHER_ACADEMY] = connection.useDb("alter-eval-other");
});
afterAll(async () => {
  delete conn[OTHER_ACADEMY];
  await stopEvalMongo();
});
beforeEach(async () => {
  await Template.deleteMany({});
  const person = (academyId, userId, userName, auth = "member") => ({ _id: oid(), academyId, userId, userName, auth, schools: [] });
  teacher = person(EVAL_ACADEMY, "sample-teacher-11", "시험교사11");
  colleague = person(EVAL_ACADEMY, "sample-teacher-12", "시험교사12");
  admin = person(EVAL_ACADEMY, "sample-admin", "시험관리자", "admin");
  outsider = person(OTHER_ACADEMY, "sample-teacher-11", "다른학원교사", "admin");
  board = await Board(EVAL_ACADEMY).create({ school: oid(), schoolId: "samplehs", schoolName: "시험학교", name: "[시험] 템플릿 보드", slug: `template-${oid()}`, creator: teacher._id });
});

const call = async (handler, user, req = {}) => {
  const res = httpMocks.createResponse();
  await handler({ user, body: {}, params: {}, query: {}, ...req }, res);
  return { status: res._getStatusCode(), body: plain(res._getData() || {}) };
};
const storeActivity = (file, extra = {}) =>
  AltForm(EVAL_ACADEMY).create({ board: board._id, school: board.school, creator: teacher._id, creatorId: teacher.userId, creatorName: teacher.userName, ...file, fields: file.fields.map((field, index) => ({ _id: `field-${index}`, ...field })), ...extra });
const saveActivity = async (user, formId, extra = {}) => call(templates.create, user, { body: { kind: "boardActivity", source: String(formId), ...extra } });
const listed = async (user, query = {}) => (await call(templates.find, user, { query })).body.templates.map((one) => one.title);

describe("템플릿 모델", () => {
  test("종류·언어·버전·만든 학원·공유 범위가 있고, 주인은 학원이다", async () => {
    const form = await storeActivity(reservationForm(EVAL_ACADEMY));
    const { status, body } = await saveActivity(teacher, form._id, { scope: "school" });
    expect(status).toBe(200);
    expect(body.template).toMatchObject({ kind: "boardActivity", locale: "ko", version: TEMPLATE_FORMAT_VERSION, academyId: EVAL_ACADEMY, scope: "school", title: "[시험] 강의실 신청" });
    expect(body.template).not.toHaveProperty("payload");
    expect(Template.schema.path("kind").enumValues).toEqual(["boardActivity", "timetable", "syllabus", "print", "pack", "boardPost", "board"]);
    expect(Template.schema.path("scope").enumValues).toEqual(["private", "school", "global"]);
    expect(Template.schema.path("academyId").isRequired).toBe(true);
  });

  test("공유 범위를 적지 않으면 「나만」이고, 모르는 종류·범위는 400이다", async () => {
    const form = await storeActivity(discussionForm());
    expect((await saveActivity(teacher, form._id)).body.template.scope).toBe("private");
    expect((await saveActivity(teacher, form._id, { scope: "public" })).status).toBe(400);
    expect((await call(templates.create, teacher, { body: { kind: "recordForm", source: String(form._id) } })).status).toBe(400);
    expect((await call(templates.create, teacher, { body: { kind: "boardActivity" } })).status).toBe(400);
  });

  test("저장된 본문에 사람 정보·첨부 파일 키·날짜가 없다", async () => {
    const form = await storeActivity(reservationForm(EVAL_ACADEMY), { members: { groups: {}, users: [{ user: oid(), userId: "sample-student-01", userName: "시험학생01" }] } });
    const { body } = await saveActivity(teacher, form._id, { scope: "school" });
    const saved = await Template.findById(body.template._id).lean();
    const text = JSON.stringify(saved.payload);
    for (const gone of ["sample-teacher-0", "시험교사0", "sample-student-01", `${EVAL_ACADEMY}/forms/`, "2031-", "openAt", "closeAt", "minDate"]) expect(text).not.toContain(gone);
    for (const key of ["members", "writers", "isDraft"]) expect(saved.payload).not.toHaveProperty(key);
    expect(saved.payload.fields.find((field) => field.type === "approval").approvalLine.steps.map(({ label, mode }) => ({ label, mode }))).toEqual([
      { label: "담당", mode: "pick" },
      { label: "부장", mode: "fixed" },
    ]);
  });
});

describe("보이는 범위", () => {
  beforeEach(async () => {
    const form = await storeActivity(discussionForm());
    await saveActivity(teacher, form._id, { title: "아카데미 템플릿", scope: "school" });
    await saveActivity(teacher, form._id, { title: "나만 템플릿", scope: "private" });
  });

  test("다른 학원의 「아카데미」 템플릿은 보이지 않는다", async () => {
    expect(await listed(teacher)).toEqual(["나만 템플릿", "아카데미 템플릿"]);
    expect(await listed(outsider)).toEqual([]);
    expect(await listed(outsider, { kind: "boardActivity" })).toEqual([]);
  });

  test("다른 학원 사람은 「아카데미」 템플릿을 적용하지도 지우지도 못한다(없는 것과 같이 404)", async () => {
    const shared = await Template.findOne({ title: "아카데미 템플릿" }).lean();
    const otherBoard = await Board(OTHER_ACADEMY).create({ school: oid(), schoolId: "otherhs", schoolName: "다른학교", name: "[시험] 다른 학원 보드", slug: `other-${oid()}`, creator: outsider._id });
    const applied = await call(templates.apply, outsider, { params: { _id: String(shared._id) }, body: { board: String(otherBoard._id) } });
    expect(applied).toEqual({ status: 404, body: { message: "TEMPLATE_NOT_FOUND" } });
    expect(await AltForm(OTHER_ACADEMY).countDocuments({})).toBe(0);
    expect((await call(templates.remove, outsider, { params: { _id: String(shared._id) } })).status).toBe(404);
    expect(await Template.countDocuments({ _id: shared._id })).toBe(1);
  });

  test("계정 번호와 아이디가 같아도 학원이 다르면 「나만」 템플릿이 보이지 않는다", async () => {
    const twin = { ...teacher, academyId: OTHER_ACADEMY };
    expect(await listed(twin)).toEqual([]);
    const mine = await Template.findOne({ title: "나만 템플릿" }).lean();
    expect((await call(templates.apply, twin, { params: { _id: String(mine._id) }, body: { board: String(board._id) } })).status).toBe(404);
  });

  test("같은 학원 사람에게는 「아카데미」만 보이고 남의 「나만」은 보이지 않는다", async () => {
    expect(await listed(colleague)).toEqual(["아카데미 템플릿"]);
    expect(await listed(admin)).toEqual(["아카데미 템플릿"]);
    const mine = await Template.findOne({ title: "나만 템플릿" }).lean();
    expect((await call(templates.apply, colleague, { params: { _id: String(mine._id) }, body: { board: String(board._id) } })).status).toBe(404);
  });

  test("미리 보기: 보이는 템플릿만 본문과 함께 주고, 사람 정보는 싣지 않는다", async () => {
    const preview = (user, _id) => call(templates.findOne, user, { params: { _id: String(_id) } });
    const shared = await Template.findOne({ title: "아카데미 템플릿" }).lean();
    const mine = await Template.findOne({ title: "나만 템플릿" }).lean();
    const seen = await preview(colleague, shared._id);
    expect(seen.status).toBe(200);
    expect(seen.body.template).toMatchObject({ title: "아카데미 템플릿", kind: "boardActivity", scope: "school" });
    expect(seen.body.template.payload.fields.length).toBeGreaterThan(0);
    expect(seen.body.template).not.toHaveProperty("localPeople");
    expect((await preview(teacher, mine._id)).status).toBe(200);
    expect((await preview(colleague, mine._id)).status).toBe(404);
    expect((await preview(outsider, shared._id)).status).toBe(404);
    expect((await preview(teacher, "not-an-id")).status).toBe(404);
  });

  test("다른 학원이 같은 이름으로 저장한 템플릿은 그 학원에만 보인다", async () => {
    const otherBoard = await Board(OTHER_ACADEMY).create({ school: oid(), schoolId: "otherhs", schoolName: "다른학교", name: "[시험] 다른 학원 보드", slug: `other-${oid()}`, creator: outsider._id });
    const otherForm = await AltForm(OTHER_ACADEMY).create({ board: otherBoard._id, school: otherBoard.school, creator: outsider._id, title: "[시험] 다른 학원 활동", fields: [] });
    expect((await saveActivity(outsider, otherForm._id, { title: "아카데미 템플릿", scope: "school" })).status).toBe(200);
    expect(await listed(outsider)).toEqual(["아카데미 템플릿"]);
    expect((await call(templates.find, outsider)).body.templates[0].academyId).toBe(OTHER_ACADEMY);
    expect((await call(templates.find, colleague)).body.templates.map((one) => one.academyId)).toEqual([EVAL_ACADEMY]);
  });

  test("지우기: 만든 사람, 또는 「아카데미」 템플릿이면 학원 관리자", async () => {
    const shared = await Template.findOne({ title: "아카데미 템플릿" }).lean();
    const mine = await Template.findOne({ title: "나만 템플릿" }).lean();
    expect((await call(templates.remove, colleague, { params: { _id: String(shared._id) } })).status).toBe(403);
    expect((await call(templates.remove, admin, { params: { _id: String(mine._id) } })).status).toBe(404);
    expect((await call(templates.remove, admin, { params: { _id: String(shared._id) } })).status).toBe(200);
    expect((await call(templates.remove, teacher, { params: { _id: String(mine._id) } })).status).toBe(200);
    expect(await Template.countDocuments({})).toBe(0);
  });
});

describe("보드 활동 템플릿", () => {
  test("남의 비공개 활동이나 수정 권한이 없는 활동은 템플릿으로 저장할 수 없다", async () => {
    const form = await storeActivity(discussionForm());
    expect((await saveActivity(colleague, form._id)).status).toBe(403);
    expect((await saveActivity(teacher, oid())).status).toBe(404);
    expect(await Template.countDocuments({})).toBe(0);
  });

  test("웹앱 활동은 템플릿으로 저장할 수 없다", async () => {
    const app = await storeActivity({ title: "[시험] 웹앱", fields: [] }, { kind: "app" });
    expect(await saveActivity(teacher, app._id)).toEqual({ status: 400, body: { message: "KIND_INVALID" } });
  });

  test("적용하면 비공개 활동과 빈 기록 시트가 생기고, 결재 단계의 이름과 방식이 남는다", async () => {
    const original = await storeActivity(reservationForm(EVAL_ACADEMY));
    const saved = (await saveActivity(teacher, original._id, { scope: "school" })).body.template;
    const colleagueBoard = await Board(EVAL_ACADEMY).create({ school: board.school, schoolId: "samplehs", schoolName: "시험학교", name: "[시험] 동료 보드", slug: `colleague-${oid()}`, creator: colleague._id });

    const { status, body } = await call(templates.apply, colleague, { params: { _id: saved._id }, body: { board: String(colleagueBoard._id) } });
    expect(status).toBe(200);
    expect(body.form).toMatchObject({ title: "[시험] 강의실 신청", isDraft: true, kind: "form", creatorId: colleague.userId, board: String(colleagueBoard._id) });
    expect(body.form.fields.map((field) => field._id).filter((id) => /^field-/.test(id))).toEqual([]);
    expect(body.form.fields.find((field) => field.type === "approval").approvalLine.steps.map(({ label, mode, approver }) => ({ label, mode, approver }))).toEqual([
      { label: "담당", mode: "pick", approver: undefined },
      { label: "부장", mode: "fixed", approver: undefined },
    ]);
    expect(body.form.fields.some((field) => field.attachments?.length)).toBe(false);
    expect(body.form.settings.openAt).toBeUndefined();
    expect(await AltSheet(EVAL_ACADEMY).countDocuments({ form: body.form._id })).toBe(1);
  });

  test("조건부 표시는 새 칸 id로 이어진다", async () => {
    const original = await AltForm(EVAL_ACADEMY).create({ board: board._id, school: board.school, creator: teacher._id, title: "[시험] 조퇴·외출 신청", fields: conditionalFields() });
    const saved = (await saveActivity(teacher, original._id)).body.template;
    const { body } = await call(templates.apply, teacher, { params: { _id: saved._id }, body: { board: String(board._id), title: "새 이름" } });
    expect(body.form.title).toBe("새 이름");
    expect(body.form.fields[1].displayCondition.conditions[0].fieldId).toBe(body.form.fields[0]._id);
    expect(body.form.fields[0]._id).not.toBe("field-kind");
  });

  test("요일마다 설정은 받는 쪽이 기간을 넣으면 켜지고, 넣지 않으면 꺼진다", async () => {
    const original = await storeActivity(discussionForm());
    const saved = (await saveActivity(teacher, original._id)).body.template;
    const without = await call(templates.apply, teacher, { params: { _id: saved._id }, body: { board: String(board._id) } });
    expect(without.body.form.settings.weekdaySchedule).toBeUndefined();
    const withPeriod = await call(templates.apply, teacher, { params: { _id: saved._id }, body: { board: String(board._id), openAt: "2032-03-01T00:00:00.000Z", closeAt: "2032-03-26T09:00:00.000Z" } });
    expect(withPeriod.body.form.settings.weekdaySchedule).toMatchObject({ enabled: true, daysOfWeek: [1, 4], startTime: "09:00", endTime: "17:00" });
    expect(withPeriod.body.form.settings.openAt).toBe("2032-03-01T00:00:00.000Z");
    expect((await call(templates.apply, teacher, { params: { _id: saved._id }, body: { board: String(board._id), openAt: "어제" } })).status).toBe(400);
  });

  test("활동을 만들 수 없는 보드에는 적용할 수 없다", async () => {
    const original = await storeActivity(discussionForm());
    const saved = (await saveActivity(teacher, original._id, { scope: "school" })).body.template;
    expect((await call(templates.apply, colleague, { params: { _id: saved._id }, body: { board: String(board._id) } })).status).toBe(403);
    expect((await call(templates.apply, colleague, { params: { _id: saved._id }, body: {} })).status).toBe(400);
    expect((await call(templates.apply, colleague, { params: { _id: saved._id }, body: { board: String(oid()) } })).status).toBe(404);
  });
});

describe("학원 안 사람 정보(같은 학원에서 다시 쓸 때 되살린다)", () => {
  /** 시험 자료의 지어낸 사람(tests/fixtures: person(n))을 이 학원의 계정으로 넣는다. */
  const addAccount = (n, extra = {}) =>
    User(EVAL_ACADEMY).collection.insertOne({ _id: new mongoose.Types.ObjectId(`00000000000000000000000${n}`), userId: `sample-teacher-0${n}`, userName: `시험교사0${n}`, isActive: true, ...extra });
  const approvalOf = (form) => form.fields.find((field) => field.type === "approval").approvalLine.steps.map(({ label, mode, approver }) => ({ label, mode, userId: approver?.userId, userName: approver?.userName }));
  const readersOf = (form) => form.fields.find((field) => field.type === "circulation").circulation.users.map((one) => one.userId);
  let saved;
  beforeEach(async () => {
    await User(EVAL_ACADEMY).deleteMany({});
    const original = await storeActivity(reservationForm(EVAL_ACADEMY));
    saved = (await saveActivity(teacher, original._id, { scope: "school" })).body.template;
  });
  const applyBy = (user, target = board) => call(templates.apply, user, { params: { _id: saved._id }, body: { board: String(target._id) } });

  test("본문에는 사람이 없고, 사람 정보는 따로 보관되며 API로 나가지 않는다", async () => {
    const stored = await Template.findById(saved._id).select("+localPeople").lean();
    expect(JSON.stringify(stored.payload)).not.toMatch(/sample-teacher-0|시험교사0/);
    expect(Object.keys(stored.localPeople.groups)).toEqual(["group-facility", "group-notice"]);
    expect(JSON.stringify(stored.localPeople)).toContain("sample-teacher-01");
    expect(saved).not.toHaveProperty("localPeople");
    expect(JSON.stringify((await call(templates.find, colleague)).body)).not.toMatch(/localPeople|sample-teacher-0|시험교사0/);
    expect(JSON.stringify((await call(templates.findOne, colleague, { params: { _id: saved._id } })).body)).not.toMatch(/localPeople|sample-teacher-0|시험교사0/);
    expect(await Template.findById(saved._id).lean()).not.toHaveProperty("localPeople");
  });

  test("지금도 학원에 있는 계정은 결재자·회람 대상·결재 그룹에 되살아난다(이름은 지금 이름으로)", async () => {
    await addAccount(1, { userName: "개명한교사01" });
    await addAccount(2);
    await addAccount(3);
    const { status, body } = await applyBy(teacher);
    expect(status).toBe(200);
    expect(approvalOf(body.form)).toEqual([
      { label: "담당", mode: "pick", userId: undefined, userName: undefined },
      { label: "부장", mode: "fixed", userId: "sample-teacher-01", userName: "개명한교사01" },
    ]);
    expect(readersOf(body.form)).toEqual(["sample-teacher-02", "sample-teacher-03"]);
    expect(body.form.approvalGroups.map((group) => group.members.map((member) => `${member.label}:${member.user.userId}`))).toEqual([["주 담당:sample-teacher-01", "부 담당:sample-teacher-02"], [":sample-teacher-03"]]);
    expect(body.people).toEqual({ restored: 6, missing: 0 });
    expect(body.form.isDraft).toBe(true);
  });

  test("떠났거나 꺼진 계정, 아이디가 달라진 계정은 되살리지 않고 수를 알린다", async () => {
    await addAccount(1, { isActive: false });
    await addAccount(2, { userId: "someone-else" });
    await addAccount(3);
    const { body } = await applyBy(teacher);
    expect(approvalOf(body.form)[1]).toEqual({ label: "부장", mode: "fixed", userId: undefined, userName: undefined });
    expect(readersOf(body.form)).toEqual(["sample-teacher-03"]);
    expect(body.form.approvalGroups.map((group) => group.members.length)).toEqual([0, 1]);
    expect(body.people).toEqual({ restored: 2, missing: 4 });
  });

  test("다른 학원에서는 되살리지 않는다(보이는 범위가 넓어져도 사람 정보는 만든 학원 안에만)", async () => {
    await addAccount(1);
    const { payloadForApply } = require("../../src/services/templates.js");
    const template = await Template.findById(saved._id).select("+localPeople").lean();
    const result = await payloadForApply(outsider, template);
    expect(result).toEqual({ portable: template.payload, restored: 0, missing: 0 });
    expect(JSON.stringify(result.portable)).not.toMatch(/sample-teacher-0|시험교사0/);
  });

  test("사람이 없는 활동은 사람 정보를 보관하지 않는다", async () => {
    const plainForm = await storeActivity(discussionForm());
    const { body } = await saveActivity(teacher, plainForm._id);
    expect(await Template.findById(body.template._id).select("+localPeople").lean()).not.toHaveProperty("localPeople");
    const applied = await call(templates.apply, teacher, { params: { _id: body.template._id }, body: { board: String(board._id) } });
    expect(applied.body.people).toEqual({ restored: 0, missing: 0 });
  });
});

describe("관리자 양식 템플릿", () => {
  const cell = (location) => ({ id: "c", type: "data", dataText: [{ tag: "DATA", location }, { "__reactFiber$abc": { a: 1 } }] });
  const storePrint = (title = "[시험] 생활기록부") =>
    Form(EVAL_ACADEMY).create({
      type: "print",
      title,
      userId: "sample-owner",
      userName: "시험관리자",
      permissionView: { teacher: true, exceptions: [{ user: oid(), userId: "sample-teacher-09", userName: "시험교사09", isAllowed: true }] },
      data: [{ id: "b1", type: "table", data: { columns: [1, 1], dataRepeat: { by: "samplehs//evaluation", index: 0 }, table: [[cell("samplehs//archive//인적사항//이름"), cell("samplehs/evaluation/1학기/점수")]] } }],
    });
  const savePrint = (user, formId, extra = {}) => call(templates.create, user, { body: { kind: "print", source: String(formId), ...extra } });
  const locationsOf = (form) => form.data[0].data.table[0].map((one) => one.dataText[0].location);
  let targetSchool;
  beforeEach(async () => {
    await Form(EVAL_ACADEMY).deleteMany({});
    const inserted = await School(EVAL_ACADEMY).collection.insertOne({ schoolId: `otherhs${Date.now() % 100000}`, schoolName: "받는학교" });
    targetSchool = await School(EVAL_ACADEMY).findById(inserted.insertedId).lean();
  });

  test("학교 관리자만 저장·적용하고, 관리자가 아닌 사람의 목록에는 나오지 않는다", async () => {
    const form = await storePrint();
    expect((await savePrint(teacher, form._id)).status).toBe(403);
    const saved = (await savePrint(admin, form._id, { scope: "school" })).body.template;
    expect(saved).toMatchObject({ kind: "print", scope: "school", academyId: EVAL_ACADEMY });
    expect(await listed(admin)).toEqual(["[시험] 생활기록부"]);
    expect(await listed(teacher)).toEqual([]);
    expect((await call(templates.find, teacher, { query: { kind: "print" } })).body.templates).toEqual([]);
    expect((await call(templates.apply, teacher, { params: { _id: saved._id }, body: { school: String(targetSchool._id) } })).status).toBe(403);
    expect((await call(templates.findOne, teacher, { params: { _id: saved._id } })).status).toBe(403);
    expect((await call(templates.findOne, admin, { params: { _id: saved._id } })).body.template.payload).toBeTruthy();
    expect((await call(templates.create, admin, { body: { kind: "syllabus", source: String(form._id) } })).status).toBe(404);
  });

  test("적용하면 학교 아이디 경로가 대상 학교의 것으로 바뀌고, 옛 표기와 내부 키가 정리된다", async () => {
    const form = await storePrint();
    const saved = (await savePrint(admin, form._id)).body.template;
    const payload = (await Template.findById(saved._id).lean()).payload;
    expect(JSON.stringify(payload)).not.toMatch(/samplehs|__react|sample-owner|sample-teacher-09/);

    const { status, body } = await call(templates.apply, admin, { params: { _id: saved._id }, body: { school: String(targetSchool._id), title: "[시험] 받은 생활기록부" } });
    expect(status).toBe(200);
    expect(body.form).toMatchObject({ type: "print", title: "[시험] 받은 생활기록부", userId: admin.userId, archived: false });
    expect(locationsOf(body.form)).toEqual([`${targetSchool.schoolId}//archive//인적사항//이름`, `${targetSchool.schoolId}//evaluation//1학기/점수`]);
    expect(body.form.data[0].data.dataRepeat.by).toBe(`${targetSchool.schoolId}//evaluation`);
    expect(body.form.permissionView.exceptions).toEqual([]);
    expect(JSON.stringify(body.form)).not.toContain("__react");
  });

  test("대상 학교가 없거나 같은 이름이 있으면 만들지 않는다", async () => {
    const form = await storePrint();
    const saved = (await savePrint(admin, form._id)).body.template;
    expect(await call(templates.apply, admin, { params: { _id: saved._id }, body: {} })).toEqual({ status: 400, body: { message: "SCHOOL_REQUIRED" } });
    expect((await call(templates.apply, admin, { params: { _id: saved._id }, body: { school: String(oid()) } })).status).toBe(404);
    expect(await call(templates.apply, admin, { params: { _id: saved._id }, body: { school: String(targetSchool._id) } })).toEqual({ status: 409, body: { message: "TITLE_IN_USE" } });
    expect(await Form(EVAL_ACADEMY).countDocuments({})).toBe(1);
  });

  test("복제도 같은 변환기를 거친다: 학교 아이디는 그대로, 옛 표기와 내부 키는 정리", async () => {
    const form = await storePrint();
    const { status, body } = await call(forms.copy, admin, { params: { _id: String(form._id) } });
    expect(status).toBe(200);
    expect(body.form).toMatchObject({ type: "print", title: "[시험] 생활기록부의 사본", userId: admin.userId });
    expect(locationsOf(body.form)).toEqual(["samplehs//archive//인적사항//이름", "samplehs//evaluation//1학기/점수"]);
    expect(JSON.stringify(body.form)).not.toContain("__react");
    expect(body.form.permissionView.exceptions).toEqual([]);
  });
});

describe("보드 활동 복제(같은 변환기)", () => {
  test("모델의 칸·설정 키와 변환기의 목록이 같다(한쪽에만 더하면 떨어진다)", () => {
    const schema = AltForm(EVAL_ACADEMY).schema;
    expect(Object.keys(schema.path("fields").schema.paths).filter((key) => key !== "_id").sort()).toEqual([...FIELD_KEYS, ...FIELD_KEYS_LEFT].sort());
    const settingKeys = new Set(Object.keys(schema.path("settings").schema.paths).map((key) => key.split(".")[0]));
    expect([...settingKeys].sort()).toEqual([...SETTING_KEYS].sort());
  });

  test("사람 정보·첨부·날짜·멤버 제한을 그대로 옮기고, 칸 id와 조건부 표시를 새로 잇는다", async () => {
    const file = reservationForm(EVAL_ACADEMY);
    const member = { user: oid(), userId: "sample-student-01", userName: "시험학생01" };
    const original = await storeActivity({ ...file, fields: [...file.fields, ...conditionalFields()] }, { members: { groups: {}, users: [member] }, writers: { groups: { manager: true }, users: [] } });
    const target = await Board(EVAL_ACADEMY).create({ school: board.school, schoolId: "samplehs", schoolName: "시험학교", name: "[시험] 복제 받을 보드", slug: `clone-${oid()}`, creator: colleague._id });

    const { form, sheet } = await cloneAltFormToBoard(EVAL_ACADEMY, original, target, colleague, { forceDraft: true, title: "복제본" });
    const cloned = plain(form);
    expect(cloned).toMatchObject({ title: "복제본", isDraft: true, kind: "form", board: String(target._id), creatorId: colleague.userId, sheet: String(sheet._id) });
    expect(cloned.fields.find((field) => field.type === "approval").approvalLine.steps[1].approver).toMatchObject({ userId: "sample-teacher-01", userName: "시험교사01" });
    expect(cloned.fields.find((field) => field.type === "circulation").circulation.users.map((one) => one.userId)).toEqual(["sample-teacher-02", "sample-teacher-03"]);
    expect(cloned.approvalGroups[0].members[0].user).toMatchObject({ userId: "sample-teacher-01" });
    expect(cloned.fields[0].attachments[0].key).toBe(`${EVAL_ACADEMY}/forms/sample-room-rules.pdf`);
    expect(cloned.settings).toMatchObject({ openAt: "2031-03-02T00:00:00.000Z", closeAt: "2031-07-18T08:00:00.000Z" });
    expect(cloned.members.users).toEqual([expect.objectContaining({ user: String(member.user), userId: "sample-student-01" })]);
    expect(cloned.writers.groups).toMatchObject({ manager: true });

    const originalIds = plain(original).fields.map((field) => field._id);
    expect(cloned.fields.map((field) => field._id).filter((id) => originalIds.includes(id))).toEqual([]);
    const kindField = cloned.fields.find((field) => field.label === "신청 종류");
    expect(cloned.fields.find((field) => field.label === "돌아오는 시각").displayCondition.conditions[0].fieldId).toBe(kindField._id);
  });
});
