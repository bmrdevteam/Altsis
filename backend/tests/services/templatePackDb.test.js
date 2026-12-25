/**
 * 꾸러미(#2791): 만들기·보이는 범위·미리 보기·적용을 메모리 Mongo로 본다.
 * 가장 중요한 시험은 「이미 있는 것을 덮어쓰지 않는다」와 「미리 보기는 아무것도 쓰지 않는다」다.
 * 자료는 지어낸 것만 쓴다(tests/fixtures/templatePackSample.js).
 */
jest.mock("../../src/models/Template.js", () => require("../helpers/rootTemplateModel.js").mockTemplateModule());
// 알림 모듈은 웹소켓·수강 컨트롤러까지 불러와 jest가 읽지 못한다(templateStoreDb.test.js와 같은 처리).
jest.mock("../../src/services/notifications.js", () => ({ isBoardNotificationEnabled: async () => false }));

import mongoose from "mongoose";
import httpMocks from "node-mocks-http";
import { startEvalMongo, stopEvalMongo, EVAL_ACADEMY } from "../../src/alter/eval/mongo.js";
import { conn } from "../../src/_database/mongodb/index.js";
import { Archive, Enrollment, Form, Registration, School, Season, Syllabus } from "../../src/models/index.js";
import * as templates from "../../src/controllers/templates.js";
import { EVALUATION_AUTH_OPTIONS, EVALUATION_COMBINE_BY, EVALUATION_TYPES, RECORD_DATA_TYPES, RECORD_FIELD_TYPES } from "../../src/constants/schoolForms.js";
import { adminForms, packFile, printPathsOf } from "../fixtures/templatePackSample.js";
import { bindTemplateModel } from "../helpers/rootTemplateModel.js";

const OTHER_ACADEMY = "other-academy";
const oid = () => new mongoose.Types.ObjectId();
const plain = (value) => JSON.parse(JSON.stringify(value));
const COLLECTIONS = [Archive, Enrollment, Form, Registration, School, Season, Syllabus];

let Template;
let source; // { school, season, forms, manager }
let serial = 0;

beforeAll(async () => {
  const connection = await startEvalMongo();
  Template = bindTemplateModel(connection);
  conn[OTHER_ACADEMY] = connection.useDb("alter-eval-other");
});
afterAll(async () => {
  delete conn[OTHER_ACADEMY];
  await stopEvalMongo();
});

const call = async (handler, user, req = {}) => {
  const res = httpMocks.createResponse();
  await handler({ user, body: {}, params: {}, query: {}, ...req }, res);
  return { status: res._getStatusCode(), body: plain(res._getData() || {}) };
};
const person = (academyId, userId, auth, schools = []) => ({ _id: oid(), academyId, userId, userName: `시험 ${userId}`, auth, schools: schools.map((school) => ({ school: school._id, schoolId: school.schoolId, schoolAuth: "manager" })) });
const addSchool = async (academyId, extra = {}) => {
  serial += 1;
  const { insertedId } = await School(academyId).collection.insertOne({ schoolId: `packhs${serial}`, schoolName: `시험학교${serial}`, formArchive: [], deletedFormArchive: [], ...extra });
  return School(academyId).findById(insertedId).lean();
};
const addSeason = async (academyId, school, extra = {}) => {
  const { insertedId } = await Season(academyId).collection.insertOne({ school: school._id, schoolId: school.schoolId, schoolName: school.schoolName, year: "2031학년도", term: "1학기", formEvaluation: [], ...extra });
  return Season(academyId).findById(insertedId).lean();
};
const schoolNow = (academyId, school) => School(academyId).findById(school._id).lean();
const seasonNow = (academyId, season) => Season(academyId).findById(season._id).lean();
const line = (item) => `${item.part}:${item.name}:${item.status || item.action}${item.reason ? `:${item.reason}` : ""}`;

/** 원본 학교: 이슈의 파일 모양대로 기록 양식 3개, 평가 항목 4개(권한은 화면이 계산해 넣은 값), 관리자 양식 3개. */
const seedSource = async () => {
  const file = packFile();
  const school = await addSchool(EVAL_ACADEMY, { schoolId: "samplehs", formArchive: file.formArchive });
  const season = await addSeason(EVAL_ACADEMY, school, { formEvaluation: file.formEvaluation.map((item) => ({ ...item, auth: { edit: { student: true, teacher: true }, view: { student: true, teacher: true } } })) });
  const forms = await Form(EVAL_ACADEMY).create(adminForms("samplehs"));
  return { school, season, forms, manager: person(EVAL_ACADEMY, "sample-manager", "manager", [school]) };
};
const createPack = (user, extra = {}) =>
  call(templates.create, user, {
    body: {
      kind: "pack",
      title: "[시험] 프로젝트 학교 방식",
      scope: "school",
      school: String(source.school._id),
      season: String(source.season._id),
      formArchive: source.school.formArchive.map((item) => item.label),
      formEvaluation: source.season.formEvaluation.map((item) => item.label),
      forms: source.forms.map((form) => String(form._id)),
      ...extra,
    },
  });
