/**
 * 「전체」 꾸러미(#2798): 누가 올리고 내리는지, 누구에게 보이는지, 학원 밖으로 사람 정보가 나가지 않는지를 메모리 Mongo로 본다.
 * 가장 중요한 시험은 「소유자만 『전체』로 바꾼다」, 「다른 학원의 『우리 학교』 꾸러미는 여전히 보이지 않는다」,
 * 「『전체』로 나가는 응답에 사람 정보가 없다」다.
 */
jest.mock("../../src/models/Template.js", () => require("../helpers/rootTemplateModel.js").mockTemplateModule());
// 알림 모듈은 웹소켓·수강 컨트롤러까지 불러와 jest가 읽지 못한다(templateStoreDb.test.js와 같은 처리).
jest.mock("../../src/services/notifications.js", () => ({ isBoardNotificationEnabled: async () => false }));

import { Form, School } from "../../src/models/index.js";
import * as templateHandlers from "../../src/controllers/templates.js";
import * as sharing from "../../src/controllers/templateSharing.js";
const templates = { ...templateHandlers, ...sharing };
import { visibleTemplateFilter } from "../../src/services/templates.js";
import { HOME, HOME_PEOPLE, OTHER, PACK_TITLE, addSchool, addSeason, call, oid, owner, packWorld, person, snapshot } from "../helpers/packWorld.js";

const world = packWorld();
const setScope = (user, templateId, scope) => call(templates.updateScope, user, { params: { _id: String(templateId) }, body: { scope } });
const listed = async (user, query = { kind: "pack" }) => (await call(templates.find, user, { query })).body.templates.map((one) => `${one.title}:${one.scope}`);
const scopeNow = async (templateId) => (await world.Template.findById(templateId).lean()).scope;
const apply = (user, templateId, body) => call(templates.apply, user, { params: { _id: String(templateId) }, body });

describe("「전체」로 바꾸기", () => {
  test("소유자가 아닌 사람은 「전체」로 바꿀 수 없다: 만든 사람·학원 관리자·다른 학원의 관리자 모두 403", async () => {
    const pack = (await world.createPack()).body.template;
    for (const user of [world.source.manager, person(HOME, "sample-admin", "admin"), person(OTHER, "other-admin", "admin"), person(HOME, "sample-teacher-11", "member")]) {
      expect(await setScope(user, pack._id, "global")).toEqual({ status: 403, body: { message: "PERMISSION_DENIED" } });
    }
    expect(await scopeNow(pack._id)).toBe("school");
  });

  test("저장할 때 「전체」를 고를 수 없다(누구든 400)", async () => {
    expect(await world.createPack({ scope: "global" })).toEqual({ status: 400, body: { message: "SCOPE_INVALID" } });
    expect(await world.createPack({ scope: "global" }, person(HOME, "sample-admin", "admin"))).toEqual({ status: 400, body: { message: "SCOPE_INVALID" } });
    expect((await call(templates.create, person(HOME, "sample-admin", "admin"), { body: { kind: "print", source: String(world.source.forms[0]._id), scope: "global" } })).status).toBe(400);
    expect(await world.Template.countDocuments({})).toBe(0);
  });

  test("소유자는 「우리 학교」 꾸러미를 「전체」로 올리고 다시 내린다", async () => {
    const pack = (await world.createPack()).body.template;
    const raised = await setScope(owner(), pack._id, "global");
    expect(raised.status).toBe(200);
    expect(raised.body.template).toMatchObject({ _id: pack._id, kind: "pack", scope: "global", academyId: HOME });
    expect(await scopeNow(pack._id)).toBe("global");
    expect((await setScope(owner(), pack._id, "school")).body.template.scope).toBe("school");
    expect(await scopeNow(pack._id)).toBe("school");
  });

  test("올릴 수 있는 것만 바꾼다: 공개 요청이 없는 낱개 양식·「나만」 꾸러미·없는 것은 404, 모르는 범위는 400", async () => {
    const admin = person(HOME, "sample-admin", "admin");
    const single = (await call(templates.create, admin, { body: { kind: "print", source: String(world.source.forms[0]._id), scope: "school" } })).body.template;
    // 낱개 양식은 학원이 공개 요청을 해야 소유자에게 보인다(#2801, templatePublicDb.test.js).
    expect(await setScope(owner(), single._id, "global")).toEqual({ status: 404, body: { message: "TEMPLATE_NOT_FOUND" } });
    expect(await scopeNow(single._id)).toBe("school");

    const mine = (await world.createPack({ scope: "private" })).body.template;
    expect(await setScope(owner(), mine._id, "global")).toEqual({ status: 404, body: { message: "TEMPLATE_NOT_FOUND" } });
    expect(await scopeNow(mine._id)).toBe("private");
    expect((await setScope(owner(), oid(), "global")).status).toBe(404);
    expect((await setScope(owner(), "not-an-id", "global")).status).toBe(404);

    const pack = (await world.createPack()).body.template;
    expect(await setScope(owner(), pack._id, "private")).toEqual({ status: 400, body: { message: "SCOPE_INVALID" } });
    expect(await setScope(owner(), pack._id, "everyone")).toEqual({ status: 400, body: { message: "SCOPE_INVALID" } });
    expect(await setScope(owner(), pack._id, undefined)).toEqual({ status: 400, body: { message: "SCOPE_REQUIRED" } });
  });
});

