/**
 * 새 학원의 시작 꾸러미(#2798): 학원 추가와 함께 「전체」 꾸러미를 적용하는 일을 메모리 Mongo로 본다.
 * 가장 중요한 시험은 「꾸러미 적용이 실패해도 학원 만들기가 망가지지 않는다」와
 * 「학원 추가와 함께 적용한 결과가 #2791의 조건(덮어쓰지 않음)을 지킨다」다.
 * 새 학원은 다른 학원 DB(OTHER)가 대신한다 — 비어 있는 채로 시작한다.
 */
jest.mock("../../src/models/Template.js", () => require("../helpers/rootTemplateModel.js").mockTemplateModule());
// 알림 모듈은 웹소켓·수강 컨트롤러까지 불러와 jest가 읽지 못한다(templateStoreDb.test.js와 같은 처리).
jest.mock("../../src/services/notifications.js", () => ({ isBoardNotificationEnabled: async () => false }));
jest.mock("../../src/_s3/fileBucket.js", () => ({ fileS3: {}, fileBucket: "test-bucket" }));
jest.mock("../../src/models/Academy.js", () => ({ Academy: { findOne: jest.fn(), create: jest.fn() } }));

import { Academy } from "../../src/models/Academy.js";
import * as database from "../../src/_database/mongodb/index.js";
import { Form, School, Season, User } from "../../src/models/index.js";
import * as academies from "../../src/controllers/academies.js";
import * as templates from "../../src/controllers/templates.js";
import { checkStarter, runStarter } from "../../src/services/academyStarter.js";
import { HOME_PEOPLE, OTHER, PACK_TITLE, call, line, oid, owner, packWorld, person, snapshot } from "../helpers/packWorld.js";

const world = packWorld();
const FIRST = { school: { schoolId: "saebom", schoolName: "새봄학교" }, season: { year: "2031학년도", term: "1학기" } };
const newAdmin = () => ({ _id: oid(), userId: "saebomAdmin", userName: "새봄관리자" });
const ask = (templateId, extra = {}) => ({ template: String(templateId), ...FIRST, ...extra });
const refusedBy = async (asked) => {
  const { error, starter } = await checkStarter(asked);
  return error ? `${error.status} ${error.body.message}` : starter ? "ok" : "none";
};
/** 저장 도중의 실패를 흉내 낸다: 그 종류의 양식을 만들 때 던진다. */
const failOnForm = (type) => {
  const FormModel = Form(OTHER);
  const realCreate = FormModel.create.bind(FormModel);
  return jest.spyOn(FormModel, "create").mockImplementation((doc) => (doc.type === type ? Promise.reject(new Error("양식 저장 실패(시험)")) : realCreate(doc)));
};

