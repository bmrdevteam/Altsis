/**
 * 공개 템플릿(#2801): 보드 활동·관리자 양식의 「전체」 공개, 공개 요청, 이름 검사 문턱, 언어를 메모리 Mongo로 본다.
 * 가장 중요한 시험은 「소유자가 아닌 사람은 『전체』로 올릴 수 없다」, 「『전체』로 나가는 본문에 사람 정보가 없다」,
 * 「이름 검사가 지어낸 사용자 이름·전화번호를 찾는다」, 「다른 학원의 『우리 학교』는 여전히 보이지 않는다」다.
 * 자료는 지어낸 것만 쓴다(tests/fixtures/templateRoundTripForms.js, templatePackSample.js).
 */
jest.mock("../../src/models/Template.js", () => require("../helpers/rootTemplateModel.js").mockTemplateModule());
// 알림 모듈은 웹소켓·수강 컨트롤러까지 불러와 jest가 읽지 못한다(templateStoreDb.test.js와 같은 처리).
jest.mock("../../src/services/notifications.js", () => ({ isBoardNotificationEnabled: async () => false }));
jest.mock("../../src/services/formAiChat.js", () => ({
  ...jest.requireActual("../../src/services/formAiChat.js"),
  assertNewAiChatFieldsAllowed: async () => {},
}));

import { AltForm, Board, Form, User } from "../../src/models/index.js";
import * as templateHandlers from "../../src/controllers/templates.js";
import * as sharing from "../../src/controllers/templateSharing.js";
import { reservationForm } from "../fixtures/templateRoundTripForms.js";
import { HOME, OTHER, addSchool, call, oid, owner, packWorld, person } from "../helpers/packWorld.js";

const templates = { ...templateHandlers, ...sharing };
const world = packWorld();
/** 원본 학원의 사람. 학원 밖으로 나가는 응답·문서에 있으면 안 된다(결재자·회람 대상, 만든 사람). */
const HOME_PEOPLE = /sample-teacher-0|시험교사0|sample-teacher-11|시험 sample-teacher-11|localPeople|createdBy/;

let teacher;
let colleague;
let admin;
let outsider;
let board;
let otherBoard;

beforeEach(async () => {
  await AltForm(HOME).deleteMany({});
  await AltForm(OTHER).deleteMany({});
  teacher = person(HOME, "sample-teacher-11", "member");
  colleague = person(HOME, "sample-teacher-12", "member");
  admin = person(HOME, "sample-admin", "admin");
  outsider = person(OTHER, "other-teacher", "member");
  board = await Board(HOME).create({ school: oid(), schoolId: "samplehs", schoolName: "시험학교", name: "[시험] 공개 보드", slug: `public-${oid()}`, creator: teacher._id });
  otherBoard = await Board(OTHER).create({ school: oid(), schoolId: "otherhs", schoolName: "다른학교", name: "[시험] 다른 학원 보드", slug: `other-${oid()}`, creator: outsider._id });
});

const storeActivity = (extra = {}) => {
  const file = reservationForm(HOME);
  return AltForm(HOME).create({ board: board._id, school: board.school, creator: teacher._id, creatorId: teacher.userId, creatorName: teacher.userName, ...file, fields: file.fields.map((field, index) => ({ _id: `field-${index}`, ...field })), ...extra });
};
const save = (user, body) => call(templates.create, user, { body });
const saveActivity = async (extra = {}, user = teacher) => save(user, { kind: "boardActivity", source: String((await storeActivity())._id), scope: "school", ...extra });
const savePrint = (extra = {}) => save(world.source.manager, { kind: "print", source: String(world.source.forms[0]._id), scope: "school", ...extra });
const setScope = (user, templateId, scope, extra = {}) => call(templates.updateScope, user, { params: { _id: String(templateId) }, body: { scope, ...extra } });
const request = (user, templateId, requested = true, extra = {}) => call(templates.updatePublishRequest, user, { params: { _id: String(templateId) }, body: { requested, ...extra } });
const listed = async (user, query = {}) => (await call(templates.find, user, { query })).body.templates.map((one) => `${one.kind}:${one.title}:${one.scope}`);
const stored = (templateId) => world.Template.findById(templateId).select("+localPeople").lean();
const applyToBoard = (user, templateId, target) => call(templates.apply, user, { params: { _id: String(templateId) }, body: { board: String(target._id) } });
/** 저장하고 공개 요청을 한 뒤 소유자가 올린다. */
const publishActivity = async () => {
  const { template } = (await saveActivity({ publishRequest: true })).body;
  const raised = await setScope(owner(), template._id, "global");
  if (raised.status !== 200) throw new Error(`publish failed: ${raised.status} ${raised.body.message}`);
  return raised.body.template;
};