describe("보이는 범위", () => {
  let outsider;
  let otherSchool;
  beforeEach(async () => {
    otherSchool = await addSchool(OTHER);
    outsider = person(OTHER, "other-admin", "admin");
  });

  test("다른 학원의 「우리 학교」 꾸러미는 여전히 보이지 않는다(목록에 없고 내용 보기·적용·삭제는 404)", async () => {
    const pack = (await world.createPack()).body.template;
    await world.publish({ title: "[시험] 전체 꾸러미" });
    expect(await listed(outsider)).toEqual(["[시험] 전체 꾸러미:global"]);
    expect((await call(templates.findOne, outsider, { params: { _id: pack._id } })).status).toBe(404);
    expect((await call(templates.previewApply, outsider, { params: { _id: pack._id }, body: { school: String(otherSchool._id) } })).status).toBe(404);
    expect((await apply(outsider, pack._id, { school: String(otherSchool._id) })).status).toBe(404);
    expect((await call(templates.remove, outsider, { params: { _id: pack._id } })).status).toBe(404);
    expect((await School(OTHER).findById(otherSchool._id).lean()).formArchive).toEqual([]);
  });

  test("「전체」에서 내리면 다른 학원에서 다시 보이지 않는다", async () => {
    const pack = await world.publish();
    expect(await listed(outsider)).toEqual([`${PACK_TITLE}:global`]);
    await setScope(owner(), pack._id, "school");
    expect(await listed(outsider)).toEqual([]);
    expect((await apply(outsider, pack._id, { school: String(otherSchool._id) })).status).toBe(404);
    expect(await listed(world.source.manager)).toEqual([`${PACK_TITLE}:school`]);
  });

  test("「전체」 꾸러미는 모든 학원의 학교 관리자에게 보이고, 학교 관리자가 아닌 사람에게는 보이지 않는다", async () => {
    const pack = await world.publish();
    const manager = person(OTHER, "other-manager", "manager", [otherSchool]);
    const teacher = person(OTHER, "other-teacher", "member");
    expect(await listed(manager)).toEqual([`${PACK_TITLE}:global`]);
    expect(await listed(world.source.manager)).toEqual([`${PACK_TITLE}:global`]);
    expect(await listed(manager, { kind: "pack", scope: "global" })).toEqual([`${PACK_TITLE}:global`]);
    expect(await listed(manager, { kind: "pack", scope: "school" })).toEqual([]);
    expect((await call(templates.find, manager, { query: { scope: "everyone" } })).status).toBe(400);
    expect(await listed(teacher, {})).toEqual([]);
    expect((await call(templates.findOne, teacher, { params: { _id: pack._id } })).status).toBe(403);
    expect((await apply(teacher, pack._id, { school: String(otherSchool._id) })).status).toBe(403);
  });

  test("「전체」로 올릴 수 없는 종류는 범위가 「전체」로 저장되어 있어도 학원 밖에 보이지 않는다", async () => {
    const pack = await world.publish();
    await world.Template.collection.updateOne({ _id: world.Template.base.Types.ObjectId(pack._id) }, { $set: { kind: "recordForm" } });
    expect(await listed(outsider, {})).toEqual([]);
    expect((await call(templates.findOne, outsider, { params: { _id: pack._id } })).status).toBe(404);
    expect(await listed(owner(), {})).toEqual([]);
  });

  test("소유자에게는 「전체」와 학원들의 「우리 학교」 꾸러미만 보인다(「나만」과 공개 요청이 없는 낱개 양식은 아니다)", async () => {
    await world.createPack({ title: "[시험] 우리 학교 꾸러미" });
    await world.createPack({ title: "[시험] 나만 꾸러미", scope: "private" });
    await world.publish({ title: "[시험] 전체 꾸러미" });
    await call(templates.create, person(HOME, "sample-admin", "admin"), { body: { kind: "print", source: String(world.source.forms[0]._id), scope: "school" } });
    expect((await listed(owner(), {})).sort()).toEqual(["[시험] 우리 학교 꾸러미:school", "[시험] 전체 꾸러미:global"]);
    expect(await listed(owner(), { kind: "pack", scope: "global" })).toEqual(["[시험] 전체 꾸러미:global"]);
    expect(await listed(owner(), { kind: "print" })).toEqual([]);
    const kind = { $in: ["boardActivity", "timetable", "syllabus", "print", "pack"] };
    expect(visibleTemplateFilter(owner())).toEqual({ $or: [{ scope: "global", kind }, { scope: "school", kind, $or: [{ publishRequestedAt: { $type: "date" } }, { kind: "pack" }] }] });
  });

  test("소유자는 학원의 사람이 아니라 꾸러미를 적용하지 못한다(403)", async () => {
    const pack = await world.publish();
    expect((await apply(owner(), pack._id, { school: String(otherSchool._id) })).status).toBe(403);
    expect((await call(templates.previewApply, owner(), { params: { _id: pack._id }, body: { school: String(otherSchool._id) } })).status).toBe(403);
  });
});