const preview = (user, templateId, body) => call(templates.previewApply, user, { params: { _id: String(templateId) }, body });
const apply = (user, templateId, body) => call(templates.apply, user, { params: { _id: String(templateId) }, body });

beforeEach(async () => {
  await Template.deleteMany({});
  for (const academyId of [EVAL_ACADEMY, OTHER_ACADEMY]) for (const model of COLLECTIONS) await model(academyId).deleteMany({});
  source = await seedSource();
});

describe("허용값", () => {
  test("모델의 enum과 변환기가 쓰는 목록이 같다", () => {
    const record = School(EVAL_ACADEMY).schema.path("formArchive").schema;
    expect(record.path("dataType").enumValues).toEqual([...RECORD_DATA_TYPES]);
    expect(record.path("fields").schema.path("type").enumValues).toEqual([...RECORD_FIELD_TYPES]);
    const evaluation = Season(EVAL_ACADEMY).schema.path("formEvaluation").schema;
    expect(evaluation.path("type").enumValues).toEqual([...EVALUATION_TYPES]);
    expect(evaluation.path("combineBy").enumValues).toEqual([...EVALUATION_COMBINE_BY]);
    expect(evaluation.path("authOption").enumValues).toEqual([...EVALUATION_AUTH_OPTIONS]);
    expect(Template.schema.path("kind").enumValues).toContain("pack");
  });
});