describe("「전체」로 올리기", () => {
  test("소유자가 아닌 사람은 보드 활동·관리자 양식을 「전체」로 올릴 수 없다: 저장할 때 400, 바꾸기는 403", async () => {
    const source = String((await storeActivity())._id);
    expect((await save(teacher, { kind: "boardActivity", source, scope: "global" })).body).toEqual({ message: "SCOPE_INVALID" });
    expect((await savePrint({ scope: "global" })).status).toBe(400);
    const activity = (await saveActivity({ publishRequest: true })).body.template;
    const print = (await savePrint({ publishRequest: true })).body.template;
    for (const one of [activity, print]) {
      for (const user of [teacher, colleague, admin, world.source.manager, outsider, person(OTHER, "other-admin", "admin")]) {
        expect(await setScope(user, one._id, "global")).toEqual({ status: 403, body: { message: "PERMISSION_DENIED" } });
      }
      expect((await stored(one._id)).scope).toBe("school");
    }
  });

  test("소유자는 저장도 적용도 하지 못한다(403)", async () => {
    const source = String((await storeActivity())._id);
    expect((await save(owner(), { kind: "boardActivity", source })).status).toBe(403);
    const template = await publishActivity();
    expect((await applyToBoard(owner(), template._id, board)).status).toBe(403);
  });

  test("공개 요청이 온 것만 소유자에게 보이고, 소유자가 올리면 모든 학원에 보인다. 내리면 만든 학원의 「우리 학교」로 돌아간다", async () => {
    const quiet = (await saveActivity({ title: "요청 없는 활동" })).body.template;
    const asked = (await saveActivity({ title: "요청한 활동", publishRequest: true })).body.template;
    expect(asked.publishRequestedAt).toBeTruthy();
    expect(await listed(owner())).toEqual(["boardActivity:요청한 활동:school"]);
    expect((await call(templates.find, owner())).body.templates[0]).toMatchObject({ academyId: HOME, publishRequestedAt: expect.any(String) });
    expect((await setScope(owner(), quiet._id, "global")).status).toBe(404);
    expect(await listed(outsider)).toEqual([]);

    const raised = await setScope(owner(), asked._id, "global");
    expect(raised.body.template).toMatchObject({ scope: "global", kind: "boardActivity" });
    expect(raised.body.template).not.toHaveProperty("publishRequestedAt");
    expect(await listed(outsider)).toEqual(["boardActivity:요청한 활동:global"]);
    expect(await listed(outsider, { scope: "global" })).toEqual(["boardActivity:요청한 활동:global"]);
    expect(await listed(outsider, { scope: "private,school" })).toEqual([]);
    expect((await listed(teacher, { scope: "private,school" })).sort()).toEqual(["boardActivity:요청 없는 활동:school"]);

    expect((await setScope(owner(), asked._id, "school")).body.template.scope).toBe("school");
    expect(await listed(outsider)).toEqual([]);
    // 내린 것은 요청이 지워져 소유자의 목록에서도 빠진다.
    expect(await listed(owner())).toEqual([]);
    expect((await listed(teacher)).sort()).toEqual(["boardActivity:요청 없는 활동:school", "boardActivity:요청한 활동:school"]);
  });

  test("「전체」 관리자 양식은 다른 학원의 학교 관리자에게만 보이고, 「전체」 템플릿은 소유자만 지운다", async () => {
    const print = (await savePrint({ publishRequest: true })).body.template;
    await setScope(owner(), print._id, "global");
    const otherSchool = await addSchool(OTHER);
    const manager = person(OTHER, "other-manager", "manager", [otherSchool]);
    expect(await listed(manager)).toEqual(["print:[시험] 생활기록부:global"]);
    expect(await listed(outsider)).toEqual([]);
    expect((await call(templates.findOne, outsider, { params: { _id: print._id } })).status).toBe(403);
    const applied = await call(templates.apply, manager, { params: { _id: print._id }, body: { school: String(otherSchool._id) } });
    expect(applied.status).toBe(200);
    expect(JSON.stringify(await Form(OTHER).find({}).lean())).not.toMatch(/samplehs|sample-owner|시험관리자|sample-teacher-09/);
    for (const user of [world.source.manager, admin, manager]) expect((await call(templates.remove, user, { params: { _id: print._id } })).status).toBe(403);
    expect((await call(templates.remove, owner(), { params: { _id: print._id } })).status).toBe(200);
  });
});

