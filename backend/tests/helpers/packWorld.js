/**
 * 꾸러미 시험이 함께 쓰는 자리 만들기(#2798): 메모리 Mongo의 두 학원, 원본 학교(기록 양식·평가 항목·관리자 양식), 컨트롤러 부르기.
 * 자료는 지어낸 것만 쓴다(tests/fixtures/templatePackSample.js).
 *
 *   jest.mock("../../src/models/Template.js", () => require("../helpers/rootTemplateModel.js").mockTemplateModule());
 *   const world = packWorld();   // beforeAll·afterAll·beforeEach를 건다
 */
import mongoose from "mongoose";
import httpMocks from "node-mocks-http";
import { startEvalMongo, stopEvalMongo, EVAL_ACADEMY } from "../../src/alter/eval/mongo.js";
import { conn } from "../../src/_database/mongodb/index.js";
import { Archive, Enrollment, Form, Registration, School, Season, Syllabus, User } from "../../src/models/index.js";
import * as templateHandlers from "../../src/controllers/templates.js";
import * as sharing from "../../src/controllers/templateSharing.js";
const templates = { ...templateHandlers, ...sharing };
import { adminForms, packFile } from "../fixtures/templatePackSample.js";
import { bindTemplateModel } from "./rootTemplateModel.js";

export const HOME = EVAL_ACADEMY;
export const OTHER = "other-academy";
export const PACK_TITLE = "[시험] 프로젝트 학교 방식";
/** 원본 학원의 사람·학교를 가리키는 글자. 학원 밖으로 나가는 응답에 있으면 안 된다. */
export const HOME_PEOPLE = /sample-manager|시험 sample-manager|sample-owner|시험관리자|sample-teacher-09|시험교사09|samplehs/;

export const oid = () => new mongoose.Types.ObjectId();
export const plain = (value) => JSON.parse(JSON.stringify(value));
export const line = (item) => `${item.part}:${item.name}:${item.status || item.action}${item.reason ? `:${item.reason}` : ""}`;

export const call = async (handler, user, req = {}) => {
  const res = httpMocks.createResponse();
  await handler({ user, body: {}, params: {}, query: {}, ...req }, res);
  return { status: res._getStatusCode(), body: plain(res._getData() || {}) };
};
export const person = (academyId, userId, auth, schools = []) => ({ _id: oid(), academyId, userId, userName: `시험 ${userId}`, auth, schools: schools.map((school) => ({ school: school._id, schoolId: school.schoolId, schoolAuth: "manager" })) });
export const owner = () => ({ _id: oid(), academyId: "root", userId: "sample-root", userName: "시험 소유자", auth: "owner", schools: [] });

let serial = 0;
export const addSchool = async (academyId, extra = {}) => {
  serial += 1;
  const { insertedId } = await School(academyId).collection.insertOne({ schoolId: `globalhs${serial}`, schoolName: `시험학교${serial}`, formArchive: [], deletedFormArchive: [], ...extra });
  return School(academyId).findById(insertedId).lean();
};
export const addSeason = async (academyId, school, extra = {}) => {
  const { insertedId } = await Season(academyId).collection.insertOne({ school: school._id, schoolId: school.schoolId, schoolName: school.schoolName, year: "2031학년도", term: "1학기", formEvaluation: [], ...extra });
  return Season(academyId).findById(insertedId).lean();
};
/** 그 학원의 학교·학기·양식 전부(덮어쓰지 않았는지 견줄 때). */
export const snapshot = async (academyId) =>
  plain([await School(academyId).find({}).sort({ _id: 1 }).lean(), await Season(academyId).find({}).sort({ _id: 1 }).lean(), await Form(academyId).find({}).sort({ _id: 1 }).lean()]);

const COLLECTIONS = [Archive, Enrollment, Form, Registration, School, Season, Syllabus, User];

/**
 * @returns {{ Template: object, source: { school: object, season: object, forms: object[], manager: object }, createPack: Function, publish: Function }}
 *   Template·source는 시험이 도는 동안에만 읽는다(beforeAll·beforeEach가 채운다)
 */
export const packWorld = () => {
  const world = { Template: null, source: null };

  beforeAll(async () => {
    const connection = await startEvalMongo();
    world.Template = bindTemplateModel(connection);
    conn[OTHER] = connection.useDb("alter-eval-other");
  });
  afterAll(async () => {
    delete conn[OTHER];
    await stopEvalMongo();
  });
  beforeEach(async () => {
    await world.Template.deleteMany({});
    for (const academyId of [HOME, OTHER]) for (const model of COLLECTIONS) await model(academyId).deleteMany({});
    const file = packFile();
    const school = await addSchool(HOME, { schoolId: "samplehs", formArchive: file.formArchive });
    const season = await addSeason(HOME, school, { formEvaluation: file.formEvaluation.map((item) => ({ ...item, auth: { edit: { student: true, teacher: true }, view: { student: true, teacher: true } } })) });
    const forms = await Form(HOME).create(adminForms("samplehs"));
    world.source = { school, season, forms, manager: person(HOME, "sample-manager", "manager", [school]) };
  });

  /** 원본 학교의 학교 관리자가 「우리 학교」 꾸러미를 만든다. */
  world.createPack = (extra = {}, user = world.source.manager) =>
    call(templates.create, user, {
      body: {
        kind: "pack",
        title: PACK_TITLE,
        scope: "school",
        school: String(world.source.school._id),
        season: String(world.source.season._id),
        formArchive: world.source.school.formArchive.map((item) => item.label),
        formEvaluation: world.source.season.formEvaluation.map((item) => item.label),
        forms: world.source.forms.map((form) => String(form._id)),
        ...extra,
      },
    });
  /** 꾸러미를 만들고 소유자가 「전체」로 올린다. */
  world.publish = async (extra = {}) => {
    const made = (await world.createPack(extra)).body.template;
    const { status, body } = await call(templates.updateScope, owner(), { params: { _id: made._id }, body: { scope: "global" } });
    if (status !== 200) throw new Error(`publish failed: ${status} ${body.message}`);
    return body.template;
  };
  return world;
};