describe("꾸러미 만들기", () => {
  test("학교 관리자가 지금 학교의 설정에서 골라 담는다. 본문에 사람·학교 아이디·권한 계산값이 없다", async () => {
    const { status, body } = await createPack(source.manager);
    expect(status).toBe(200);
    expect(body.template).toMatchObject({ kind: "pack", title: "[시험] 프로젝트 학교 방식", scope: "school", academyId: EVAL_ACADEMY, locale: "ko", version: 1 });
    expect(body.template).not.toHaveProperty("payload");

    const { payload } = await Template.findById(body.template._id).lean();
    expect(payload).toMatchObject({ pack: "[시험] 프로젝트 학교 방식", language: "ko", version: 1 });
    expect(payload.formArchive).toEqual(packFile().formArchive.map((item) => ({ authTeacher: "undefined", authParent: "undefined", authManager: "undefined", ...item })));
    expect(payload.formEvaluation).toEqual(packFile().formEvaluation);
    expect(payload.forms.map((form) => form.type)).toEqual(["timetable", "syllabus", "print"]);
    expect(JSON.stringify(payload)).not.toMatch(/samplehs|sample-owner|sample-teacher-09|시험관리자|"auth":/);
  });

  test("고른 것만 담는다", async () => {
    const { body } = await createPack(source.manager, { formArchive: ["인적 사항"], formEvaluation: [], season: undefined, forms: [String(source.forms[0]._id)] });
    const { payload } = await Template.findById(body.template._id).lean();
    expect(payload.formArchive.map((item) => item.label)).toEqual(["인적 사항"]);
    expect(payload.formEvaluation).toEqual([]);
    expect(payload.forms.map((form) => form.title)).toEqual(["[시험] 생활기록부"]);
  });

  test("권한: 그 학교의 학교 관리자만 만든다", async () => {
    const teacher = person(EVAL_ACADEMY, "sample-teacher-11", "member");
    const elsewhere = person(EVAL_ACADEMY, "sample-manager-2", "manager", [await addSchool(EVAL_ACADEMY)]);
    expect((await createPack(teacher)).status).toBe(403);
    expect((await createPack(elsewhere)).status).toBe(403);
    expect((await createPack(person(EVAL_ACADEMY, "sample-admin", "admin"))).status).toBe(200);
    expect(await Template.countDocuments({})).toBe(1);
  });

  test("빠진 값·없는 이름은 거절한다", async () => {
    const refused = async (extra) => {
      const { status, body } = await createPack(source.manager, extra);
      return `${status} ${body.message}`;
    };
    expect(await refused({ title: " " })).toBe("400 TITLE_REQUIRED");
    expect(await refused({ school: undefined })).toBe("400 SCHOOL_REQUIRED");
    expect(await refused({ formArchive: [], formEvaluation: [], forms: [] })).toBe("400 PACK_REQUIRED");
    expect(await refused({ season: undefined })).toBe("400 SEASON_REQUIRED");
    expect(await refused({ formArchive: "인적 사항" })).toBe("400 FORMARCHIVE_INVALID");
    expect(await refused({ forms: ["not-an-id"] })).toBe("400 FORMS_INVALID");
    expect(await refused({ formArchive: ["없는 항목"] })).toBe("404 FORMARCHIVE_NOT_FOUND");
    expect(await refused({ formEvaluation: ["없는 항목"] })).toBe("404 FORMEVALUATION_NOT_FOUND");
    expect(await refused({ forms: [String(oid())] })).toBe("404 FORM_NOT_FOUND");
    expect(await refused({ scope: "public" })).toBe("400 SCOPE_INVALID");
    // 다른 학교의 학기에서 평가 항목을 담을 수 없다.
    const otherSeason = await addSeason(EVAL_ACADEMY, await addSchool(EVAL_ACADEMY), { formEvaluation: packFile().formEvaluation });
    expect(await refused({ season: String(otherSeason._id) })).toBe("404 SEASON_NOT_FOUND");
    expect(await Template.countDocuments({})).toBe(0);
  });

  test("저장된 설정에 허용값이 아닌 칸 종류·권한 값이 있으면 400이다", async () => {
    const bad = async (update, picks) => {
      await School(EVAL_ACADEMY).collection.updateOne({ _id: source.school._id }, { $set: { formArchive: packFile().formArchive } });
      await update();
      const { status, body } = await createPack(source.manager, picks);
      return `${status} ${body.message}`;
    };
    expect(await bad(() => School(EVAL_ACADEMY).collection.updateOne({ _id: source.school._id }, { $set: { "formArchive.0.fields.0.type": "dropdown" } }))).toBe("400 FORMARCHIVE_INVALID");
    expect(await bad(() => School(EVAL_ACADEMY).collection.updateOne({ _id: source.school._id }, { $set: { "formArchive.1.authStudent": "edit" } }))).toBe("400 FORMARCHIVE_INVALID");
    expect(await bad(() => Season(EVAL_ACADEMY).collection.updateOne({ _id: source.season._id }, { $set: { "formEvaluation.0.authOption": "anyone" } }))).toBe("400 FORMEVALUATION_INVALID");
    expect(await Template.countDocuments({})).toBe(0);
  });
});