describe("보이는 범위", () => {
  test("다른 학원의 「우리 학교」는 여전히 보이지 않는다(공개 요청을 했어도 목록에 없고 내용 보기·적용·요청·삭제는 404)", async () => {
    const asked = (await saveActivity({ publishRequest: true })).body.template;
    const print = (await savePrint({ publishRequest: true })).body.template;
    const otherSchool = await addSchool(OTHER);
    for (const user of [outsider, person(OTHER, "other-admin", "admin"), person(OTHER, "other-manager", "manager", [otherSchool])]) {
      expect(await listed(user)).toEqual([]);
      for (const one of [asked, print]) {
        expect((await call(templates.findOne, user, { params: { _id: one._id } })).status).toBe(404);
        expect((await applyToBoard(user, one._id, otherBoard)).status).toBe(404);
        expect((await request(user, one._id, false)).status).toBe(404);
        expect((await call(templates.remove, user, { params: { _id: one._id } })).status).toBe(404);
      }
    }
    expect(await AltForm(OTHER).countDocuments({})).toBe(0);
    expect((await stored(asked._id)).publishRequestedAt).toBeTruthy();
  });
});

describe("공개 요청", () => {
  test("만든 사람과 학원 관리자가 요청하고 거둔다. 다른 사람은 403, 「우리 학교」가 아니면 400", async () => {
    const shared = (await saveActivity()).body.template;
    expect(shared).not.toHaveProperty("publishRequestedAt");
    expect((await request(colleague, shared._id)).status).toBe(403);
    expect((await request(teacher, shared._id)).body.template.publishRequestedAt).toBeTruthy();
    expect((await request(admin, shared._id, false)).body.template).not.toHaveProperty("publishRequestedAt");
    expect((await request(admin, shared._id)).status).toBe(200);
    expect((await request(teacher, shared._id, "yes")).body).toEqual({ message: "REQUESTED_INVALID" });

    const mine = (await saveActivity({ scope: "private" })).body.template;
    expect((await request(teacher, mine._id)).body).toEqual({ message: "SCOPE_INVALID" });
    expect((await saveActivity({ scope: "private", publishRequest: true })).body).toEqual({ message: "SCOPE_INVALID" });
  });

  test("소유자는 요청을 거절할 수만 있다(거절하면 목록에서 빠지고 학원에는 그대로 남는다)", async () => {
    const asked = (await saveActivity({ publishRequest: true })).body.template;
    expect((await request(owner(), asked._id, true)).status).toBe(403);
    const declined = await request(owner(), asked._id, false);
    expect(declined.status).toBe(200);
    expect(JSON.stringify(declined.body)).not.toMatch(HOME_PEOPLE);
    expect(await listed(owner())).toEqual([]);
    expect(await listed(teacher)).toEqual(["boardActivity:[시험] 강의실 신청:school"]);
    expect((await request(owner(), asked._id, false)).status).toBe(404);
  });
});

