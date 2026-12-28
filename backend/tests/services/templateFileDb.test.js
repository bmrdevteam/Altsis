/**
 * 템플릿 파일(#2804): 파일로 내려받기·올리기와 기본 템플릿을 메모리 Mongo로 본다.
 * 가장 중요한 시험은 「올린 파일은 변환기의 받기 검사를 거친다(틀린 파일은 400)」, 「파일에 사람 정보가 있어도 본문에 남지 않는다」,
 * 「소유자가 아닌 사람은 『전체』로 올릴 수 없다」, 「기본 템플릿 넣기는 덮어쓰지 않고, 두 번 넣어도 늘지 않는다」다.
 * 자료는 지어낸 것만 쓴다(tests/fixtures/templateRoundTripForms.js, templatePackSample.js).
 */
jest.mock("../../src/models/Template.js", () => require("../helpers/rootTemplateModel.js").mockTemplateModule());
// 알림 모듈은 웹소켓·수강 컨트롤러까지 불러와 jest가 읽지 못한다(templateStoreDb.test.js와 같은 처리).
jest.mock("../../src/services/notifications.js", () => ({ isBoardNotificationEnabled: async () => false }));
jest.mock("../../src/services/formAiChat.js", () => ({
  ...jest.requireActual("../../src/services/formAiChat.js"),
  assertNewAiChatFieldsAllowed: async () => {},
}));

import { conn } from "../../src/_database/mongodb/index.js";
import { AltForm, Board, User } from "../../src/models/index.js";
import * as templateHandlers from "../../src/controllers/templates.js";
import * as files from "../../src/controllers/templateFiles.js";
import { importFromTransfer } from "../../src/services/templateConverter/index.js";
import { TEMPLATE_FILE_FORMAT, readTemplateFile } from "../../src/services/templateConverter/templateFile.js";
import { loadTemplateSeeds } from "../../src/services/templateSeeds.js";
import { collectTexts, scanTexts } from "../../src/services/templateNameCheck.js";
import { reservationForm } from "../fixtures/templateRoundTripForms.js";
import { adminForms, packFile } from "../fixtures/templatePackSample.js";
import { HOME, OTHER, addSchool, call, oid, owner, packWorld, person, plain } from "../helpers/packWorld.js";

const templates = { ...templateHandlers, ...files };
const world = packWorld();
const ROOT = "root";
/** 옛 보드 활동 파일(reservationForm)에 든 사람·첨부·날짜. 템플릿 본문에 있으면 안 된다. */
const FILE_PEOPLE = /sample-teacher-0|시험교사0|00000000000000000000000\d|sample-room-rules|2031-03-02|2031-07-18/;

let teacher;
let manager;
let board;

beforeAll(() => {
  // 소유자의 학원(루트)에서 이름 검사가 사용자를 찾는다.
  conn[ROOT] = conn[HOME].useDb("alter-eval-root");
});
afterAll(() => {
  delete conn[ROOT];
});
beforeEach(async () => {
  await AltForm(HOME).deleteMany({});
  await User(ROOT).deleteMany({});
  teacher = person(HOME, "sample-teacher-11", "member");
  manager = world.source.manager;
  board = await Board(HOME).create({ school: oid(), schoolId: "samplehs", schoolName: "시험학교", name: "[시험] 파일 보드", slug: `file-${oid()}`, creator: teacher._id });
});

const upload = (user, file, extra = {}) => call(templates.upload, user, { body: { file, ...extra } });
const download = (user, templateId) => call(templates.download, user, { params: { _id: String(templateId) } });
const stored = (templateId) => world.Template.findById(templateId).select("+localPeople").lean();
const allStored = () => world.Template.find({}).select("+localPeople").sort({ _id: 1 }).lean();
/** 칸 id는 받을 때마다 새로 붙는다. 본문을 견줄 때는 자리 번호로 바꿔 본다(조건부 표시가 가리키는 id도 함께). */
const withStableIds = (payload) => {
  // 보드(#2822)는 담긴 활동마다 따로 바꾼다.
  if (Array.isArray(payload.activities)) return { ...payload, activities: payload.activities.map(withStableIds) };
  let text = JSON.stringify(payload);
  (payload.fields || []).forEach((field, index) => {
    text = text.split(field._id).join(`field#${index}`);
  });
  return JSON.parse(text);
};
const storeActivity = () => {
  const file = reservationForm(HOME);
  return AltForm(HOME).create({ board: board._id, school: board.school, creator: teacher._id, creatorId: teacher.userId, creatorName: teacher.userName, ...file, fields: file.fields.map((field, index) => ({ _id: `field-${index}`, ...field })) });
};