describe("사람 정보", () => {
  test("「전체」로 나가는 응답에 사람 정보가 없다: 만든 사람, 학원 안 사람 정보(localPeople), 원본 양식의 작성자·열람 예외", async () => {
    const made = (await world.createPack()).body.template;
    const localPeople = { approvers: [{ user: String(oid()), userId: "sample-teacher-09", userName: "시험교사09" }] };
    // 꾸러미에는 원래 이 칸이 없다. 있더라도 올릴 때 지워지는지 본다.
    await world.Template.updateOne({ _id: made._id }, { $set: { localPeople } });
    const raised = await setScope(owner(), made._id, "global");
    expect(raised.body.template).not.toHaveProperty("createdBy");
    expect(raised.body.template).not.toHaveProperty("createdByName");
    expect(await world.Template.findById(made._id).select("+localPeople").lean()).not.toHaveProperty("localPeople");

    // 올린 뒤에 그 칸이 다시 생겼더라도(다른 길로 저장) 학원 밖으로는 나가지 않는다.
    await world.Template.updateOne({ _id: made._id }, { $set: { localPeople } });
    const otherSchool = await addSchool(OTHER);
    const season = await addSeason(OTHER, otherSchool);
    const outsider = person(OTHER, "other-admin", "admin");
    const target = { school: String(otherSchool._id), season: String(season._id) };
    const seen = [
      await call(templates.find, outsider, { query: { kind: "pack" } }),
      await call(templates.findOne, outsider, { params: { _id: made._id } }),
      await call(templates.previewApply, outsider, { params: { _id: made._id }, body: target }),
      await apply(outsider, made._id, target),
      await call(templates.find, owner(), { query: { kind: "pack" } }),
      await call(templates.findOne, owner(), { params: { _id: made._id } }),
    ];
    for (const { status, body } of seen) {
      expect(status).toBe(200);
      const text = JSON.stringify(body);
      expect(text).not.toMatch(HOME_PEOPLE);
      expect(text).not.toMatch(/localPeople|createdBy|approvers/);
    }
    expect(seen[1].body.template.payload.forms).toHaveLength(3);
    expect(Object.keys(seen[1].body.template.payload).sort()).toEqual(["formArchive", "formEvaluation", "forms", "language", "pack", "version"]);
    // 받은 학원에 생긴 양식에도 원본 학원의 사람·학교가 없다.
    expect(JSON.stringify(await Form(OTHER).find({}).lean())).not.toMatch(HOME_PEOPLE);
  });

  test("만든 학원 안에서는 만든 사람이 그대로 보인다", async () => {
    await world.publish();
    const { body } = await call(templates.find, world.source.manager, { query: { kind: "pack" } });
    expect(body.templates[0]).toMatchObject({ scope: "global", createdBy: String(world.source.manager._id), createdByName: "시험 sample-manager" });
  });
});