describe("사람 정보", () => {
  test("「전체」로 나가는 본문에 사람 정보가 없다: 올리면 문서에서 localPeople이 지워지고, 다른 학원·소유자가 받는 응답과 적용한 활동에 원본 학원의 사람이 없다", async () => {
    const saved = (await saveActivity({ publishRequest: true })).body.template;
    expect(JSON.stringify((await stored(saved._id)).localPeople)).toContain("sample-teacher-01");
    const requested = [await call(templates.find, owner()), await call(templates.findOne, owner(), { params: { _id: saved._id } })];
    const raised = await setScope(owner(), saved._id, "global");
    const inStore = await stored(saved._id);
    expect(inStore).not.toHaveProperty("localPeople");
    expect(JSON.stringify(inStore.payload)).not.toMatch(HOME_PEOPLE);

    const seen = [
      ...requested,
      raised,
      await call(templates.find, owner()),
      await call(templates.findOne, owner(), { params: { _id: saved._id } }),
      await call(templates.find, outsider),
      await call(templates.find, outsider, { query: { kind: "boardActivity", scope: "global", locale: "ko" } }),
      await call(templates.findOne, outsider, { params: { _id: saved._id } }),
      await applyToBoard(outsider, saved._id, otherBoard),
    ];
    for (const { status, body } of seen) {
      expect(status).toBe(200);
      expect(JSON.stringify(body)).not.toMatch(HOME_PEOPLE);
    }
    expect(seen[7].body.template.payload.fields.length).toBeGreaterThan(10);
    expect(seen[8].body.people).toEqual({ restored: 0, missing: 0 });
    const made = await AltForm(OTHER).find({}).lean();
    expect(made).toHaveLength(1);
    expect(made[0].isDraft).toBe(true);
    expect(JSON.stringify(made)).not.toMatch(/sample-teacher-0|시험교사0|sample-teacher-11/);
  });

  test("올린 뒤에 localPeople이 다시 생겼더라도(다른 길로 저장) 학원 밖으로는 나가지 않는다", async () => {
    const template = await publishActivity();
    await world.Template.updateOne({ _id: template._id }, { $set: { localPeople: { approvers: [{ user: String(oid()), userId: "sample-teacher-01", userName: "시험교사01" }] } } });
    for (const user of [outsider, owner()]) {
      expect(JSON.stringify((await call(templates.findOne, user, { params: { _id: template._id } })).body)).not.toMatch(HOME_PEOPLE);
    }
    expect((await applyToBoard(outsider, template._id, otherBoard)).body.people).toEqual({ restored: 0, missing: 0 });
    expect(JSON.stringify(await AltForm(OTHER).find({}).lean())).not.toMatch(/sample-teacher-0|시험교사0/);
  });
});