describe("내려받기", () => {
  test("파일에는 종류·언어·버전·이름·설명·본문만 담긴다. 만든 학원과 사람 정보는 없다", async () => {
    const saved = (await call(templates.create, teacher, { body: { kind: "boardActivity", source: String((await storeActivity())._id), scope: "school", acceptNameCheck: true } })).body.template;
    expect((await stored(saved._id)).localPeople).toBeTruthy();
    const { status, body } = await download(teacher, saved._id);
    expect(status).toBe(200);
    expect(Object.keys(body.file).sort()).toEqual(["description", "format", "kind", "locale", "payload", "title", "version"]);
    expect(body.file).toMatchObject({ format: TEMPLATE_FILE_FORMAT, kind: "boardActivity", locale: "ko", version: 1, title: "[시험] 강의실 신청" });
    expect(JSON.stringify(body.file)).not.toMatch(new RegExp(`${FILE_PEOPLE.source}|${HOME}|sample-teacher-11|localPeople|createdBy|academyId`));
  });

  test("볼 수 있는 템플릿만 받는다: 다른 학원의 것은 404, 관리자 양식은 학교 관리자가 아니면 403", async () => {
    const print = (await call(templates.create, manager, { body: { kind: "print", source: String(world.source.forms[0]._id), scope: "school", acceptNameCheck: true } })).body.template;
    expect((await download(manager, print._id)).status).toBe(200);
    expect((await download(teacher, print._id)).status).toBe(403);
    expect((await download(person(OTHER, "other-manager", "manager", [await addSchool(OTHER)]), print._id)).status).toBe(404);
    expect((await download(owner(), print._id)).status).toBe(404);
    expect((await download(teacher, "not-an-id")).status).toBe(404);
  });
});

describe("내려받은 파일을 다시 올리면 본문이 같다", () => {
  test("보드 활동(칸 id만 새로 붙는다)", async () => {
    const saved = (await call(templates.create, teacher, { body: { kind: "boardActivity", source: String((await storeActivity())._id) } })).body.template;
    const { file } = (await download(teacher, saved._id)).body;
    const again = await upload(teacher, { ...file, title: "[시험] 다시 올린 활동" });
    expect(again.status).toBe(200);
    expect(again.body.template).toMatchObject({ kind: "boardActivity", scope: "private", locale: "ko", title: "[시험] 다시 올린 활동", academyId: HOME });
    const [first, second] = [await stored(saved._id), await stored(again.body.template._id)];
    expect(withStableIds(plain(second.payload))).toEqual(withStableIds(plain(first.payload)));
    expect(second.description).toBe(first.description);
  });

  test("출력 양식(학교 아이디 자리표시 그대로)과 꾸러미", async () => {
    const print = (await call(templates.create, manager, { body: { kind: "print", source: String(world.source.forms[0]._id) } })).body.template;
    const pack = (await world.createPack({ scope: "private" })).body.template;
    for (const saved of [print, pack]) {
      const { file } = (await download(manager, saved._id)).body;
      const again = await upload(manager, { ...file, title: `${file.title} 2` });
      expect(again.status).toBe(200);
      const [first, second] = [await stored(saved._id), await stored(again.body.template._id)];
      // 꾸러미 본문의 이름은 템플릿 이름을 따른다.
      expect(plain(second.payload)).toEqual(plain(saved.kind === "pack" ? { ...first.payload, pack: `${file.title} 2` } : first.payload));
    }
    expect(JSON.stringify((await download(manager, print._id)).body.file)).toContain("{{schoolId}}//");
    expect(JSON.stringify((await download(manager, print._id)).body.file)).not.toContain("samplehs");
  });
});