describe("보이는 범위와 권한", () => {
  let pack;
  let outsider;
  let otherSchool;
  beforeEach(async () => {
    pack = (await createPack(source.manager)).body.template;
    otherSchool = await addSchool(OTHER_ACADEMY);
    outsider = person(OTHER_ACADEMY, "sample-manager", "admin");
  });

  test("다른 학원의 꾸러미는 보이지 않고, 미리 보기·적용·삭제는 404다", async () => {
    expect((await call(templates.find, source.manager, { query: { kind: "pack" } })).body.templates.map((one) => one.title)).toEqual(["[시험] 프로젝트 학교 방식"]);
    expect((await call(templates.find, outsider, { query: { kind: "pack" } })).body.templates).toEqual([]);
    expect((await call(templates.find, outsider)).body.templates).toEqual([]);
    expect((await call(templates.findOne, outsider, { params: { _id: pack._id } })).status).toBe(404);
    expect((await preview(outsider, pack._id, { school: String(otherSchool._id) })).status).toBe(404);
    expect((await apply(outsider, pack._id, { school: String(otherSchool._id) })).status).toBe(404);
    expect((await call(templates.remove, outsider, { params: { _id: pack._id } })).status).toBe(404);
    expect((await schoolNow(OTHER_ACADEMY, otherSchool)).formArchive).toEqual([]);
    expect(await Form(OTHER_ACADEMY).countDocuments({})).toBe(0);
  });

  test("학교 관리자가 아닌 사람에게는 목록에 나오지 않고, 내용 보기·미리 보기·적용은 403이다", async () => {
    const teacher = person(EVAL_ACADEMY, "sample-teacher-11", "member");
    const target = await addSchool(EVAL_ACADEMY);
    expect((await call(templates.find, teacher)).body.templates).toEqual([]);
    expect((await call(templates.find, teacher, { query: { kind: "pack" } })).body.templates).toEqual([]);
    expect((await call(templates.findOne, teacher, { params: { _id: pack._id } })).status).toBe(403);
    expect((await preview(teacher, pack._id, { school: String(target._id) })).status).toBe(403);
    expect((await apply(teacher, pack._id, { school: String(target._id) })).status).toBe(403);
    expect((await schoolNow(EVAL_ACADEMY, target)).formArchive).toEqual([]);
  });

  test("다른 학교의 학교 관리자는 그 학교에만 적용한다", async () => {
    const mine = await addSchool(EVAL_ACADEMY);
    const neighbour = person(EVAL_ACADEMY, "sample-manager-2", "manager", [mine]);
    expect((await preview(neighbour, pack._id, { school: String(source.school._id) })).status).toBe(403);
    expect((await apply(neighbour, pack._id, { school: String(source.school._id) })).status).toBe(403);
    expect((await apply(neighbour, pack._id, { school: String(mine._id), parts: ["formArchive"] })).status).toBe(200);
    expect((await schoolNow(EVAL_ACADEMY, mine)).formArchive).toHaveLength(3);
  });

  test("대상이 틀리면 거절한다: 학교 없음, 다른 학교의 학기, 모르는 갈래, 꾸러미가 아닌 템플릿의 미리 보기", async () => {
    const target = await addSchool(EVAL_ACADEMY);
    const admin = person(EVAL_ACADEMY, "sample-admin", "admin");
    expect(await preview(admin, pack._id, {})).toEqual({ status: 400, body: { message: "SCHOOL_REQUIRED" } });
    expect((await preview(admin, pack._id, { school: String(oid()) })).status).toBe(404);
    expect(await apply(admin, pack._id, { school: String(target._id), season: String(source.season._id) })).toEqual({ status: 404, body: { message: "SEASON_NOT_FOUND" } });
    expect(await apply(admin, pack._id, { school: String(target._id), parts: ["boardActivity"] })).toEqual({ status: 400, body: { message: "PARTS_INVALID" } });
    const single = (await call(templates.create, admin, { body: { kind: "print", source: String(source.forms[0]._id) } })).body.template;
    expect(await preview(admin, single._id, { school: String(target._id) })).toEqual({ status: 400, body: { message: "KIND_INVALID" } });
    expect((await schoolNow(EVAL_ACADEMY, target)).formArchive).toEqual([]);
  });

  test("본문이 틀린 꾸러미는 쓰기 전에 400으로 거절한다", async () => {
    const target = await addSchool(EVAL_ACADEMY);
    await Template.updateOne({ _id: pack._id }, { $set: { "payload.formArchive.2.fields.0.type": "dropdown" } });
    const admin = person(EVAL_ACADEMY, "sample-admin", "admin");
    expect(await preview(admin, pack._id, { school: String(target._id) })).toEqual({ status: 400, body: { message: "FORMARCHIVE_INVALID" } });
    expect(await apply(admin, pack._id, { school: String(target._id) })).toEqual({ status: 400, body: { message: "FORMARCHIVE_INVALID" } });
    expect((await schoolNow(EVAL_ACADEMY, target)).formArchive).toEqual([]);
    expect(await Form(EVAL_ACADEMY).countDocuments({})).toBe(3);
  });
});

