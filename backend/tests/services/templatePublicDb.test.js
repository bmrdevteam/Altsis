/**
 * 공개 템플릿(#2801, 규칙은 #2818): 누구나 「전체」로 바로 저장하기, 작성자와 수정, 삭제 권한, 이름 검사 문턱, 언어를 메모리 Mongo로 본다.
 * 가장 중요한 시험은 「누구나 『전체』로 저장할 수 있다」, 「다른 학원 사람은 지우지 못하고 작성자·작성자 학원 관리자·소유자는 지운다」,
 * 「작성자만 고친다」, 「내용 바꾸기 뒤 버전이 오른다」, 「『전체』로 나가는 본문에 사람 정보가 없다」, 「다른 학원의 『아카데미』는 여전히 보이지 않는다」다.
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
import * as edits from "../../src/controllers/templateEdit.js";
import * as files from "../../src/controllers/templateFiles.js";
import { clearPublishRequests } from "../../src/services/templates.js";
import { reservationForm } from "../fixtures/templateRoundTripForms.js";
import { HOME, OTHER, addSchool, call, oid, owner, packWorld, person } from "../helpers/packWorld.js";

const templates = { ...templateHandlers, ...edits, ...files };
const world = packWorld();
const AUTHOR_NAME = "한누리";
/**
 * 원본 학원의 사람과 학원. 학원 밖으로 나가는 응답·문서에 있으면 안 된다:
 * 결재자·회람 대상, 작성자의 계정(아이디·번호), 학원 안 사람 정보 칸, 학원의 식별자. 작성자의 이름만 나간다.
 */
const HOME_PEOPLE = /sample-teacher-0|시험교사0|sample-teacher-11|localPeople|"createdBy"|"academyId"/;

let teacher;
let colleague;
let admin;
let outsider;
let otherAdmin;
let board;
let otherBoard;