describe("올리기", () => {
  test("학원의 사람은 어느 범위로든 올린다(「전체」도 바로 모든 학원에 보인다). 소유자는 「전체」로만 올린다", async () => {
    const file = reservationForm(HOME);
    for (const scope of ["private", "school"]) expect((await upload(owner(), file, { scope })).status).toBe(403);
    expect((await upload(teacher, file, { scope: "everyone" })).status).toBe(400);
    expect(await world.Template.countDocuments({})).toBe(0);

    const shared = await upload(teacher, { ...file, title: "[시험] 교사가 올린 신청" }, { scope: "global" });
    expect(shared.body.template).toMatchObject({ scope: "global", createdByName: teacher.userName, can: { edit: true, remove: true } });
    const outsider = person(OTHER, "other-teacher", "member");
    expect((await call(templates.find, outsider)).body.templates.map((one) => `${one.title}:${one.scope}:${one.createdByName}`)).toEqual([`[시험] 교사가 올린 신청:global:${teacher.userName}`]);
    expect((await call(templates.remove, outsider, { params: { _id: shared.body.template._id } })).status).toBe(403);
    expect((await call(templates.remove, teacher, { params: { _id: shared.body.template._id } })).status).toBe(200);

    const raised = await upload(owner(), file);
    expect(raised.body.template).toMatchObject({ scope: "global", kind: "boardActivity", academyId: ROOT });
    const seen = (await call(templates.find, person(OTHER, "other-teacher", "member"))).body.templates;
    expect(seen.map((one) => `${one.title}:${one.scope}`)).toEqual(["[시험] 강의실 신청:global"]);
    expect(seen[0]).not.toHaveProperty("createdBy");
    expect(seen[0]).not.toHaveProperty("academyId");
    // 소유자가 올린 것의 작성자는 「Altsis」로 보인다(#2818). 소유자의 이름·아이디는 나가지 않는다
    expect(raised.body.template.createdByName).toBe("Altsis");
    expect(seen[0]).toMatchObject({ createdByName: "Altsis", can: { edit: false, remove: false } });
    expect(JSON.stringify(seen)).not.toMatch(/시험 소유자|sample-root/);
  });

  test("사람 정보가 든 옛 보드 활동 파일을 올려도 템플릿 본문에는 사람·첨부·날짜가 없다", async () => {
    const file = { ...reservationForm(HOME), members: { groups: { teacher: true }, users: [{ user: "000000000000000000000009", userId: "sample-teacher-09", userName: "시험교사09" }] }, creatorName: "시험교사08", isDraft: false };
    expect(JSON.stringify(file)).toMatch(FILE_PEOPLE);
    for (const [user, scope] of [[teacher, "private"], [teacher, "school"], [owner(), "global"]]) {
      const done = await upload(user, file, { scope });
      expect(done.status).toBe(200);
      const saved = await stored(done.body.template._id);
      expect(JSON.stringify(saved)).not.toMatch(FILE_PEOPLE);
      expect(saved).not.toHaveProperty("localPeople");
      expect(Object.keys(saved.payload).sort()).toEqual(["approvalGroups", "description", "fields", "kind", "rubrics", "settings", "title"]);
      // 결재 단계의 이름·방식은 남는다.
      const approval = saved.payload.fields.find((field) => field.type === "approval");
      expect(approval.approvalLine.steps).toEqual([{ order: 0, label: "담당", mode: "pick" }, { order: 1, label: "부장", mode: "fixed" }]);
    }
  });

  test("관리자 양식 파일(작성자·열람 예외가 든 양식 문서 전체)과 꾸러미 파일도 받는다. 학교 관리자가 아니면 403", async () => {
    const [print] = adminForms("samplehs").filter((form) => form.type === "print");
    const formFile = { ...print, _id: String(oid()), userId: "sample-owner", userName: "시험관리자", exceptions: [{ userId: "sample-teacher-09" }] };
    const done = await upload(manager, formFile, { scope: "school" });
    expect(done.body.template).toMatchObject({ kind: "print", title: print.title, scope: "school" });
    const saved = await stored(done.body.template._id);
    expect(Object.keys(saved.payload).sort()).toEqual(["data", "title", "type"]);
    expect(JSON.stringify(saved)).not.toMatch(/samplehs|sample-owner|시험관리자|sample-teacher-09/);
    expect(JSON.stringify(saved.payload)).toContain("{{schoolId}}//");

    const packed = await upload(manager, { ...packFile(), forms: adminForms("samplehs") });
    expect(packed.body.template).toMatchObject({ kind: "pack", scope: "private" });
    expect(JSON.stringify(await stored(packed.body.template._id))).not.toMatch(/samplehs/);
    // 올린 꾸러미는 그대로 적용할 수 있는 본문이다.
    const packPayload = plain((await stored(packed.body.template._id)).payload);
    expect(importFromTransfer("pack", packPayload, { schoolId: "newhs" }).forms).toHaveLength(adminForms("samplehs").length);

    expect((await upload(teacher, formFile)).status).toBe(403);
    expect((await upload(teacher, packFile())).status).toBe(403);
  });

  test("틀린 파일은 400이고 아무것도 저장하지 않는다", async () => {
    const good = reservationForm(HOME);
    const bad = [
      ["글자", "not json"],
      ["목록", [good]],
      ["알 수 없는 모양", { hello: "world" }],
      ["칸이 목록이 아님", { title: "x", fields: "nope" }],
      ["웹앱 활동", { ...good, kind: "app" }],
      ["이름 없음", { ...good, title: "  " }],
      ["이름이 김", { ...good, title: "가".repeat(121) }],
      ["모르는 종류", { format: TEMPLATE_FILE_FORMAT, kind: "survey", title: "x", payload: good }],
      ["본문 없음", { format: TEMPLATE_FILE_FORMAT, kind: "boardActivity", title: "x" }],
      ["모르는 버전", { format: TEMPLATE_FILE_FORMAT, kind: "boardActivity", version: 99, title: "x", payload: good }],
      ["종류와 본문이 다름", { format: TEMPLATE_FILE_FORMAT, kind: "timetable", title: "x", payload: { type: "print", title: "x", data: [] } }],
      ["양식 본문이 목록이 아님", { format: TEMPLATE_FILE_FORMAT, kind: "timetable", title: "x", payload: { type: "timetable", title: "x", data: "nope" } }],
      ["꾸러미의 틀린 권한 값", { ...packFile(), formArchive: [{ label: "기록", dataType: "array", fields: [], authStudent: "everything" }] }],
      ["꾸러미의 틀린 칸 종류", { pack: "x", formArchive: [{ label: "기록", fields: [{ label: "칸", type: "password" }] }] }],
      ["빈 꾸러미", { pack: "x", formArchive: [] }],
    ];
    for (const [name, file] of bad) {
      const refused = await upload(manager, file, { scope: "school" });
      expect([name, refused.status]).toEqual([name, 400]);
    }
    expect((await upload(manager, undefined)).body).toEqual({ message: "FILE_REQUIRED" });
    expect(await world.Template.countDocuments({})).toBe(0);
  });

  test("같은 범위에 같은 이름·종류·언어가 있으면 덮어쓰지 않고 409다. 범위나 언어가 다르면 들어간다", async () => {
    const file = reservationForm(HOME);
    const first = await upload(teacher, file, { scope: "school", acceptNameCheck: true });
    const before = plain(await stored(first.body.template._id));
    const changed = { ...file, description: "바꾼 설명", fields: file.fields.slice(0, 2) };
    expect(await upload(teacher, changed, { scope: "school", acceptNameCheck: true })).toEqual({ status: 409, body: { message: "TITLE_IN_USE" } });
    expect(plain(await stored(first.body.template._id))).toEqual(before);
    expect((await upload(teacher, changed)).status).toBe(200);
    expect((await upload(person(HOME, "sample-teacher-12", "member"), changed)).status).toBe(200);
    expect((await upload(teacher, changed)).status).toBe(409);
    expect((await upload(teacher, { format: TEMPLATE_FILE_FORMAT, kind: "boardActivity", locale: "en", title: file.title, payload: file })).body.template).toMatchObject({ locale: "en", scope: "private" });
    expect(await world.Template.countDocuments({})).toBe(4);
  });

  test("「나만」이 아니면 이름 검사 문턱을 거친다: 찾은 것이 있으면 409로 보여 주고 저장하지 않는다", async () => {
    await User(HOME).collection.insertOne({ userId: "sample-kim", userName: "김시험" });
    await User(ROOT).collection.insertOne({ userId: "sample-root", userName: "시험 소유자" });
    const file = { title: "[시험] 연락처가 든 활동", description: "문의: 김시험 010-1234-5678", fields: [{ label: "이름", type: "text" }] };
    expect((await upload(teacher, file)).status).toBe(200);
    for (const [user, scope] of [[teacher, "school"], [owner(), "global"]]) {
      const stopped = await upload(user, file, { scope });
      expect(stopped.status).toBe(409);
      expect(stopped.body.message).toBe("TEMPLATE_NAME_CHECK_FOUND");
      expect(stopped.body.nameCheck.findings.map((one) => one.type)).toContain("phone");
      expect(await world.Template.countDocuments({ scope })).toBe(0);
      expect((await upload(user, file, { scope, acceptNameCheck: true })).status).toBe(200);
    }
  });

  test("소유자가 올린 「전체」 템플릿은 소유자가 지운다(학원의 사람은 관리자라도 403)", async () => {
    const { template } = (await upload(owner(), reservationForm(HOME))).body;
    expect((await call(templates.remove, person(HOME, "sample-admin", "admin"), { params: { _id: template._id } })).status).toBe(403);
    expect((await call(templates.remove, teacher, { params: { _id: template._id } })).status).toBe(403);
    expect((await call(templates.remove, owner(), { params: { _id: template._id } })).status).toBe(200);
  });

  test("올린 「전체」 템플릿을 다른 학원이 적용하면 비공개 활동이 생긴다", async () => {
    const { template } = (await upload(owner(), reservationForm(HOME))).body;
    const applied = await call(templates.apply, teacher, { params: { _id: template._id }, body: { board: String(board._id) } });
    expect(applied.status).toBe(200);
    expect(applied.body.form).toMatchObject({ isDraft: true, title: "[시험] 강의실 신청" });
    expect(JSON.stringify(await AltForm(HOME).find({}).lean())).not.toMatch(/sample-teacher-0|시험교사0/);
  });
});