describe("다른 학원의 빈 학교에 적용", () => {
  let pack;
  let target;
  let season;
  let admin;
  /** 꾸러미 본문만 다른 학원으로 건넨다. 학원 사이를 잇는 화면(학원 추가·갤러리)은 다음 이슈라, 그 일이 할 복사를 시험이 대신한다. */
  beforeEach(async () => {
    const made = (await createPack(source.manager)).body.template;
    const { _id, ...stored } = await Template.findById(made._id).lean();
    pack = await Template.create({ ...stored, academyId: OTHER_ACADEMY, createdBy: String(oid()) });
    target = await addSchool(OTHER_ACADEMY);
    season = await addSeason(OTHER_ACADEMY, target);
    admin = person(OTHER_ACADEMY, "other-admin", "admin");
  });
  const body = () => ({ school: String(target._id), season: String(season._id) });

  test("미리 보기는 들어갈 것을 알려 주고 아무것도 쓰지 않는다", async () => {
    const before = plain([await schoolNow(OTHER_ACADEMY, target), await seasonNow(OTHER_ACADEMY, season)]);
    const { status, body: seen } = await preview(admin, pack._id, body());
    expect(status).toBe(200);
    expect(seen.plan.school).toEqual({ _id: String(target._id), schoolId: target.schoolId, schoolName: target.schoolName });
    expect(seen.plan.season).toEqual({ _id: String(season._id), year: "2031학년도", term: "1학기" });
    expect(seen.plan.items.map(line)).toEqual([
      "formArchive:학적 등록:add",
      "formArchive:인적 사항:add",
      "formArchive:창의적 체험활동:add",
      "formEvaluation:자기평가:add",
      "formEvaluation:멘토평가:add",
      "formEvaluation:점수:add",
      "formEvaluation:평가:add",
      "timetable:[시험] 주 4일 시간표:add",
      "seasonTimetable:[시험] 주 4일 시간표:add",
      "syllabus:[시험] 프로젝트 수업 계획서:add",
      "seasonSyllabus:[시험] 프로젝트 수업 계획서:add",
      "print:[시험] 생활기록부:add",
    ]);
    expect(plain([await schoolNow(OTHER_ACADEMY, target), await seasonNow(OTHER_ACADEMY, season)])).toEqual(before);
    expect(await Form(OTHER_ACADEMY).countDocuments({})).toBe(0);
  });

  test("적용하면 출력 양식의 경로가 그 학교의 기록 양식·평가 항목을 가리킨다", async () => {
    const student = oid();
    await Registration(OTHER_ACADEMY).collection.insertOne({ season: season._id, school: target._id, user: student, formEvaluation: [] });

    const { status, body: applied } = await apply(admin, pack._id, body());
    expect(status).toBe(200);
    expect(applied.result.complete).toBe(true);
    expect(applied.result.items.every((item) => item.status === "done")).toBe(true);
    expect(applied.result.items).toHaveLength(12);

    const school = await schoolNow(OTHER_ACADEMY, target);
    const term = await seasonNow(OTHER_ACADEMY, season);
    expect(school.formArchive.map((item) => item.label)).toEqual(["학적 등록", "인적 사항", "창의적 체험활동"]);
    expect(school.formArchive[1]).toMatchObject({ dataType: "object", authStudent: "view", authTeacher: "undefined" });
    expect(term.formEvaluation.map((item) => `${item.label}:${item.type}:${item.combineBy}:${item.authOption}`)).toEqual(["자기평가:input:term:editByStudent", "멘토평가:input:year:editByTeacher", "점수:input-number:term:editByTeacher", "평가:select:term:editByTeacherAndStudentCanView"]);
    // 권한은 원본의 값(전부 true)이 아니라 authOption에서 다시 만든 값이다.
    expect(term.formEvaluation[1].auth).toEqual({ edit: { student: false, teacher: true }, view: { student: false, teacher: true } });
    expect((await Registration(OTHER_ACADEMY).findOne({ user: student }).lean()).formEvaluation.map((item) => item.label)).toEqual(["자기평가", "멘토평가", "점수", "평가"]);

    const forms = await Form(OTHER_ACADEMY).find({}).lean();
    expect(forms.map((form) => `${form.type}:${form.title}:${form.userId}`).sort()).toEqual(["print:[시험] 생활기록부:other-admin", "syllabus:[시험] 프로젝트 수업 계획서:other-admin", "timetable:[시험] 주 4일 시간표:other-admin"]);
    expect(term.formTimetable).toMatchObject({ title: "[시험] 주 4일 시간표", data: [expect.objectContaining({ id: "t1" })] });
    expect(term.formSyllabus).toMatchObject({ title: "[시험] 프로젝트 수업 계획서" });
    expect(JSON.stringify(forms)).not.toMatch(/samplehs|sample-teacher-09|\{\{schoolId\}\}/);

    // 경로의 학교 아이디는 대상 학교의 것이고, 가리키는 기록 양식·칸과 평가 항목이 그 학교·학기에 있다.
    const paths = printPathsOf(forms.find((form) => form.type === "print"));
    expect(paths.length).toBe(4);
    for (const path of paths) {
      const [schoolId, section, name, fieldName] = path.split("//");
      expect(schoolId).toBe(target.schoolId);
      if (section === "archive") {
        const item = school.formArchive.find((one) => one.label === name);
        expect(item).toBeTruthy();
        if (fieldName) expect(item.fields.map((field) => field.label)).toContain(fieldName.replace(/\[(누계)?합산\]$/, ""));
      } else {
        expect(section).toBe("evaluation");
        expect(term.formEvaluation.map((item) => item.label)).toContain(name.split("/").pop());
      }
    }
  });

  test("다시 적용하면 전부 건너뛰고 아무것도 바뀌지 않는다", async () => {
    await apply(admin, pack._id, body());
    const before = plain([await schoolNow(OTHER_ACADEMY, target), await seasonNow(OTHER_ACADEMY, season), await Form(OTHER_ACADEMY).find({}).sort({ _id: 1 }).lean()]);
    const { status, body: again } = await apply(admin, pack._id, body());
    expect(status).toBe(200);
    expect(again.result.complete).toBe(true);
    expect(again.result.items.map((item) => item.status)).toEqual(Array(12).fill("skipped"));
    expect([...new Set(again.result.items.map((item) => item.reason))].sort()).toEqual(["assigned", "exists"]);
    expect(plain([await schoolNow(OTHER_ACADEMY, target), await seasonNow(OTHER_ACADEMY, season), await Form(OTHER_ACADEMY).find({}).sort({ _id: 1 }).lean()])).toEqual(before);
  });

  test("학기를 고르지 않으면 평가 항목과 학기 지정을 건너뛰고, 고른 갈래만 넣는다", async () => {
    const { body: applied } = await apply(admin, pack._id, { school: String(target._id), parts: ["formArchive", "formEvaluation", "timetable"] });
    expect(applied.result.complete).toBe(true);
    expect(applied.result.season).toBeNull();
    expect(applied.result.items.filter((item) => item.status === "skipped").map(line)).toEqual([
      ...["자기평가", "멘토평가", "점수", "평가"].map((name) => `formEvaluation:${name}:skipped:noSeason`),
      "seasonTimetable:[시험] 주 4일 시간표:skipped:noSeason",
    ]);
    expect((await Form(OTHER_ACADEMY).find({}).lean()).map((form) => form.type)).toEqual(["timetable"]);
    expect((await seasonNow(OTHER_ACADEMY, season)).formEvaluation).toEqual([]);
  });

  test("도중에 실패하면 거기서 멈추고, 어디까지 들어갔는지 결과에 남는다", async () => {
    const FormModel = Form(OTHER_ACADEMY);
    const realCreate = FormModel.create.bind(FormModel);
    const spy = jest.spyOn(FormModel, "create").mockImplementation((doc) => (doc.type === "syllabus" ? Promise.reject(new Error("강의계획서 저장 실패(시험)")) : realCreate(doc)));
    const { status, body: failed } = await apply(admin, pack._id, body());
    spy.mockRestore();

    expect(status).toBe(500);
    expect(failed.message).toBeTruthy();
    expect(failed.result).toMatchObject({ complete: false, failed: { part: "syllabus" } });
    expect(failed.result.items.map(line)).toEqual([
      "formArchive:학적 등록:done",
      "formArchive:인적 사항:done",
      "formArchive:창의적 체험활동:done",
      "formEvaluation:자기평가:done",
      "formEvaluation:멘토평가:done",
      "formEvaluation:점수:done",
      "formEvaluation:평가:done",
      "timetable:[시험] 주 4일 시간표:done",
      "seasonTimetable:[시험] 주 4일 시간표:done",
      "syllabus:[시험] 프로젝트 수업 계획서:failed",
      "seasonSyllabus:[시험] 프로젝트 수업 계획서:pending",
      "print:[시험] 생활기록부:pending",
    ]);
    // 결과가 말한 대로 들어가 있다.
    expect((await schoolNow(OTHER_ACADEMY, target)).formArchive).toHaveLength(3);
    expect((await seasonNow(OTHER_ACADEMY, season)).formEvaluation).toHaveLength(4);
    expect((await Form(OTHER_ACADEMY).find({}).lean()).map((form) => form.type)).toEqual(["timetable"]);
    expect((await seasonNow(OTHER_ACADEMY, season)).formSyllabus).toBeUndefined();

    // 다시 적용하면 들어간 것은 건너뛰고 나머지가 들어간다.
    const { status: retried, body: rest } = await apply(admin, pack._id, body());
    expect(retried).toBe(200);
    expect(rest.result.items.filter((item) => item.status === "done").map(line)).toEqual(["syllabus:[시험] 프로젝트 수업 계획서:done", "seasonSyllabus:[시험] 프로젝트 수업 계획서:done", "print:[시험] 생활기록부:done"]);
    expect(await Form(OTHER_ACADEMY).countDocuments({})).toBe(3);
  });
});