describe("지우기", () => {
  test("「전체」 꾸러미는 소유자만 지운다. 만든 사람·학원 관리자·다른 학원의 관리자는 403", async () => {
    const pack = await world.publish();
    for (const user of [world.source.manager, person(HOME, "sample-admin", "admin"), person(OTHER, "other-admin", "admin")]) {
      expect((await call(templates.remove, user, { params: { _id: pack._id } })).status).toBe(403);
    }
    expect(await world.Template.countDocuments({})).toBe(1);
    expect((await call(templates.remove, owner(), { params: { _id: pack._id } })).status).toBe(200);
    expect(await world.Template.countDocuments({})).toBe(0);
  });

  test("소유자는 학원의 「우리 학교」 꾸러미를 지우지 못한다(내린 뒤에는 그 학원이 지운다)", async () => {
    const pack = await world.publish();
    await setScope(owner(), pack._id, "school");
    expect((await call(templates.remove, owner(), { params: { _id: pack._id } })).status).toBe(403);
    expect((await call(templates.remove, world.source.manager, { params: { _id: pack._id } })).status).toBe(200);
  });
});

describe("이미 있는 학원에 적용", () => {
  test("다른 학원의 학교 관리자가 「전체」 꾸러미를 적용하고, 다시 적용하면 전부 건너뛰어 아무것도 덮어쓰지 않는다", async () => {
    const pack = await world.publish();
    const target = await addSchool(OTHER, { formArchive: [{ label: "인적 사항", dataType: "object", fields: [{ label: "우리 칸", type: "input" }] }] });
    const season = await addSeason(OTHER, target);
    const manager = person(OTHER, "other-manager", "manager", [target]);
    const body = { school: String(target._id), season: String(season._id) };

    const { status, body: applied } = await apply(manager, pack._id, body);
    expect(status).toBe(200);
    expect(applied.result.complete).toBe(true);
    expect(applied.result.items.filter((item) => item.status === "skipped").map((item) => `${item.name}:${item.reason}`)).toEqual(["인적 사항:exists"]);
    expect(applied.result.items.filter((item) => item.status === "done")).toHaveLength(11);
    // 이미 있던 기록 양식의 칸은 그대로다.
    const school = await School(OTHER).findById(target._id).lean();
    expect(school.formArchive.find((item) => item.label === "인적 사항").fields.map((field) => field.label)).toEqual(["우리 칸"]);

    const before = await snapshot(OTHER);
    const again = await apply(manager, pack._id, body);
    expect(again.body.result.items.map((item) => item.status)).toEqual(Array(12).fill("skipped"));
    expect(await snapshot(OTHER)).toEqual(before);
  });
});
