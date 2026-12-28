/**
 * 템플릿 고르기 화면 개선(#2813): 분류, 목록에 싣는 본문 조각(peek), 사용 횟수를 메모리 Mongo로 본다.
 * 가장 중요한 시험은 「분류가 없는 옛 템플릿도 그대로 목록에 나온다(화면이 기타로 묶는다)」, 「적용할 때마다 사용 횟수가 하나 오른다」,
 * 「목록에는 본문 전체가 실리지 않는다」다. 자료는 지어낸 것만 쓴다(tests/fixtures).
 */
jest.mock("../../src/models/Template.js", () => require("../helpers/rootTemplateModel.js").mockTemplateModule());
// 알림 모듈은 웹소켓·수강 컨트롤러까지 불러와 jest가 읽지 못한다(templateStoreDb.test.js와 같은 처리).
jest.mock("../../src/services/notifications.js", () => ({ isBoardNotificationEnabled: async () => false }));
jest.mock("../../src/services/formAiChat.js", () => ({
  ...jest.requireActual("../../src/services/formAiChat.js"),
  assertNewAiChatFieldsAllowed: async () => {},
}));

import { AltForm, Board } from "../../src/models/index.js";
import * as templateHandlers from "../../src/controllers/templates.js";
import * as files from "../../src/controllers/templateFiles.js";
import { discussionForm, reservationForm } from "../fixtures/templateRoundTripForms.js";
import { HOME, call, oid, packWorld, person, plain } from "../helpers/packWorld.js";

const templates = { ...templateHandlers, ...files };
const world = packWorld();

let teacher;
let manager;
let board;

beforeEach(async () => {
  await AltForm(HOME).deleteMany({});
  teacher = person(HOME, "sample-teacher-11", "member");
  manager = world.source.manager;
  board = await Board(HOME).create({ school: oid(), schoolId: "samplehs", schoolName: "시험학교", name: "[시험] 고르기 보드", slug: `showcase-${oid()}`, creator: teacher._id });
});

const storeActivity = (file = reservationForm(HOME)) =>
  AltForm(HOME).create({ board: board._id, school: board.school, creator: teacher._id, creatorId: teacher.userId, creatorName: teacher.userName, ...file, fields: file.fields.map((field, index) => ({ _id: `field-${index}`, ...field })) });
const save = async (body, user = teacher) => call(templates.create, user, { body: { kind: "boardActivity", source: String((await storeActivity())._id), ...body } });
const list = (user, query = {}) => call(templates.find, user, { query });
const stored = (templateId) => world.Template.findById(templateId).lean();
const applyToBoard = (templateId) => call(templates.apply, teacher, { params: { _id: String(templateId) }, body: { board: String(board._id) } });

describe("분류", () => {
  test("저장할 때 정한다. 목록 밖의 값은 400이고, 정하지 않으면 칸이 없다(화면이 기타로 묶는다)", async () => {
    const picked = await save({ category: "survey" });
    expect(picked.body.template.category).toBe("survey");
    expect((await save({ title: "[시험] 분류 없음" })).body.template).not.toHaveProperty("category");
    expect(await save({ category: "행정" })).toEqual({ status: 400, body: { message: "CATEGORY_INVALID" } });
    const listed = (await list(teacher, { kind: "boardActivity" })).body.templates;
    expect(listed.map((one) => one.category || "없음").sort()).toEqual(["survey", "없음"]);
  });

  test("보드 활동만 분류를 갖는다: 관리자 양식에는 저장하지 않는다", async () => {
    const print = await call(templates.create, manager, { body: { kind: "print", source: String(world.source.forms[0]._id), category: "lesson" } });
    expect(print.status).toBe(200);
    expect(await stored(print.body.template._id)).not.toHaveProperty("category");
  });

  test("템플릿 파일에 실려 내려가고 올라온다. 파일의 분류가 목록 밖의 값이면 없는 것으로 받는다", async () => {
    const saved = (await save({ category: "request" })).body.template;
    const { file } = (await call(templates.download, teacher, { params: { _id: String(saved._id) } })).body;
    expect(file.category).toBe("request");
    expect(file).not.toHaveProperty("useCount");
    const again = await call(templates.upload, teacher, { body: { file: { ...file, title: "[시험] 다시 올린 것" } } });
    expect(again.body.template.category).toBe("request");
    const odd = await call(templates.upload, teacher, { body: { file: { ...file, title: "[시험] 모르는 분류", category: "행정" } } });
    expect(odd.status).toBe(200);
    expect(await stored(odd.body.template._id)).not.toHaveProperty("category");
  });
});