describe("학원을 만들기 전: 입력 검사", () => {
  test("시작 꾸러미를 고르지 않으면 빈 학원이다", async () => {
    expect(await checkStarter(undefined)).toEqual({});
    expect(await checkStarter(null)).toEqual({});
  });

  test("「전체」 꾸러미만 고를 수 있다: 「아카데미」·「나만」 꾸러미, 없는 것은 404", async () => {
    const pack = await world.publish();
    expect(await refusedBy(ask(pack._id))).toBe("ok");
    const school = (await world.createPack({ title: "[시험] 아카데미 꾸러미" })).body.template;
    const mine = (await world.createPack({ title: "[시험] 나만 꾸러미", scope: "private" })).body.template;
    expect(await refusedBy(ask(school._id))).toBe("404 TEMPLATE_NOT_FOUND");
    expect(await refusedBy(ask(mine._id))).toBe("404 TEMPLATE_NOT_FOUND");
    expect(await refusedBy(ask(oid()))).toBe("404 TEMPLATE_NOT_FOUND");
    expect(await refusedBy(ask("not-an-id"))).toBe("404 TEMPLATE_NOT_FOUND");
  });

  test("빠졌거나 틀린 값은 거절한다", async () => {
    const pack = await world.publish();
    expect(await refusedBy("pack")).toBe("400 STARTER_INVALID");
    expect(await refusedBy({ ...FIRST })).toBe("400 TEMPLATE_REQUIRED");
    expect(await refusedBy(ask(pack._id, { school: undefined }))).toBe("400 SCHOOLID_REQUIRED");
    expect(await refusedBy(ask(pack._id, { school: { schoolId: "a", schoolName: "새봄학교" } }))).toBe("400 SCHOOLID_INVALID");
    expect(await refusedBy(ask(pack._id, { school: { schoolId: { $ne: "" }, schoolName: "새봄학교" } }))).toBe("400 SCHOOLID_INVALID");
    expect(await refusedBy(ask(pack._id, { school: { schoolId: "saebom" } }))).toBe("400 SCHOOLNAME_REQUIRED");
    expect(await refusedBy(ask(pack._id, { season: { year: "2031학년도" } }))).toBe("400 TERM_REQUIRED");
    expect(await refusedBy(ask(pack._id, { season: { year: "  ", term: "1학기" } }))).toBe("400 YEAR_INVALID");
    expect(await refusedBy(ask(pack._id, { season: { year: "2031학년도", term: "가".repeat(41) } }))).toBe("400 TERM_INVALID");
    expect(await refusedBy(ask(pack._id, { parts: ["boardActivity"] }))).toBe("400 PARTS_INVALID");
  });

  test("본문이 틀린 꾸러미는 학원을 만들기 전에 거절한다", async () => {
    const pack = await world.publish();
    await world.Template.updateOne({ _id: pack._id }, { $set: { "payload.formArchive.0.fields.0.type": "dropdown" } });
    expect(await refusedBy(ask(pack._id))).toBe("400 FORMARCHIVE_INVALID");
    await world.Template.updateOne({ _id: pack._id }, { $set: { version: 99 } });
    expect(await refusedBy(ask(pack._id))).toBe("400 VERSION_INVALID");
  });
});