describe("기본 템플릿", () => {
  const addDefaults = (user) => call(templates.addDefaults, user);
  /** 저장소의 기본 템플릿 수. 보드에서 쓰는 종류(보드 활동 20, 보드 5, 보드 문서 8)는 학교 관리자가 아니어도 본다. */
  const SEED_COUNT = 39;
  const BOARD_KIND_COUNT = 33;
  /** 영어 기본 템플릿. 나머지는 모두 한국어다. */
  const ENGLISH_FILES = ["pack-us-high-school.json"];
  const localeOf = (name) => (ENGLISH_FILES.includes(name) ? "en" : "ko");

  test("저장소의 기본 템플릿 파일이 모두 받기 검사를 통과한다: 보드 활동 20, 시간표, 강의계획서, 출력 양식, 꾸러미 3, 보드 5, 보드 문서 8. 사람 정보 모양이 없다", async () => {
    const seeds = await loadTemplateSeeds();
    const read = seeds.map(({ name, file }) => ({ name, file, ...readTemplateFile(file) }));
    const count = (kind) => read.filter((one) => one.kind === kind).length;
    expect([count("boardActivity"), count("timetable"), count("syllabus"), count("print"), count("pack"), count("board"), count("boardPost"), read.length]).toEqual([20, 1, 1, 1, 3, 5, 8, SEED_COUNT]);
    expect(new Set(read.map((one) => `${one.kind}:${one.title}`)).size).toBe(read.length);
    for (const one of read) {
      expect([one.name, one.file.format, one.locale, one.file.version]).toEqual([one.name, TEMPLATE_FILE_FORMAT, localeOf(one.name), 1]);
      // 파일은 이미 「템플릿」 본문이다: 받기 검사를 거쳐도 달라지지 않는다.
      expect(withStableIds(one.payload)).toEqual(withStableIds(one.file.payload));
      // 적용할 때의 받기 검사도 통과한다.
      expect(() => importFromTransfer(one.kind, one.payload, { schoolId: "newhs" })).not.toThrow();
      expect([one.name, scanTexts(collectTexts(one.file), []).findings]).toEqual([one.name, []]);
    }
    // 분류(#2813)가 설명 앞의 「행정 · 」「교육 · 」 머리말을 대신한다. 분류마다의 수는 templateShowcaseDb.test.js가 본다.
    const boards = read.filter((one) => one.kind === "boardActivity");
    expect([boards.filter((one) => one.category).length, boards.filter((one) => one.description.includes(" · ")).length]).toEqual([20, 0]);
    const packs = read.filter((one) => one.kind === "pack");
    expect(packs.map((pack) => [pack.title, pack.payload.forms.map((form) => form.type)])).toEqual([
      ["프로젝트 학교 방식 (고등)", ["timetable", "syllabus", "print"]],
      ["학교생활기록부 표준 (고등)", ["print"]],
      ["U.S. High School", ["print"]],
    ]);
  });

  test("소유자만 넣는다. 「전체」로 들어가고, 두 번 넣어도 늘지 않는다", async () => {
    for (const user of [teacher, manager, person(HOME, "sample-admin", "admin")]) expect((await addDefaults(user)).status).toBe(403);
    expect(await world.Template.countDocuments({})).toBe(0);

    const first = await addDefaults(owner());
    expect(first.status).toBe(200);
    expect(first.body.result.items.map((item) => item.status)).toEqual(Array(SEED_COUNT).fill("done"));
    const before = plain(await allStored());
    expect(before).toHaveLength(SEED_COUNT);
    expect(new Set(before.map((one) => `${one.scope}:${one.locale}:${one.academyId}`))).toEqual(new Set(["global:ko:root", "global:en:root"]));

    const second = await addDefaults(owner());
    expect(second.body.result.items.map((item) => item.status)).toEqual(Array(SEED_COUNT).fill("skipped"));
    expect(plain(await allStored())).toEqual(before);
    // 모든 학원의 학교 관리자에게 보인다. 교사에게는 보드에서 쓰는 종류(보드 활동·보드 문서·보드)만 보인다.
    const otherManager = person(OTHER, "other-manager", "manager", [await addSchool(OTHER)]);
    expect((await call(templates.find, otherManager)).body.templates).toHaveLength(SEED_COUNT);
    expect((await call(templates.find, person(OTHER, "other-teacher", "member"))).body.templates).toHaveLength(BOARD_KIND_COUNT);
  });

  test("덮어쓰지 않는다: 같은 이름·종류·언어의 「전체」 템플릿이 있으면 그것을 그대로 두고 건너뛴다. 지운 것은 다시 들어간다", async () => {
    const mine = (await upload(owner(), { title: "기안", description: "소유자가 고친 기안", fields: [{ label: "제목", type: "text" }] })).body.template;
    const before = plain(await stored(mine._id));
    const { items } = (await addDefaults(owner())).body.result;
    expect(items.filter((item) => item.status === "skipped").map((item) => item.title)).toEqual(["기안"]);
    expect(items.filter((item) => item.status === "done")).toHaveLength(SEED_COUNT - 1);
    expect(plain(await stored(mine._id))).toEqual(before);
    expect(await world.Template.countDocuments({ title: "기안" })).toBe(1);

    await world.Template.deleteOne({ _id: mine._id });
    const again = (await addDefaults(owner())).body.result.items;
    expect(again.filter((item) => item.status === "done").map((item) => item.title)).toEqual(["기안"]);
    expect(await world.Template.countDocuments({})).toBe(SEED_COUNT);
    // 학원의 같은 이름 템플릿은 다른 자리라 건드리지 않는다.
    expect((await upload(teacher, { title: "기안", fields: [] })).status).toBe(200);
  });

  test("틀린 파일이 섞여 있어도 나머지는 넣고, 그 파일은 실패로 알린다", async () => {
    const { mkdtemp, writeFile, rm } = require("fs/promises");
    const dir = await mkdtemp(require("path").join(require("os").tmpdir(), "template-seeds-"));
    try {
      await writeFile(`${dir}/a-good.json`, JSON.stringify({ title: "[시험] 좋은 파일", fields: [] }));
      await writeFile(`${dir}/b-broken.json`, "{ not json");
      await writeFile(`${dir}/c-wrong.json`, JSON.stringify({ hello: "world" }));
      const { addDefaultTemplates } = require("../../src/services/templateSeeds.js");
      const { items } = await addDefaultTemplates(owner(), { dir });
      expect(items.map((item) => `${item.file}:${item.status}`)).toEqual(["a-good.json:done", "b-broken.json:failed", "c-wrong.json:failed"]);
      expect(await world.Template.countDocuments({})).toBe(1);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});
