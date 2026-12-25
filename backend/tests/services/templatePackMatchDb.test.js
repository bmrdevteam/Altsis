/**
 * 꾸러미 맞추기와 학교 추가 때 시작 양식(#2808)을 메모리 Mongo로 본다.
 * 가장 중요한 시험은 「맞출 것이 없거나 고르지 않은 꾸러미는 전과 같다」, 「꾸러미 원본이 바뀌지 않는다」,
 * 「학교 추가와 함께 적용해도 덮어쓰지 않는다」다. 자료는 지어낸 것만 쓴다.
 */
jest.mock("../../src/models/Template.js", () => require("../helpers/rootTemplateModel.js").mockTemplateModule());
// 알림 모듈은 웹소켓·수강 컨트롤러까지 불러와 jest가 읽지 못한다(templateStoreDb.test.js와 같은 처리).
jest.mock("../../src/services/notifications.js", () => ({ isBoardNotificationEnabled: async () => false }));
jest.mock("../../src/_s3/fileBucket.js", () => ({ fileS3: {}, fileBucket: "test-bucket" }));

import { Form, Registration, School, Season } from "../../src/models/index.js";
import * as schools from "../../src/controllers/schools.js";
import * as templates from "../../src/controllers/templates.js";
import { HOME, OTHER, addSchool, addSeason, call, line, oid, person, plain, packWorld, snapshot } from "../helpers/packWorld.js";

const world = packWorld();
const cell = (location) => ({ id: "c", type: "data", dataText: [{ tag: "DATA", location }] });
/** 학기 이름이 경로와 조건에 박힌 출력 양식. */
const reportCard = (schoolId) => ({
  type: "print",
  title: "[시험] 성적표",
  userId: "sample-owner",
  userName: "시험관리자",
  data: [
    {
      id: "r1",
      type: "table",
      data: {
        columns: [1, 1],
        dataRepeat: { by: `${schoolId}//evaluation`, index: 0 },
        dataFilter: [
          { key: "f1", by: "1학기/점수", operator: "notEmpty", value: "" },
          { key: "f2", by: "학년", operator: "===", value: "1학년" },
          { key: "f3", by: "교과", operator: "===", value: "국어" },
        ],
        table: [[cell(`${schoolId}//evaluation//교과`), cell(`${schoolId}//evaluation//1학기/점수`)]],
      },
    },
  ],
});

const preview = (user, templateId, body) => call(templates.previewApply, user, { params: { _id: String(templateId) }, body });
const apply = (user, templateId, body) => call(templates.apply, user, { params: { _id: String(templateId) }, body });
const storedPack = (templateId) => world.Template.findById(templateId).lean().then(plain);
const tableOf = (form) => form.data[0].data;

/** 성적표가 든 꾸러미를 다른 학원으로 건넨다(「전체」로 올린다). 받는 학교는 학기 이름이 「1쿼터」다. */
const setup = async (extra = {}) => {
  const [card] = await Form(HOME).create([reportCard("samplehs")]);
  const pack = await world.publish({ forms: [String(card._id)], ...extra });
  const target = await addSchool(OTHER, { formArchive: [{ label: "우리 학적", dataType: "array", fields: [{ label: "학년", type: "select", options: ["7학년", "8학년"] }] }] });
  const season = await addSeason(OTHER, target, { term: "1쿼터", subjects: { label: ["교과", "과목"], data: [["언어", "글쓰기"], ["셈", "기하"]] } });
  await addSeason(OTHER, target, { term: "2쿼터" });
  await Registration(OTHER).collection.insertOne({ season: season._id, school: target._id, user: oid(), grade: "9학년" });
  const admin = person(OTHER, "other-admin", "admin");
  return { pack, target, season, admin, body: (more = {}) => ({ school: String(target._id), season: String(season._id), ...more }) };
};