describe("이름 검사", () => {
  const WITH_PEOPLE = { description: "문의: 가람솔 선생님(010-1234-5678), 담당 sample-clerk-7" };
  const FOUND = ["userName:가람솔", "phone:010-1234-5678", "userId:sample-clerk-7"];
  const foundIn = (body) => body.nameCheck.findings.map((one) => `${one.type}:${one.text}`);
  beforeEach(async () => {
    await User(HOME).collection.insertMany([
      { userId: "sample-teacher-77", userName: "가람솔" },
      { userId: "sample-clerk-7", userName: "나루터" },
    ]);
    await User(OTHER).collection.insertOne({ userId: "other-teacher-1", userName: "모임" });
  });

  test("「우리 학교」로 저장하기 전에 지어낸 사용자 이름·아이디·전화번호를 찾아 보여 주고, 그대로 진행을 고르면 저장한다", async () => {
    const stopped = await saveActivity(WITH_PEOPLE);
    expect(stopped.status).toBe(409);
    expect(stopped.body.message).toBe("TEMPLATE_NAME_CHECK_FOUND");
    expect(foundIn(stopped.body)).toEqual(FOUND);
    expect(stopped.body.nameCheck.total).toBe(3);
    // 설명은 템플릿의 설명이자 본문의 설명이다. 같은 글을 두 번 세지 않는다.
    expect(stopped.body.nameCheck.findings.map((one) => one.count)).toEqual([1, 1, 1]);
    expect(await world.Template.countDocuments({})).toBe(0);

    const kept = await saveActivity({ ...WITH_PEOPLE, acceptNameCheck: true });
    expect(kept.status).toBe(200);
    expect(await world.Template.countDocuments({})).toBe(1);
  });

  test("사람 정보가 없으면 묻지 않고, 「나만」은 검사하지 않는다. 다른 학원 사용자의 이름은 찾지 않는다", async () => {
    // 본문에 「모임 이름」 칸이 있다. 「모임」은 다른 학원 사용자의 이름이다.
    expect((await saveActivity()).status).toBe(200);
    expect((await saveActivity({ ...WITH_PEOPLE, scope: "private" })).status).toBe(200);
  });

  test("본문(안내 칸의 글, 선택지)에 든 이름도 찾는다", async () => {
    const file = reservationForm(HOME);
    const fields = file.fields.map((field, index) => ({ _id: `field-${index}`, ...field }));
    fields[0].content = "담당: 나루터 선생님";
    fields[5].options = ["1교시", "가람솔 교시"];
    const form = await storeActivity({ fields });
    const stopped = await save(teacher, { kind: "boardActivity", source: String(form._id), scope: "school" });
    expect(stopped.status).toBe(409);
    expect(stopped.body.nameCheck.findings.map((one) => `${one.type}:${one.text}:${one.where}`)).toEqual(["userName:나루터:신청 안내", "userName:가람솔:교시"]);
  });

  test("이미 저장한 것을 공개 요청할 때와 소유자가 「전체」로 올릴 때도 같은 검사 결과가 보인다", async () => {
    const mine = (await saveActivity({ ...WITH_PEOPLE, acceptNameCheck: true })).body.template;
    const asked = await request(teacher, mine._id);
    expect(asked.status).toBe(409);
    expect(foundIn(asked.body)).toEqual(FOUND);
    expect((await stored(mine._id)).publishRequestedAt).toBeUndefined();
    expect((await request(teacher, mine._id, true, { acceptNameCheck: true })).status).toBe(200);

    const raise = await setScope(owner(), mine._id, "global");
    expect(raise.status).toBe(409);
    expect(raise.body.nameCheck).toEqual(asked.body.nameCheck);
    expect((await stored(mine._id)).scope).toBe("school");
    expect(await listed(outsider)).toEqual([]);
    expect((await setScope(owner(), mine._id, "global", { acceptNameCheck: true })).status).toBe(200);
    // 내리기와 요청 거두기는 검사하지 않는다.
    expect((await setScope(owner(), mine._id, "school")).status).toBe(200);
  });

  test("꾸러미와 관리자 양식도 같은 문턱을 거친다", async () => {
    await User(HOME).collection.insertOne({ userId: "sample-clerk-8", userName: "생활기록부" });
    expect((await savePrint()).status).toBe(409);
    const pack = await world.createPack();
    expect(pack.status).toBe(409);
    expect(pack.body.nameCheck.findings.some((one) => one.text === "생활기록부")).toBe(true);
    expect((await world.createPack({ acceptNameCheck: true })).status).toBe(200);
    expect((await world.createPack({ scope: "private" })).status).toBe(200);
  });
});

describe("언어", () => {
  test("템플릿의 locale로 목록을 가른다. 모르는 언어는 400", async () => {
    const ko = await publishActivity();
    const en = (await saveActivity({ title: "[Sample] Room request", publishRequest: true })).body.template;
    await world.Template.updateOne({ _id: en._id }, { $set: { locale: "en" } });
    await setScope(owner(), en._id, "global");
    expect(ko.locale).toBe("ko");
    expect(await listed(outsider, { scope: "global", locale: "ko" })).toEqual(["boardActivity:[시험] 강의실 신청:global"]);
    expect(await listed(outsider, { scope: "global", locale: "en" })).toEqual(["boardActivity:[Sample] Room request:global"]);
    expect(await listed(outsider, { scope: "global" })).toHaveLength(2);
    expect((await call(templates.find, outsider, { query: { locale: "xx" } })).body).toEqual({ message: "LOCALE_INVALID" });
  });
});