describe("학원을 만든 뒤: 첫 학교·학기와 꾸러미 적용", () => {
  const start = async (pack, extra = {}, admin = newAdmin()) => {
    const { starter, error } = await checkStarter(ask(pack._id, extra));
    if (error) throw new Error(`checkStarter: ${error.status} ${error.body.message}`);
    return runStarter({ academyId: OTHER, admin, starter });
  };

  test("첫 학교·학기를 만들고 꾸러미를 전부 넣는다. 양식의 작성자는 새 학원의 관리자다", async () => {
    const pack = await world.publish();
    const report = await start(pack);
    expect(report).toMatchObject({ template: { _id: pack._id, title: PACK_TITLE }, school: { schoolId: "saebom", schoolName: "새봄학교" }, season: { year: "2031학년도", term: "1학기" } });
    expect(report).not.toHaveProperty("stoppedAt");
    expect(report.result.complete).toBe(true);
    expect(report.result.items).toHaveLength(12);
    expect(report.result.items.every((item) => item.status === "done")).toBe(true);

    const [school] = await School(OTHER).find({}).lean();
    const [season] = await Season(OTHER).find({}).lean();
    expect(school.formArchive.map((item) => item.label)).toEqual(["학적 등록", "인적 사항", "창의적 체험활동"]);
    expect(season).toMatchObject({ schoolId: "saebom", year: "2031학년도", term: "1학기" });
    expect(String(season.school)).toBe(String(school._id));
    expect(season.formEvaluation.map((item) => item.label)).toEqual(["자기평가", "멘토평가", "점수", "평가"]);
    expect(season.formTimetable.title).toBe("[시험] 주 4일 시간표");
    const forms = await Form(OTHER).find({}).lean();
    expect(forms.map((form) => `${form.type}:${form.userId}`).sort()).toEqual(["print:saebomAdmin", "syllabus:saebomAdmin", "timetable:saebomAdmin"]);
    // 새 학원에 원본 학원의 사람·학교가 따라가지 않는다. 출력 양식의 경로는 새 학교를 가리킨다.
    expect(JSON.stringify([report, school, season, forms])).not.toMatch(HOME_PEOPLE);
    expect(JSON.stringify(forms.find((form) => form.type === "print").data)).toMatch(/saebom\/\/archive\/\/인적 사항/);
  });

  test("뺀 갈래는 넣지 않는다", async () => {
    const pack = await world.publish();
    const report = await start(pack, { parts: ["formArchive", "print"] });
    expect(report.result.items.map(line)).toEqual(["formArchive:학적 등록:done", "formArchive:인적 사항:done", "formArchive:창의적 체험활동:done", "print:[시험] 생활기록부:done"]);
    expect((await Season(OTHER).findOne({}).lean()).formEvaluation).toEqual([]);
    expect((await Form(OTHER).find({}).lean()).map((form) => form.type)).toEqual(["print"]);
  });

  test("덮어쓰지 않는다(#2791): 그 학원의 관리자가 같은 꾸러미를 다시 적용하면 전부 건너뛰고 아무것도 바뀌지 않는다", async () => {
    const pack = await world.publish();
    const report = await start(pack);
    // 학원이 그 사이에 고친 것(기록 양식의 칸)이 다시 적용해도 그대로다.
    await School(OTHER).updateOne({ _id: report.school._id, "formArchive.label": "인적 사항" }, { $set: { "formArchive.$.fields": [{ label: "우리 칸", type: "input" }] } });
    const before = await snapshot(OTHER);
    const admin = person(OTHER, "saebomAdmin", "admin");
    const again = await call(templates.apply, admin, { params: { _id: pack._id }, body: { school: report.school._id, season: report.season._id } });
    expect(again.status).toBe(200);
    expect(again.body.result.items.map((item) => item.status)).toEqual(Array(12).fill("skipped"));
    expect(await snapshot(OTHER)).toEqual(before);
  });

  test("꾸러미 적용이 도중에 실패해도 던지지 않는다: 학교·학기와 들어간 것은 남고, 실패한 것과 남은 것을 알린다", async () => {
    const pack = await world.publish();
    const spy = failOnForm("syllabus");
    const report = await start(pack);
    spy.mockRestore();

    expect(report.school).toMatchObject({ schoolId: "saebom" });
    expect(report.season).toMatchObject({ term: "1학기" });
    expect(report.result).toMatchObject({ complete: false, failed: { part: "syllabus" } });
    expect(report.result.items.map((item) => item.status)).toEqual([...Array(9).fill("done"), "failed", "pending", "pending"]);
    expect(await School(OTHER).countDocuments({})).toBe(1);
    expect((await School(OTHER).findOne({}).lean()).formArchive).toHaveLength(3);

    // 남은 것은 그 학원의 관리자가 다시 적용해 넣는다. 들어간 것은 건너뛴다.
    const admin = person(OTHER, "saebomAdmin", "admin");
    const retry = await call(templates.apply, admin, { params: { _id: pack._id }, body: { school: report.school._id, season: report.season._id } });
    expect(retry.body.result.complete).toBe(true);
    expect(retry.body.result.items.filter((item) => item.status === "done").map(line)).toEqual(["syllabus:[시험] 프로젝트 수업 계획서:done", "seasonSyllabus:[시험] 프로젝트 수업 계획서:done", "print:[시험] 생활기록부:done"]);
  });

  test("학교나 학기를 만들다 실패해도 던지지 않고 멈춘 단계를 알린다", async () => {
    const pack = await world.publish();
    const { starter } = await checkStarter(ask(pack._id));
    const schoolSpy = jest.spyOn(School(OTHER), "create").mockRejectedValue(new Error("학교 저장 실패(시험)"));
    expect(await runStarter({ academyId: OTHER, admin: newAdmin(), starter })).toMatchObject({ stoppedAt: "school", school: null, season: null });
    schoolSpy.mockRestore();

    const seasonSpy = jest.spyOn(Season(OTHER), "create").mockRejectedValue(new Error("학기 저장 실패(시험)"));
    const report = await runStarter({ academyId: OTHER, admin: newAdmin(), starter });
    seasonSpy.mockRestore();
    expect(report).toMatchObject({ stoppedAt: "season", school: { schoolId: "saebom" }, season: null });
    expect(report).not.toHaveProperty("result");
    expect(await Form(OTHER).countDocuments({})).toBe(0);
  });
});