describe("맞출 것이 없는 꾸러미", () => {
  test("미리 보기와 적용 결과에 맞추기가 실리지 않고, 빈 맞추기를 보내도 같다", async () => {
    const pack = await world.publish({ formArchive: ["인적 사항"], forms: world.source.forms.filter((form) => form.type !== "print").map((form) => String(form._id)) });
    const target = await addSchool(OTHER);
    const season = await addSeason(OTHER, target, { term: "1쿼터" });
    const admin = person(OTHER, "other-admin", "admin");
    const body = { school: String(target._id), season: String(season._id) };

    const seen = await preview(admin, pack._id, body);
    expect(seen.status).toBe(200);
    expect(Object.keys(seen.body)).toEqual(["plan"]);
    expect(Object.keys(seen.body.plan)).toEqual(["school", "season", "items"]);
    expect(await preview(admin, pack._id, { ...body, match: {} })).toEqual(seen);
    expect(await preview(admin, pack._id, { ...body, match: { term: {} } })).toEqual(seen);
    // 없는 이름을 맞추려 하면 거절한다.
    expect(await preview(admin, pack._id, { ...body, match: { term: { "1학기": "1쿼터" } } })).toMatchObject({ status: 400, body: { message: "MATCH_INVALID" } });

    const applied = await apply(admin, pack._id, body);
    expect(applied.status).toBe(200);
    expect(Object.keys(applied.body.result)).toEqual(["school", "season", "items", "complete"]);
    expect(applied.body.result.items.every((item) => item.status === "done")).toBe(true);
  });
});

describe("학기 이름이 다른 학교에 적용", () => {
  test("미리 보기가 맞출 이름과 이 학교의 이름을 보여 준다. 같은 이름이 없으면 비어 있다", async () => {
    const { pack, admin, body } = await setup();
    const { status, body: seen } = await preview(admin, pack._id, body());
    expect(status).toBe(200);
    expect(seen.plan.match).toEqual([
      { kind: "term", names: [{ from: "1학기", to: "" }], options: ["1쿼터", "2쿼터"] },
      { kind: "grade", names: [{ from: "1학년", to: "" }, { from: "2학년", to: "" }, { from: "3학년", to: "" }], options: ["7학년", "8학년", "9학년"] },
      { kind: "subject", names: [{ from: "국어", to: "" }], options: ["언어", "글쓰기", "셈", "기하"] },
    ]);
    // 고른 것은 고른 대로, 이 학교에 같은 이름이 있으면 그 이름이 기본값이다.
    await Season(OTHER).collection.insertOne({ school: (await School(OTHER).findOne({}).lean())._id, year: "2030학년도", term: "1학기" });
    const again = await preview(admin, pack._id, body({ match: { grade: { "1학년": "7학년", "2학년": "" } } }));
    expect(again.body.plan.match[0]).toEqual({ kind: "term", names: [{ from: "1학기", to: "1학기" }], options: ["1쿼터", "2쿼터", "1학기"] });
    expect(again.body.plan.match[1].names).toEqual([{ from: "1학년", to: "7학년" }, { from: "2학년", to: "" }, { from: "3학년", to: "" }]);
    expect(await Form(OTHER).countDocuments({})).toBe(0);
  });

  test("맞추기를 해서 적용하면 출력 양식의 경로·조건값과 기록 양식의 선택지가 그 학교의 이름을 가리킨다. 꾸러미 원본은 그대로다", async () => {
    const { pack, target, admin, body } = await setup();
    const before = await storedPack(pack._id);
    const match = { term: { "1학기": "1쿼터" }, grade: { "1학년": "7학년", "2학년": "8학년" }, subject: { 국어: "언어" } };

    const { status, body: applied } = await apply(admin, pack._id, body({ match }));
    expect(status).toBe(200);
    expect(applied.result.complete).toBe(true);
    expect(applied.result).not.toHaveProperty("match");

    const card = await Form(OTHER).findOne({ type: "print", title: "[시험] 성적표" }).lean();
    expect(tableOf(card).table[0].map((one) => one.dataText[0].location)).toEqual([`${target.schoolId}//evaluation//교과`, `${target.schoolId}//evaluation//1쿼터/점수`]);
    expect(tableOf(card).dataFilter.map((filter) => `${filter.by}:${filter.value}`)).toEqual(["1쿼터/점수:", "학년:7학년", "교과:언어"]);
    const school = await School(OTHER).findById(target._id).lean();
    // 있던 기록 양식은 그대로고, 새로 들어간 기록 양식의 학년 선택지는 맞춘 이름이다(맞추지 않은 3학년은 그대로).
    expect(school.formArchive[0]).toMatchObject({ label: "우리 학적", fields: [expect.objectContaining({ options: ["7학년", "8학년"] })] });
    expect(school.formArchive.find((item) => item.label === "학적 등록").fields[0].options).toEqual(["7학년", "8학년", "3학년"]);
    // 적용했으니 사용 횟수(#2813)만 하나 올랐다. 본문을 비롯한 나머지는 그대로다.
    expect(await storedPack(pack._id)).toEqual({ ...before, useCount: 1 });

    // 같은 맞추기로 다시 적용하면 전부 건너뛴다(덮어쓰지 않는다).
    const again = await apply(admin, pack._id, body({ match }));
    expect(again.body.result.items.every((item) => item.status === "skipped")).toBe(true);
    // 다른 맞추기로 다시 적용해도 있던 양식은 고치지 않고, 「이름 (학교 이름)」으로 따로 만든다.
    const stored = plain(card);
    const other = await apply(admin, pack._id, body({ match: { term: { "1학기": "2쿼터" } }, parts: ["print"] }));
    expect(other.body.result.items.map(line)).toEqual([`print:[시험] 성적표 (${target.schoolName}):done`]);
    expect(plain(await Form(OTHER).findById(card._id).lean())).toEqual(stored);
  });

  test("맞추기를 비우면 원래 이름 그대로다", async () => {
    const { pack, target, admin, body } = await setup();
    const withBlank = await apply(admin, pack._id, body({ match: { term: { "1학기": "" } } }));
    expect(withBlank.status).toBe(200);
    const card = await Form(OTHER).findOne({ type: "print" }).lean();
    expect(tableOf(card).table[0][1].dataText[0].location).toBe(`${target.schoolId}//evaluation//1학기/점수`);
    expect(tableOf(card).dataFilter.map((filter) => `${filter.by}:${filter.value}`)).toEqual(["1학기/점수:", "학년:1학년", "교과:국어"]);
    expect((await School(OTHER).findById(target._id).lean()).formArchive.find((item) => item.label === "학적 등록").fields[0].options).toEqual(["1학년", "2학년", "3학년"]);

    // 맞추기를 아예 보내지 않은 적용과 한 글자도 다르지 않다.
    const twin = await addSchool(OTHER, { schoolId: target.schoolId + "x" });
    await Form(OTHER).deleteMany({});
    await apply(admin, pack._id, { school: String(twin._id) });
    const plainCard = await Form(OTHER).findOne({ type: "print" }).lean();
    expect(JSON.stringify(plainCard.data).split(twin.schoolId).join(target.schoolId)).toBe(JSON.stringify(card.data));
  });

  test("틀린 맞추기는 아무것도 쓰지 않고 거절한다: 모르는 종류, 꾸러미에 없는 이름, 이 학교에 없는 이름, 틀린 모양", async () => {
    const { pack, admin, body } = await setup();
    const before = await snapshot(OTHER);
    for (const match of ["term", [], { season: {} }, { term: "1쿼터" }, { term: { "3학기": "1쿼터" } }, { term: { "1학기": "여름학기" } }, { term: { "1학기": 1 } }, { grade: { "1학년": "a//b" } }]) {
      expect(await preview(admin, pack._id, body({ match }))).toMatchObject({ status: 400, body: { message: "MATCH_INVALID" } });
      expect(await apply(admin, pack._id, body({ match }))).toMatchObject({ status: 400, body: { message: "MATCH_INVALID" } });
    }
    expect(await snapshot(OTHER)).toEqual(before);
  });
});