describe("이름이 겹치는 학교에 적용(덮어쓰지 않는다)", () => {
  /** 쓰던 학교: 같은 이름의 기록 양식(칸이 다르다)과 학생 값, 휴지통의 같은 이름, 같은 이름의 평가 항목·양식, 지정된 시간표. */
  const usedSchool = async () => {
    const school = await addSchool(EVAL_ACADEMY, {
      formArchive: [{ label: "인적 사항", dataType: "object", fields: [{ label: "이름", type: "input", options: [], runningTotal: false, total: false }], authTeacher: "viewAndEditStudents", authStudent: "undefined", authParent: "undefined", authManager: "viewAndEdit" }],
      deletedFormArchive: [{ label: "학적 등록", dataType: "array", fields: [{ label: "옛 칸", type: "input" }], deletedAt: new Date("2031-02-01T00:00:00.000Z") }],
    });
    const season = await addSeason(EVAL_ACADEMY, school, {
      formEvaluation: [{ label: "점수", type: "input", options: [], combineBy: "year", authOption: "editByStudent", auth: { edit: { student: true, teacher: false }, view: { student: true, teacher: true } } }],
      formTimetable: { title: "쓰던 시간표", data: [{ id: "old", type: "table" }] },
    });
    await Archive(EVAL_ACADEMY).collection.insertOne({ user: oid(), school: school._id, schoolId: school.schoolId, data: "encrypted-sample-value" });
    return { school, season, admin: person(EVAL_ACADEMY, "sample-admin", "admin") };
  };

  test("같은 이름은 건너뛰고 무엇을 건너뛰었는지 알린다. 있던 항목·칸·학생 값·지정된 양식은 그대로다", async () => {
    const pack = (await createPack(source.manager)).body.template;
    const { school, season, admin } = await usedSchool();
    const before = plain({ school: await schoolNow(EVAL_ACADEMY, school), season: await seasonNow(EVAL_ACADEMY, season), archives: await Archive(EVAL_ACADEMY).collection.find({}).toArray(), forms: await Form(EVAL_ACADEMY).find({}).sort({ _id: 1 }).lean() });
    const target = { school: String(school._id), season: String(season._id) };
    const printTitle = `[시험] 생활기록부 (${school.schoolName})`;

    const seen = await preview(admin, pack._id, target);
    const { status, body: applied } = await apply(admin, pack._id, target);
    expect(status).toBe(200);
    expect(applied.result.complete).toBe(true);
    // 미리 보기가 말한 대로 적용된다.
    expect(applied.result.items.map(({ status: _status, ...item }) => item)).toEqual(seen.body.plan.items);
    expect(applied.result.items.filter((item) => item.status === "skipped").map(line)).toEqual([
      "formArchive:학적 등록:skipped:inTrash",
      "formArchive:인적 사항:skipped:exists",
      "formEvaluation:점수:skipped:exists",
      "timetable:[시험] 주 4일 시간표:skipped:exists",
      "seasonTimetable:[시험] 주 4일 시간표:skipped:assigned",
      "syllabus:[시험] 프로젝트 수업 계획서:skipped:exists",
    ]);
    // 양식은 학원 공용이다: 내용이 같은 강의계획서는 다시 만들지 않고 학기에 지정만 하고,
    // 경로의 학교가 다른 출력 양식은 있던 것을 두고 학교 이름을 붙여 새로 만든다.
    expect(applied.result.items.filter((item) => item.status === "done").map(line)).toEqual([
      "formArchive:창의적 체험활동:done",
      "formEvaluation:자기평가:done",
      "formEvaluation:멘토평가:done",
      "formEvaluation:평가:done",
      "seasonSyllabus:[시험] 프로젝트 수업 계획서:done",
      `print:${printTitle}:done`,
    ]);

    const after = { school: plain(await schoolNow(EVAL_ACADEMY, school)), season: plain(await seasonNow(EVAL_ACADEMY, season)) };
    expect(after.school.formArchive[0]).toEqual(before.school.formArchive[0]);
    expect(after.school.formArchive.map((item) => item.label)).toEqual(["인적 사항", "창의적 체험활동"]);
    expect(after.school.deletedFormArchive).toEqual(before.school.deletedFormArchive);
    expect(after.season.formEvaluation[0]).toEqual(before.season.formEvaluation[0]);
    expect(after.season.formEvaluation.map((item) => item.label)).toEqual(["점수", "자기평가", "멘토평가", "평가"]);
    expect(after.season.formTimetable).toEqual(before.season.formTimetable);
    expect(after.season.formSyllabus.title).toBe("[시험] 프로젝트 수업 계획서");
    expect(plain(await Archive(EVAL_ACADEMY).collection.find({}).toArray())).toEqual(before.archives);

    // 있던 양식 셋은 한 글자도 바뀌지 않았고, 새 출력 양식의 경로는 대상 학교를 가리킨다.
    const forms = plain(await Form(EVAL_ACADEMY).find({}).sort({ _id: 1 }).lean());
    expect(forms.slice(0, 3)).toEqual(before.forms);
    expect(forms).toHaveLength(4);
    expect(forms[3]).toMatchObject({ type: "print", title: printTitle });
    expect(printPathsOf(forms[3]).every((path) => path.startsWith(`${school.schoolId}//`))).toBe(true);
    expect(printPathsOf(before.forms.find((form) => form.type === "print")).every((path) => path.startsWith("samplehs//"))).toBe(true);

    // 다시 적용해도 양식이 또 생기지 않는다.
    const again = await apply(admin, pack._id, target);
    expect(again.body.result.items.filter((item) => item.status === "done")).toEqual([]);
    expect(await Form(EVAL_ACADEMY).countDocuments({})).toBe(4);
  });

  test("평가 값·시간표·강의계획서 값이 든 학기는 잠긴 것으로 보고 건너뛴다", async () => {
    const pack = (await createPack(source.manager)).body.template;
    await Form(EVAL_ACADEMY).deleteMany({});
    const school = await addSchool(EVAL_ACADEMY);
    const season = await addSeason(EVAL_ACADEMY, school);
    await Enrollment(EVAL_ACADEMY).collection.insertOne({ season: season._id, syllabus: oid(), student: oid(), hasEvaluation: true });
    await Syllabus(EVAL_ACADEMY).collection.insertOne({ season: season._id, time: [{ label: "월1", day: "월" }], info: { "수업 목표": "sample" } });

    const { body: applied } = await apply(person(EVAL_ACADEMY, "sample-admin", "admin"), pack._id, { school: String(school._id), season: String(season._id) });
    expect(applied.result.complete).toBe(true);
    expect(applied.result.items.filter((item) => item.status === "skipped").map(line)).toEqual([
      ...["자기평가", "멘토평가", "점수", "평가"].map((name) => `formEvaluation:${name}:skipped:hasData`),
      "seasonTimetable:[시험] 주 4일 시간표:skipped:hasData",
      "seasonSyllabus:[시험] 프로젝트 수업 계획서:skipped:hasData",
    ]);
    const term = await seasonNow(EVAL_ACADEMY, season);
    expect(term.formEvaluation).toEqual([]);
    expect(term.formTimetable).toBeUndefined();
    expect(term.formSyllabus).toBeUndefined();
    expect(await Form(EVAL_ACADEMY).countDocuments({})).toBe(3);
  });

  test("계획을 세운 뒤에 같은 이름이 생겼으면 덮어쓰지 않고 멈춘다", async () => {
    const pack = (await createPack(source.manager)).body.template;
    const school = await addSchool(EVAL_ACADEMY);
    const SchoolModel = School(EVAL_ACADEMY);
    const realUpdate = SchoolModel.updateOne.bind(SchoolModel);
    // 계획과 쓰기 사이에 다른 관리자가 같은 이름의 항목을 더한다.
    const spy = jest.spyOn(SchoolModel, "updateOne").mockImplementation(async (...args) => {
      await SchoolModel.collection.updateOne({ _id: school._id }, { $push: { formArchive: { label: "인적 사항", dataType: "object", fields: [{ label: "먼저 만든 칸", type: "input" }] } } });
      return realUpdate(...args);
    });
    const { status, body: failed } = await apply(person(EVAL_ACADEMY, "sample-admin", "admin"), pack._id, { school: String(school._id), parts: ["formArchive"] });
    spy.mockRestore();
    expect(status).toBe(500);
    expect(failed.result).toMatchObject({ complete: false, failed: { part: "formArchive" } });
    expect(failed.result.items.map((item) => item.status)).toEqual(["failed", "failed", "failed"]);
    const after = await schoolNow(EVAL_ACADEMY, school);
    expect(after.formArchive.map((item) => item.label)).toEqual(["인적 사항"]);
    expect(after.formArchive[0].fields.map((field) => field.label)).toEqual(["먼저 만든 칸"]);
  });
});