describe("목록의 본문 조각(peek)", () => {
  test("보드 활동: 칸의 이름·종류와 설정, 채점 기준표 이름이 실린다. 선택지·안내 글 같은 나머지 본문은 실리지 않는다", async () => {
    const saved = (await call(templates.create, teacher, { body: { kind: "boardActivity", source: String((await storeActivity(discussionForm()))._id) } })).body.template;
    const full = (await stored(saved._id)).payload;
    const [listed] = (await list(teacher)).body.templates;
    expect(listed).not.toHaveProperty("payload");
    expect(listed.useCount).toBe(0);
    expect(listed.peek.fields.map((field) => [field.label, field.type])).toEqual(full.fields.map((field) => [field.label, field.type]));
    expect(listed.peek.settings).toEqual(plain(full.settings));
    expect(listed.peek.rubrics.map((rubric) => rubric.title)).toEqual(full.rubrics.map((rubric) => rubric.title));
    const peekKeys = new Set(listed.peek.fields.flatMap((field) => Object.keys(field)));
    expect([...peekKeys].filter((key) => ["options", "content", "rubricIds", "displayCondition"].includes(key))).toEqual([]);
    expect(listed.peek.rubrics.some((rubric) => "levels" in rubric)).toBe(false);
    // 본문 전체는 내용 보기(RTemplate)에서만 온다.
    expect((await call(templates.findOne, teacher, { params: { _id: String(saved._id) } })).body.template.payload).toEqual(plain(full));
  });

  test("겹침 방지·결재 단계·받는 요일처럼 특징을 계산할 칸이 실린다", async () => {
    await save({});
    const [{ peek }] = (await list(teacher)).body.templates;
    const full = reservationForm(HOME).fields;
    expect(peek.fields.filter((field) => field.duplicateCheck?.enabled).length).toBe(full.filter((field) => field.duplicateCheck?.enabled).length);
    expect(peek.fields.filter((field) => field.approvalLine).map((field) => field.approvalLine.steps.length)).toEqual(full.filter((field) => field.approvalLine).map((field) => field.approvalLine.steps.length));
    expect(JSON.stringify(peek)).not.toMatch(/approver|sample-teacher/);
  });

  test("관리자 양식은 블록의 글만, 꾸러미는 담긴 것의 이름만 실린다. 종류는 쉼표로 여럿을 한 번에 읽는다", async () => {
    for (const form of world.source.forms) await call(templates.create, manager, { body: { kind: form.type, source: String(form._id) } });
    await world.createPack({ scope: "private" });
    await save({});
    const kinds = [...new Set(world.source.forms.map((form) => form.type)), "pack"];
    const listed = (await list(manager, { kind: kinds.join(",") })).body.templates;
    expect(new Set(listed.map((one) => one.kind))).toEqual(new Set(kinds));
    expect((await list(manager, { kind: "print,nothing" })).status).toBe(400);

    const pack = listed.find((one) => one.kind === "pack");
    const fullPack = (await stored(pack._id)).payload;
    expect(pack.peek.formArchive).toEqual(fullPack.formArchive.map((item) => ({ label: item.label })));
    expect(pack.peek.forms).toEqual(fullPack.forms.map((form) => ({ type: form.type, title: form.title })));
    for (const one of listed.filter((item) => item.kind !== "pack")) {
      const blockKeys = new Set(one.peek.data.flatMap((block) => Object.keys(block.data || {})));
      expect([...blockKeys].filter((key) => !["text", "table"].includes(key))).toEqual([]);
      expect(one.peek.data.length).toBe((await stored(one._id)).payload.data.length);
    }
  });
});

describe("사용 횟수", () => {
  test("적용할 때마다 하나 오른다. 고친 시각은 그대로다", async () => {
    const saved = (await save({ category: "survey" })).body.template;
    const before = await stored(saved._id);
    expect(before.useCount).toBe(0);
    expect((await applyToBoard(saved._id)).status).toBe(200);
    expect((await applyToBoard(saved._id)).status).toBe(200);
    const after = await stored(saved._id);
    expect(after.useCount).toBe(2);
    expect(after.updatedAt).toEqual(before.updatedAt);
    expect((await list(teacher)).body.templates[0].useCount).toBe(2);
  });

  test("적용하지 못했으면 세지 않는다", async () => {
    const saved = (await save({})).body.template;
    expect((await call(templates.apply, teacher, { params: { _id: String(saved._id) }, body: {} })).status).toBe(400);
    expect((await call(templates.apply, teacher, { params: { _id: String(saved._id) }, body: { board: String(oid()) } })).status).toBe(404);
    expect((await stored(saved._id)).useCount).toBe(0);
  });

  test("관리자 양식과 꾸러미도 센다", async () => {
    const print = (await call(templates.create, manager, { body: { kind: "print", source: String(world.source.forms[0]._id) } })).body.template;
    const made = await call(templates.apply, manager, { params: { _id: String(print._id) }, body: { title: "[시험] 새 출력 양식", school: String(world.source.school._id) } });
    expect(made.status).toBe(200);
    expect((await stored(print._id)).useCount).toBe(1);

    const pack = (await world.createPack({ scope: "private" })).body.template;
    const applied = await call(templates.apply, manager, { params: { _id: String(pack._id) }, body: { school: String(world.source.school._id), season: String(world.source.season._id) } });
    expect(applied.status).toBe(200);
    expect((await stored(pack._id)).useCount).toBe(1);
  });

  test("분류도 사용 횟수도 없는 옛 템플릿: 목록에 그대로 나오고, 적용하면 1이 된다", async () => {
    const saved = (await save({})).body.template;
    await world.Template.collection.updateOne({ _id: (await stored(saved._id))._id }, { $unset: { useCount: "", category: "" } });
    const [old] = (await list(teacher)).body.templates;
    expect([old.title, old.category, old.useCount]).toEqual([saved.title, undefined, undefined]);
    expect((await applyToBoard(saved._id)).status).toBe(200);
    expect((await stored(saved._id)).useCount).toBe(1);
  });
});