describe("학원 추가 API(POST /academies)", () => {
  const BODY = { academyId: OTHER.replace("-", ""), academyName: "새봄학원", adminId: "saebomAdmin", adminName: "새봄관리자" };
  const create = (body) => call(academies.create, owner(), { body });
  beforeEach(() => {
    Academy.findOne.mockResolvedValue(null);
    // 새 학원의 DB는 시험의 다른 학원 DB가 대신한다(연결을 새로 만들지 않는다).
    Academy.create.mockImplementation(async (fields) => ({ ...fields, academyId: OTHER, dbName: "alter-eval-other" }));
    jest.spyOn(database, "addConnection").mockImplementation(() => {});
  });

  test("시작 꾸러미 없이 만들면 전과 같다(학교를 만들지 않는다)", async () => {
    const { status, body } = await create(BODY);
    expect(status).toBe(200);
    expect(body).not.toHaveProperty("starter");
    expect(Academy.create).toHaveBeenCalledWith({ ...BODY, plans: { ctrl: { unitPrice: 15000 } } });
    expect(await School(OTHER).countDocuments({})).toBe(0);
    expect(await User(OTHER).countDocuments({ userId: "saebomAdmin", auth: "admin" })).toBe(1);
  });

  test("시작 꾸러미를 고르면 학원·관리자를 만든 뒤 첫 학교·학기에 적용하고 결과를 돌려준다", async () => {
    const pack = await world.publish();
    const { status, body } = await create({ ...BODY, starter: ask(pack._id) });
    expect(status).toBe(200);
    expect(body.admin.password).toBeTruthy();
    expect(body.starter.result.complete).toBe(true);
    expect(body.starter.result.items).toHaveLength(12);
    // 학원 문서에는 시작 꾸러미 입력이 섞이지 않는다.
    expect(Academy.create).toHaveBeenCalledWith({ ...BODY, plans: { ctrl: { unitPrice: 15000 } } });
    expect((await Form(OTHER).find({}).lean()).map((form) => form.userId)).toEqual(Array(3).fill("saebomAdmin"));
  });

  test("꾸러미 적용이 실패해도 학원 만들기는 성공으로 끝난다(200, 관리자 비밀번호와 실패한 항목을 함께 준다)", async () => {
    const pack = await world.publish();
    const spy = failOnForm("timetable");
    const { status, body } = await create({ ...BODY, starter: ask(pack._id) });
    spy.mockRestore();
    expect(status).toBe(200);
    expect(body.academy.academyId).toBe(OTHER);
    expect(body.admin.password).toBeTruthy();
    expect(body.starter.result).toMatchObject({ complete: false, failed: { part: "timetable" } });
    expect(body.starter.result.items.filter((item) => item.status === "failed").map(line)).toEqual(["timetable:[시험] 주 4일 시간표:failed"]);
    expect(await User(OTHER).countDocuments({ userId: "saebomAdmin" })).toBe(1);
    expect(await School(OTHER).countDocuments({})).toBe(1);
  });

  test("틀린 시작 꾸러미 입력은 학원을 만들기 전에 거절한다(아무것도 만들지 않는다)", async () => {
    const school = (await world.createPack()).body.template;
    expect(await create({ ...BODY, starter: ask(school._id) })).toEqual({ status: 404, body: { message: "TEMPLATE_NOT_FOUND" } });
    expect(await create({ ...BODY, starter: { template: String(oid()) } })).toEqual({ status: 400, body: { message: "SCHOOLID_REQUIRED" } });
    expect(Academy.create).not.toHaveBeenCalled();
    expect(await User(OTHER).countDocuments({})).toBe(0);
    expect(await School(OTHER).countDocuments({})).toBe(0);
  });
});