describe("학원 관리자가 학교를 추가하며 시작 양식을 고른다", () => {
  const admin = () => person(HOME, "sample-admin", "admin");
  const add = (user, body) => call(schools.create, user, { body: { schoolId: "saebom", schoolName: "새봄학교", ...body } });
  const SEASON = { year: "2032학년도", term: "1학기" };

  test("시작 양식을 고르지 않으면 전과 같이 빈 학교다", async () => {
    const { status, body } = await add(admin(), {});
    expect(status).toBe(200);
    expect(Object.keys(body)).toEqual(["school"]);
    expect(body.school).toMatchObject({ schoolId: "saebom", schoolName: "새봄학교", formArchive: [] });
    expect(await Season(HOME).countDocuments({ school: body.school._id })).toBe(0);
  });

  test("「우리 학교」 꾸러미: 학교와 첫 학기를 만든 뒤 적용하고 결과를 알린다. 있던 학교·학기·양식은 덮어쓰지 않는다", async () => {
    const pack = (await world.createPack()).body.template;
    const before = await snapshot(HOME);
    const user = admin();
    const { status, body } = await add(user, { starter: { template: pack._id, season: SEASON } });
    expect(status).toBe(200);
    expect(body.starter).toMatchObject({ template: { _id: pack._id }, school: { _id: body.school._id, schoolId: "saebom", schoolName: "새봄학교" }, season: SEASON });
    expect(body.starter).not.toHaveProperty("stoppedAt");
    expect(body.starter.result.complete).toBe(true);
    // 양식은 학원 공용이다: 내용이 같은 시간표·강의계획서는 다시 만들지 않고 그 양식을 새 학기에 지정하고, 출력 양식은 새 학교의 것을 따로 만든다.
    expect(body.starter.result.items.map(line)).toEqual([
      "formArchive:학적 등록:done",
      "formArchive:인적 사항:done",
      "formArchive:창의적 체험활동:done",
      "formEvaluation:자기평가:done",
      "formEvaluation:멘토평가:done",
      "formEvaluation:점수:done",
      "formEvaluation:평가:done",
      "timetable:[시험] 주 4일 시간표:skipped:exists",
      "seasonTimetable:[시험] 주 4일 시간표:done",
      "syllabus:[시험] 프로젝트 수업 계획서:skipped:exists",
      "seasonSyllabus:[시험] 프로젝트 수업 계획서:done",
      "print:[시험] 생활기록부 (새봄학교):done",
    ]);

    const [oldSchools, oldSeasons, oldForms] = before;
    const [schoolsNow, seasonsNow, formsNow] = await snapshot(HOME);
    const byId = (list) => new Map(list.map((one) => [one._id, one]));
    for (const [old, now] of [[oldSchools, schoolsNow], [oldSeasons, seasonsNow], [oldForms, formsNow]]) {
      for (const one of old) expect(byId(now).get(one._id)).toEqual(one);
    }
    expect([schoolsNow.length - oldSchools.length, seasonsNow.length - oldSeasons.length, formsNow.length - oldForms.length]).toEqual([1, 1, 1]);
    const made = formsNow.find((form) => form.title === "[시험] 생활기록부 (새봄학교)");
    expect(made.userId).toBe(user.userId);
    expect(JSON.stringify(made.data)).toMatch(/saebom\/\/archive\/\/인적 사항/);
    expect(JSON.stringify(made.data)).not.toMatch(/samplehs/);
    const season = seasonsNow.find((one) => one.school === body.school._id);
    expect(season).toMatchObject({ ...SEASON, schoolId: "saebom", formTimetable: { title: "[시험] 주 4일 시간표" } });
  });

  test("「전체」 꾸러미도 고를 수 있고, 갈래를 뺄 수 있다", async () => {
    const pack = await world.publish();
    const other = person(OTHER, "other-admin", "admin");
    const { status, body } = await call(schools.create, other, { body: { schoolId: "saebom", schoolName: "새봄학교", starter: { template: pack._id, parts: ["formArchive"], season: SEASON } } });
    expect(status).toBe(200);
    expect(body.starter.result.items.map(line)).toEqual(["formArchive:학적 등록:done", "formArchive:인적 사항:done", "formArchive:창의적 체험활동:done"]);
    expect(await Form(OTHER).countDocuments({})).toBe(0);
  });

  test("볼 수 없는 꾸러미(「나만」, 다른 학원의 「우리 학교」)와 틀린 입력은 학교를 만들기 전에 거절한다", async () => {
    const mine = (await world.createPack({ title: "[시험] 나만 꾸러미", scope: "private" })).body.template;
    const school = (await world.createPack()).body.template;
    const refused = async (user, starter) => {
      const { status, body } = await call(schools.create, user, { body: { schoolId: "saebom", schoolName: "새봄학교", starter } });
      return `${status} ${body.message}`;
    };
    expect(await refused(admin(), { template: mine._id, season: SEASON })).toBe("404 TEMPLATE_NOT_FOUND");
    // 만든 사람 본인에게도 「나만」 꾸러미는 시작 양식이 아니다.
    expect(await refused({ ...admin(), _id: world.source.manager._id }, { template: mine._id, season: SEASON })).toBe("404 TEMPLATE_NOT_FOUND");
    expect(await refused(person(OTHER, "other-admin", "admin"), { template: school._id, season: SEASON })).toBe("404 TEMPLATE_NOT_FOUND");
    expect(await refused(admin(), { template: school._id, season: { year: "2032학년도" } })).toBe("400 TERM_REQUIRED");
    expect(await refused(admin(), { template: school._id, season: SEASON, parts: ["boardActivity"] })).toBe("400 PARTS_INVALID");
    expect(await refused(admin(), { season: SEASON })).toBe("400 TEMPLATE_REQUIRED");
    expect(await School(HOME).countDocuments({ schoolId: "saebom" })).toBe(0);
    expect(await School(OTHER).countDocuments({ schoolId: "saebom" })).toBe(0);
  });
});