beforeEach(async () => {
  await AltForm(HOME).deleteMany({});
  await AltForm(OTHER).deleteMany({});
  teacher = { ...person(HOME, "sample-teacher-11", "member"), userName: AUTHOR_NAME };
  colleague = person(HOME, "sample-teacher-12", "member");
  admin = person(HOME, "sample-admin", "admin");
  outsider = person(OTHER, "other-teacher", "member");
  otherAdmin = person(OTHER, "other-admin", "admin");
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
const edit = (user, templateId, body = {}) => call(templates.update, user, { params: { _id: String(templateId) }, body });
const remove = (user, templateId) => call(templates.remove, user, { params: { _id: String(templateId) } });
const found = async (user, query = {}) => (await call(templates.find, user, { query })).body.templates;
const listed = async (user, query = {}) => (await found(user, query)).map((one) => `${one.kind}:${one.title}:${one.scope}`);
const stored = (templateId) => world.Template.findById(templateId).select("+localPeople").lean();
const applyToBoard = (user, templateId, target) => call(templates.apply, user, { params: { _id: String(templateId) }, body: { board: String(target._id) } });
/** 작성자가 보드 활동을 「전체」로 바로 저장한다. */
const publishActivity = async (extra = {}) => {
  const saved = await saveActivity({ scope: "global", ...extra });
  if (saved.status !== 200) throw new Error(`publish failed: ${saved.status} ${saved.body.message}`);
  return saved.body.template;
};

describe("「전체」로 저장하기", () => {
  test("누구나 「전체」로 저장할 수 있다: 승인 없이 바로 모든 학원에 보인다(보드 활동·관리자 양식·꾸러미)", async () => {
    expect(await listed(outsider)).toEqual([]);
    const activity = await publishActivity();
    expect(activity).toMatchObject({ scope: "global", kind: "boardActivity", revision: 1 });
    expect(await listed(outsider)).toEqual(["boardActivity:[시험] 강의실 신청:global"]);
    expect(await listed(outsider, { scope: "global" })).toEqual(["boardActivity:[시험] 강의실 신청:global"]);
    expect(await listed(outsider, { scope: "private,school" })).toEqual([]);
    expect(await listed(owner())).toEqual(["boardActivity:[시험] 강의실 신청:global"]);

    expect((await savePrint({ scope: "global" })).status).toBe(200);
    expect((await world.createPack({ scope: "global" })).status).toBe(200);
    const otherSchool = await addSchool(OTHER);
    const manager = person(OTHER, "other-manager", "manager", [otherSchool]);
    expect((await listed(manager)).sort()).toEqual(["boardActivity:[시험] 강의실 신청:global", "pack:[시험] 프로젝트 학교 방식:global", "print:[시험] 생활기록부:global"]);
  });

  test("모르는 범위는 400이고, 옛 공개 요청 값은 읽지 않는다(요청 표시가 생기지 않는다)", async () => {
    const source = String((await storeActivity())._id);
    expect((await save(teacher, { kind: "boardActivity", source, scope: "everyone" })).body).toEqual({ message: "SCOPE_INVALID" });
    const saved = (await saveActivity({ publishRequest: true })).body.template;
    expect(saved.scope).toBe("school");
    expect(await stored(saved._id)).not.toHaveProperty("publishRequestedAt");
  });

  test("소유자는 저장도 적용도 수정도 하지 못한다(403)", async () => {
    const source = String((await storeActivity())._id);
    expect((await save(owner(), { kind: "boardActivity", source })).status).toBe(403);
    const template = await publishActivity();
    expect((await applyToBoard(owner(), template._id, board)).status).toBe(403);
    expect((await edit(owner(), template._id, { title: "소유자가 고친 이름" })).status).toBe(403);
  });

  test("「전체」 관리자 양식은 다른 학원의 학교 관리자에게만 보이고 적용된다", async () => {
    const print = (await savePrint({ scope: "global" })).body.template;
    const otherSchool = await addSchool(OTHER);
    const manager = person(OTHER, "other-manager", "manager", [otherSchool]);
    expect(await listed(manager)).toEqual(["print:[시험] 생활기록부:global"]);
    expect(await listed(outsider)).toEqual([]);
    expect((await call(templates.findOne, outsider, { params: { _id: print._id } })).status).toBe(403);
    const applied = await call(templates.apply, manager, { params: { _id: print._id }, body: { school: String(otherSchool._id) } });
    expect(applied.status).toBe(200);
    expect(JSON.stringify(await Form(OTHER).find({}).lean())).not.toMatch(/samplehs|sample-owner|시험관리자|sample-teacher-09/);
  });
});

describe("지우기", () => {
  test("「전체」 템플릿: 다른 학원 사람은 지우지 못하고(403), 작성자·작성자 학원의 학원 관리자·소유자는 지운다", async () => {
    const otherSchool = await addSchool(OTHER);
    const strangers = [outsider, otherAdmin, person(OTHER, "other-manager", "manager", [otherSchool]), colleague];
    for (const remover of [teacher, admin, owner()]) {
      const template = await publishActivity();
      for (const user of strangers) expect(await remove(user, template._id)).toEqual({ status: 403, body: { message: "PERMISSION_DENIED" } });
      expect(await stored(template._id)).toBeTruthy();
      expect((await remove(remover, template._id)).status).toBe(200);
      expect(await stored(template._id)).toBeNull();
    }
  });

  test("지울 수 있는지가 응답에 실린다: 화면은 그 값대로 「삭제」를 보인다", async () => {
    const template = await publishActivity();
    const canOf = async (user) => (await found(user)).find((one) => one._id === template._id).can;
    expect(await canOf(teacher)).toEqual({ edit: true, remove: true });
    expect(await canOf(admin)).toEqual({ edit: false, remove: true });
    expect(await canOf(colleague)).toEqual({ edit: false, remove: false });
    expect(await canOf(outsider)).toEqual({ edit: false, remove: false });
    expect(await canOf(otherAdmin)).toEqual({ edit: false, remove: false });
    expect(await canOf(owner())).toEqual({ edit: false, remove: true });
  });

  test("「아카데미」 템플릿은 작성자와 학원 관리자가, 「나만」은 작성자만 지운다. 소유자에게는 보이지 않는다(404)", async () => {
    const shared = (await saveActivity()).body.template;
    const mine = (await saveActivity({ scope: "private", title: "나만 쓰는 활동" })).body.template;
    expect((await remove(colleague, shared._id)).status).toBe(403);
    expect((await remove(owner(), shared._id)).status).toBe(404);
    expect((await remove(admin, mine._id)).status).toBe(404);
    expect((await remove(admin, shared._id)).status).toBe(200);
    expect((await remove(teacher, mine._id)).status).toBe(200);
  });
});

describe("작성자와 수정", () => {
  test("작성자 이름이 「전체」에서도 보인다. 다른 학원에는 이름만 나가고 계정·학원은 나가지 않는다", async () => {
    const template = await publishActivity();
    const [mine] = await found(teacher);
    expect(mine).toMatchObject({ createdByName: AUTHOR_NAME, createdBy: String(teacher._id), academyId: HOME });
    for (const user of [outsider, otherAdmin]) {
      const [seen] = await found(user);
      expect(seen.createdByName).toBe(AUTHOR_NAME);
      expect(seen).not.toHaveProperty("createdBy");
      expect(seen).not.toHaveProperty("academyId");
      const opened = (await call(templates.findOne, user, { params: { _id: template._id } })).body.template;
      expect(opened.createdByName).toBe(AUTHOR_NAME);
      expect(JSON.stringify(opened)).not.toMatch(HOME_PEOPLE);
    }
    // 소유자는 관리할 수 있게 학원을 본다. 계정은 보지 않는다.
    const [forOwner] = await found(owner());
    expect(forOwner).toMatchObject({ createdByName: AUTHOR_NAME, academyId: HOME });
    expect(forOwner).not.toHaveProperty("createdBy");
  });

  test("작성자만 고친다: 이름·설명·분류·공유 범위. 학원 관리자·동료·다른 학원·소유자는 403이고 아무것도 바뀌지 않는다", async () => {
    const template = await publishActivity();
    const before = await stored(template._id);
    for (const user of [admin, colleague, outsider, otherAdmin, owner()]) {
      expect(await edit(user, template._id, { title: "남이 고친 이름", scope: "private" })).toEqual({ status: 403, body: { message: "PERMISSION_DENIED" } });
    }
    expect(await stored(template._id)).toEqual(before);

    const edited = await edit(teacher, template._id, { title: "[시험] 강의실 신청 (고침)", description: "빈 강의실을 신청합니다.", category: "request", scope: "school" });
    expect(edited.status).toBe(200);
    expect(edited.body.template).toMatchObject({ title: "[시험] 강의실 신청 (고침)", description: "빈 강의실을 신청합니다.", category: "request", scope: "school", revision: 1, createdByName: AUTHOR_NAME });
    expect(edited.body.template).not.toHaveProperty("payload");
    expect((await stored(template._id)).payload).toEqual(before.payload);
    expect(await listed(outsider)).toEqual([]);
    // 준 칸만 바뀐다
    expect((await edit(teacher, template._id, { category: "survey" })).body.template).toMatchObject({ title: "[시험] 강의실 신청 (고침)", category: "survey", scope: "school" });
  });

  test("틀린 값은 400이고, 보이지 않는 템플릿은 404다", async () => {
    const template = (await saveActivity({ scope: "private" })).body.template;
    expect((await edit(teacher, template._id, { title: "  " })).body).toEqual({ message: "TITLE_INVALID" });
    expect((await edit(teacher, template._id, { title: "가".repeat(121) })).body).toEqual({ message: "TITLE_INVALID" });
    expect((await edit(teacher, template._id, { description: 7 })).body).toEqual({ message: "DESCRIPTION_INVALID" });
    expect((await edit(teacher, template._id, { category: "homework" })).body).toEqual({ message: "CATEGORY_INVALID" });
    expect((await edit(teacher, template._id, { scope: "everyone" })).body).toEqual({ message: "SCOPE_INVALID" });
    expect((await edit(teacher, template._id, { source: "not-an-id" })).body).toEqual({ message: "SOURCE_INVALID" });
    expect((await edit(colleague, template._id, { title: "남의 나만" })).status).toBe(404);
    expect((await edit(teacher, String(oid()), { title: "없는 것" })).status).toBe(404);
  });

  test("내용 바꾸기 뒤 버전이 오른다: 고른 활동의 본문으로 통째로 바뀌고, 이름만 고치면 버전은 그대로다", async () => {
    const template = (await saveActivity()).body.template;
    expect(template.revision).toBe(1);
    const fields = reservationForm(HOME).fields.slice(0, 3).map((field, index) => ({ _id: `next-${index}`, ...field }));
    const next = await storeActivity({ title: "[시험] 줄인 신청", fields });

    const replaced = await edit(teacher, template._id, { source: String(next._id) });
    expect(replaced.status).toBe(200);
    expect(replaced.body.template).toMatchObject({ title: "[시험] 강의실 신청", revision: 2 });
    expect((await stored(template._id)).payload.fields).toHaveLength(3);
    expect((await call(templates.findOne, colleague, { params: { _id: template._id } })).body.template).toMatchObject({ revision: 2 });

    expect((await edit(teacher, template._id, { title: "[시험] 줄인 신청" })).body.template.revision).toBe(2);
    expect((await edit(teacher, template._id, { source: String(next._id) })).body.template.revision).toBe(3);
    // 칸이 없는 옛 문서는 1로 보고, 바꾸면 2가 된다
    await world.Template.collection.updateOne({ _id: (await stored(template._id))._id }, { $unset: { revision: "" } });
    expect((await found(teacher))[0].revision).toBeUndefined();
    expect((await edit(teacher, template._id, { source: String(next._id) })).body.template.revision).toBe(2);
  });

  test("내용 바꾸기는 같은 종류의 원본만 받는다. 남의 활동·없는 것·작성자가 아닌 사람은 거절한다", async () => {
    const template = (await saveActivity()).body.template;
    const before = await stored(template._id);
    expect((await edit(teacher, template._id, { source: String(world.source.forms[0]._id) })).status).toBe(404);
    expect((await edit(teacher, template._id, { source: String(oid()) })).status).toBe(404);
    expect((await edit(admin, template._id, { source: String((await storeActivity())._id) })).status).toBe(403);
    expect(await stored(template._id)).toEqual(before);

    const print = (await savePrint()).body.template;
    const printed = await edit(world.source.manager, print._id, { source: String(world.source.forms[0]._id) });
    expect(printed.body.template).toMatchObject({ kind: "print", revision: 2 });
  });

  test("꾸러미도 같은 규칙이다: 학교 관리자가 「전체」로 바로 올리고, 담을 것을 다시 골라 내용을 바꾼다", async () => {
    const pack = (await world.createPack({ scope: "global" })).body.template;
    expect(pack).toMatchObject({ kind: "pack", scope: "global", revision: 1 });
    const kept = world.source.school.formArchive.slice(0, 1).map((item) => item.label);
    const replaced = await edit(world.source.manager, pack._id, { school: String(world.source.school._id), formArchive: kept });
    expect(replaced.body.template).toMatchObject({ revision: 2, scope: "global" });
    const inStore = await stored(pack._id);
    expect(inStore.payload.formArchive.map((item) => item.label)).toEqual(kept);
    expect(inStore.payload.forms || []).toHaveLength(0);
    expect((await edit(world.source.manager, pack._id, { school: String(world.source.school._id) })).body).toEqual({ message: "PACK_REQUIRED" });
    expect((await edit(admin, pack._id, { title: "관리자가 고친 꾸러미" })).status).toBe(403);
    expect((await remove(otherAdmin, pack._id)).status).toBe(403);
    expect((await remove(admin, pack._id)).status).toBe(200);
  });
});

describe("보이는 범위", () => {
  test("다른 학원의 「아카데미」는 여전히 보이지 않는다(목록에 없고 내용 보기·적용·수정·삭제는 404)", async () => {
    const shared = (await saveActivity()).body.template;
    const print = (await savePrint()).body.template;
    const otherSchool = await addSchool(OTHER);
    for (const user of [outsider, otherAdmin, person(OTHER, "other-manager", "manager", [otherSchool])]) {
      expect(await listed(user)).toEqual([]);
      for (const one of [shared, print]) {
        expect((await call(templates.findOne, user, { params: { _id: one._id } })).status).toBe(404);
        expect((await applyToBoard(user, one._id, otherBoard)).status).toBe(404);
        expect((await edit(user, one._id, { title: "남의 것" })).status).toBe(404);
        expect((await remove(user, one._id)).status).toBe(404);
      }
    }
    expect(await AltForm(OTHER).countDocuments({})).toBe(0);
  });

  test("소유자에게는 「전체」만 보인다(학원의 「아카데미」·「나만」은 아니다)", async () => {
    await saveActivity({ title: "아카데미 활동" });
    await saveActivity({ title: "나만 활동", scope: "private" });
    await world.createPack();
    await publishActivity({ title: "전체 활동" });
    expect(await listed(owner())).toEqual(["boardActivity:전체 활동:global"]);
  });
});

describe("옛 공개 요청", () => {
  test("요청 표시가 남은 문서가 있어도 목록·내용 보기·적용·수정이 정상이고, 표시는 응답에 실리지 않는다", async () => {
    const template = (await saveActivity()).body.template;
    await world.Template.updateOne({ _id: template._id }, { $set: { publishRequestedAt: new Date("2026-12-01T00:00:00Z") } });
    expect(await listed(teacher)).toEqual(["boardActivity:[시험] 강의실 신청:school"]);
    expect(await listed(owner())).toEqual([]);
    const seen = [await call(templates.find, teacher), await call(templates.findOne, teacher, { params: { _id: template._id } }), await applyToBoard(teacher, template._id, board), await edit(teacher, template._id, { title: "[시험] 요청했던 활동" })];
    for (const { status, body } of seen) {
      expect(status).toBe(200);
      expect(JSON.stringify(body)).not.toContain("publishRequestedAt");
    }
  });

  test("뒷정리: 요청 표시만 지우고 템플릿은 그대로 둔다(범위·본문·고친 시각)", async () => {
    const asked = (await saveActivity({ title: "요청했던 활동" })).body.template;
    const quiet = (await saveActivity({ title: "요청 없던 활동" })).body.template;
    await world.Template.updateOne({ _id: asked._id }, { $set: { publishRequestedAt: new Date("2026-12-01T00:00:00Z") } }, { timestamps: false });
    const before = await stored(asked._id);
    const untouched = await stored(quiet._id);
    expect(await clearPublishRequests()).toBe(1);
    const { publishRequestedAt, ...rest } = before;
    expect(publishRequestedAt).toBeInstanceOf(Date);
    expect(await stored(asked._id)).toEqual(rest);
    expect(await stored(quiet._id)).toEqual(untouched);
    expect(await clearPublishRequests()).toBe(0);
  });
});

describe("사람 정보", () => {
  test("「전체」로 나가는 본문에 사람 정보가 없다: 「전체」로 저장하면 localPeople을 보관하지 않고, 다른 학원·소유자가 받는 응답과 적용한 활동에 원본 학원의 사람이 없다", async () => {
    const shared = (await saveActivity({ title: "아카데미에만 나눈 활동" })).body.template;
    expect(JSON.stringify((await stored(shared._id)).localPeople)).toContain("sample-teacher-01");

    const saved = await publishActivity();
    const inStore = await stored(saved._id);
    expect(inStore).not.toHaveProperty("localPeople");
    expect(JSON.stringify(inStore.payload)).not.toMatch(HOME_PEOPLE);

    const seen = [
      await call(templates.find, outsider),
      await call(templates.find, outsider, { query: { kind: "boardActivity", scope: "global", locale: "ko" } }),
      await call(templates.findOne, outsider, { params: { _id: saved._id } }),
      await call(templates.download, outsider, { params: { _id: saved._id } }),
      await applyToBoard(outsider, saved._id, otherBoard),
    ];
    for (const { status, body } of seen) {
      expect(status).toBe(200);
      expect(JSON.stringify(body)).not.toMatch(HOME_PEOPLE);
    }
    // 소유자에게는 관리할 학원만 더 보인다. 사람은 작성자 이름뿐이다.
    for (const { status, body } of [await call(templates.find, owner()), await call(templates.findOne, owner(), { params: { _id: saved._id } })]) {
      expect(status).toBe(200);
      expect(JSON.stringify(body)).not.toMatch(/sample-teacher-0|시험교사0|sample-teacher-11|localPeople|"createdBy"/);
    }
    expect(seen[2].body.template.payload.fields.length).toBeGreaterThan(10);
    expect(seen[4].body.people).toEqual({ restored: 0, missing: 0 });
    const made = await AltForm(OTHER).find({}).lean();
    expect(made).toHaveLength(1);
    expect(made[0].isDraft).toBe(true);
    expect(JSON.stringify(made)).not.toMatch(/sample-teacher-0|시험교사0|sample-teacher-11/);
  });

  test("범위를 「전체」로 바꾸면 localPeople이 지워지고, 「전체」에서 내용을 바꿔도 다시 생기지 않는다", async () => {
    const template = (await saveActivity()).body.template;
    expect((await stored(template._id)).localPeople).toBeTruthy();
    expect((await edit(teacher, template._id, { scope: "global" })).status).toBe(200);
    expect(await stored(template._id)).not.toHaveProperty("localPeople");
    expect((await edit(teacher, template._id, { source: String((await storeActivity())._id) })).body.template.revision).toBe(2);
    expect(await stored(template._id)).not.toHaveProperty("localPeople");
    // 다시 좁혀도 되살아나지 않는다. 좁힌 뒤 내용을 바꾸면 다시 담긴다(학원 안에서만 쓴다)
    await edit(teacher, template._id, { scope: "school" });
    expect(await stored(template._id)).not.toHaveProperty("localPeople");
    await edit(teacher, template._id, { source: String((await storeActivity())._id) });
    expect(JSON.stringify((await stored(template._id)).localPeople)).toContain("sample-teacher-01");
  });

  test("localPeople이 다시 생겼더라도(다른 길로 저장) 학원 밖으로는 나가지 않는다", async () => {
    const template = await publishActivity();
    await world.Template.updateOne({ _id: template._id }, { $set: { localPeople: { approvers: [{ user: String(oid()), userId: "sample-teacher-01", userName: "시험교사01" }] } } });
    for (const user of [outsider, owner()]) {
      expect(JSON.stringify((await call(templates.findOne, user, { params: { _id: template._id } })).body)).not.toMatch(/sample-teacher-0|시험교사0|localPeople/);
    }
    expect(JSON.stringify((await call(templates.findOne, teacher, { params: { _id: template._id } })).body)).not.toMatch(/sample-teacher-0|localPeople/);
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

  test("「아카데미」로 저장하기 전에 지어낸 사용자 이름·아이디·전화번호를 찾아 보여 주고, 그대로 진행을 고르면 저장한다", async () => {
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

  test("「전체」로 저장할 때도 이름 검사를 그대로 거친다: 찾은 것을 보여 주고 저장하지 않는다. 그대로 진행을 고르면 저장한다", async () => {
    const stopped = await saveActivity({ ...WITH_PEOPLE, scope: "global" });
    expect(stopped.status).toBe(409);
    expect(foundIn(stopped.body)).toEqual(FOUND);
    expect(await world.Template.countDocuments({})).toBe(0);
    expect(await listed(outsider)).toEqual([]);
    expect((await saveActivity({ ...WITH_PEOPLE, scope: "global", acceptNameCheck: true })).status).toBe(200);
    expect(await listed(outsider)).toHaveLength(1);
  });

  test("수정으로 범위를 넓히거나 보이는 채로 이름·설명·내용을 바꿀 때도 같은 검사 결과가 보인다. 좁히기와 분류만 바꾸기는 묻지 않는다", async () => {
    const mine = (await saveActivity({ ...WITH_PEOPLE, scope: "private" })).body.template;
    const widened = await edit(teacher, mine._id, { scope: "school" });
    expect(widened.status).toBe(409);
    expect(foundIn(widened.body)).toEqual(FOUND);
    expect((await stored(mine._id)).scope).toBe("private");
    expect((await edit(teacher, mine._id, { scope: "school", acceptNameCheck: true })).status).toBe(200);

    const raise = await edit(teacher, mine._id, { scope: "global" });
    expect(raise.status).toBe(409);
    expect(raise.body.nameCheck).toEqual(widened.body.nameCheck);
    expect(await listed(outsider)).toEqual([]);
    expect((await edit(teacher, mine._id, { scope: "global", acceptNameCheck: true })).status).toBe(200);

    expect((await edit(teacher, mine._id, { category: "request" })).status).toBe(200);
    expect((await edit(teacher, mine._id, { title: "[시험] 새 이름" })).status).toBe(409);
    expect((await edit(teacher, mine._id, { source: String((await storeActivity())._id) })).status).toBe(409);
    expect((await stored(mine._id)).title).toBe("[시험] 강의실 신청");
    expect((await edit(teacher, mine._id, { description: "사람 정보를 뺀 설명" })).status).toBe(200);
    expect((await edit(teacher, mine._id, { title: "[시험] 새 이름" })).status).toBe(200);
    expect((await edit(teacher, mine._id, { scope: "private", description: WITH_PEOPLE.description })).status).toBe(200);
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
    const en = await publishActivity({ title: "[Sample] Room request" });
    await world.Template.updateOne({ _id: en._id }, { $set: { locale: "en" } });
    expect(ko.locale).toBe("ko");
    expect(await listed(outsider, { scope: "global", locale: "ko" })).toEqual(["boardActivity:[시험] 강의실 신청:global"]);
    expect(await listed(outsider, { scope: "global", locale: "en" })).toEqual(["boardActivity:[Sample] Room request:global"]);
    expect(await listed(outsider, { scope: "global" })).toHaveLength(2);
    expect((await call(templates.find, outsider, { query: { locale: "xx" } })).body).toEqual({ message: "LOCALE_INVALID" });
  });
});
