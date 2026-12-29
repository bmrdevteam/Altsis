/** 백업 복구(PUT /academies/:academyId/restore). 메모리 Mongo로 권한과 데이터 보존을 본다. */
jest.mock("../../src/_database/redis/index.js", () => require("../helpers/driveWorld.js").mockRedis());

import httpMocks from "node-mocks-http";
import mongoose from "mongoose";
import { restoreBackup } from "../../src/controllers/academyBackup.js";
import { startEvalMongo, stopEvalMongo, EVAL_ACADEMY as HOME } from "../../src/alter/eval/mongo.js";
import { Archive, Enrollment, Season, User } from "../../src/models/index.js";

const oid = () => new mongoose.Types.ObjectId();
const ids = { owner: oid(), admin: oid(), teacher: oid() };
const PASSWORD_HASH = "$2b$10$abcdefghijklmnopqrstuuJ9mJ0uZr1m3Qw8yKq2vV5xW7zA1bC3d";
let db;

const users = () => db.db.collection("users");
const restore = async (model, documents, user = { auth: "admin", academyId: HOME }) => {
  const res = httpMocks.createResponse();
  // 화면은 JSON으로 보내므로 ObjectId·Date가 글자로 온다
  const body = JSON.parse(JSON.stringify({ model, documents }));
  await restoreBackup(httpMocks.createRequest({ user, params: { academyId: HOME }, body }), res);
  return { status: res._getStatusCode(), body: res._getData() };
};
const backupOf = async (Model) => JSON.parse(JSON.stringify(await Model(HOME).find({})));
const leftovers = async () => (await db.db.listCollections({ name: /_restore_/ }).toArray()).map(({ name }) => name);

beforeAll(async () => {
  db = await startEvalMongo();
  await Promise.all([User, Season, Enrollment, Archive].map((Model) => Model(HOME).init()));
});
afterAll(stopEvalMongo);

beforeEach(async () => {
  await Promise.all([User, Season, Enrollment, Archive].map((Model) => Model(HOME).deleteMany({})));
  await users().insertMany([
    { _id: ids.owner, userId: "owner01", userName: "소유자", auth: "owner", academyId: HOME, password: PASSWORD_HASH, email: "owner@a.co" },
    { _id: ids.admin, userId: "admin01", userName: "관리자", auth: "admin", academyId: HOME, password: PASSWORD_HASH, authVersion: 3 },
    { _id: ids.teacher, userId: "teacher01", userName: "김교사", auth: "member", academyId: HOME, password: PASSWORD_HASH },
  ]);
});
afterEach(async () => expect(await leftovers()).toEqual([]));

describe("users", () => {
  test.each([
    ["글자", "owner"],
    ["바꿔 읽히는 객체", { _id: "owner" }],
  ])("소유자가 아닌 계정을 소유자로 적으면(%s) 거절하고 그대로 둔다", async (_label, auth) => {
    const before = await users().find().sort("_id").toArray();
    const file = await backupOf(User);
    file.find(({ userId }) => userId === "admin01").auth = auth;
    const { status, body } = await restore("users", file);
    expect(status).toBe(400);
    expect(body.code).toBe("BACKUP_OWNER_ACCOUNT");
    expect(await users().find().sort("_id").toArray()).toEqual(before);
  });

  test("소유자 계정은 파일로 바꾸거나 지울 수 없다", async () => {
    const before = await users().findOne({ _id: ids.owner });
    const file = await backupOf(User);
    Object.assign(file.find(({ auth }) => auth === "owner"), { email: "other@a.co", auth: "member" });
    expect((await restore("users", file)).status).toBe(200);
    expect(await users().findOne({ _id: ids.owner })).toEqual(before);

    const others = file.filter(({ userId }) => userId !== "owner01");
    expect((await restore("users", others)).status).toBe(200);
    expect(await users().findOne({ _id: ids.owner })).toEqual(before);
  });

  test("소유자의 아이디를 쓰는 다른 계정은 거절한다", async () => {
    const { status, body } = await restore("users", [{ _id: oid(), userId: "owner01", userName: "다른이" }]);
    expect(status).toBe(400);
    expect(body.code).toBe("BACKUP_ROW_DUPLICATED");
    expect(await users().countDocuments()).toBe(3);
  });

  test("되돌린 뒤에도 비밀번호와 authVersion은 지금 값이다", async () => {
    const file = await backupOf(User);
    Object.assign(file.find(({ userId }) => userId === "admin01"), { userName: "옛이름", authVersion: 0, password: "plain!pass1" });
    expect(await restore("users", file)).toEqual({ status: 200, body: { withoutPassword: 0 } });
    expect(await users().findOne({ _id: ids.admin })).toMatchObject({ userName: "옛이름", authVersion: 3, password: PASSWORD_HASH });
    expect(await users().countDocuments({ password: PASSWORD_HASH })).toBe(3);
  });

  test("지금 없는 계정은 비밀번호 없이 되살리고 수를 알린다", async () => {
    const file = await backupOf(User);
    file.push({ _id: oid(), userId: "gone0001", userName: "떠난이", password: "plain!pass1", academyId: "elsewhere" });
    expect(await restore("users", file)).toEqual({ status: 200, body: { withoutPassword: 1 } });
    const back = await users().findOne({ userId: "gone0001" });
    expect(back.password).toBeUndefined();
    expect(back.academyId).toBe(HOME);
  });

  test("빈 파일은 거절한다", async () => {
    expect((await restore("users", [])).body.code).toBe("BACKUP_EMPTY");
    expect(await users().countDocuments()).toBe(3);
  });
});

describe("실패하면 기존 데이터가 남는다", () => {
  test("형식이 틀린 항목은 파일에서의 순서를 알린다", async () => {
    const file = await backupOf(User);
    file.push({ _id: oid(), userId: "!", userName: "틀린이" });
    const { status, body } = await restore("users", file);
    expect(status).toBe(400);
    expect(body).toMatchObject({ code: "BACKUP_ROW_INVALID", params: { n: 4 } });
    expect(await users().countDocuments()).toBe(3);
  });

  test.each([[null], ["글"], [[]]])("객체가 아닌 항목(%p)", async (row) => {
    expect((await restore("users", [row])).body).toMatchObject({ code: "BACKUP_ROW_INVALID", params: { n: 1 } });
    expect(await users().countDocuments()).toBe(3);
  });

  test("다른 종류의 파일은 거절한다", async () => {
    const { status, body } = await restore("enrollments", await backupOf(User));
    expect(status).toBe(400);
    expect(body.code).toBe("BACKUP_OTHER_KIND");
  });

  test("암호화 모델도 하나가 틀리면 그대로다", async () => {
    const row = () => ({ syllabus: oid(), student: oid(), evaluation: { 점수: "상" } });
    await Enrollment(HOME).create(row());
    const { body } = await restore("enrollments", [row(), { evaluation: {} }]);
    expect(body).toMatchObject({ code: "BACKUP_ROW_INVALID", params: { n: 2 } });
    expect((await Enrollment(HOME).find({}))[0].evaluation).toEqual({ 점수: "상" });
  });

  test("DB 오류는 500이고 그대로다", async () => {
    const spy = jest.spyOn(mongoose.mongo.Collection.prototype, "rename").mockRejectedValueOnce(new Error("down"));
    expect((await restore("users", await backupOf(User))).status).toBe(500);
    spy.mockRestore();
    expect(await users().countDocuments()).toBe(3);
  });
});

test("암호화 모델은 복구한 뒤에도 풀리고, DB에는 암호문만 있다", async () => {
  const [enrollment, archive] = [
    { syllabus: oid(), student: oid(), evaluation: { 점수: "상" } },
    { user: oid(), school: oid(), data: { "인적 사항": { 이름: "가" } } },
  ];
  await Enrollment(HOME).create(enrollment);
  await Archive(HOME).create(archive);
  for (const [title, Model] of [["enrollments", Enrollment], ["archives", Archive]]) {
    const file = await backupOf(Model);
    await Model(HOME).deleteMany({});
    expect((await restore(title, file)).status).toBe(200);
  }
  const [saved] = await Enrollment(HOME).find({});
  expect(saved.evaluation).toEqual(enrollment.evaluation);
  expect(saved.hasEvaluation).toBe(true);
  expect((await Archive(HOME).find({}))[0].data).toEqual(archive.data);
  expect(await db.db.collection("enrollments").findOne({})).not.toHaveProperty("evaluation");
});

test("인덱스가 남고, 묶음보다 많은 항목도 그대로 바꾼다", async () => {
  const indexes = async (name) => (await db.db.collection(name).indexes()).map(({ key, unique }) => ({ key, unique }));
  const before = [await indexes("users"), await indexes("enrollments")];
  await restore("users", await backupOf(User));
  const many = Array.from({ length: 1203 }, () => ({ syllabus: oid(), student: oid() }));
  expect((await restore("enrollments", many)).status).toBe(200);
  expect(await Enrollment(HOME).countDocuments()).toBe(1203);
  expect([await indexes("users"), await indexes("enrollments")]).toEqual(before);
  expect((await restore("enrollments", [])).body.code).toBe("BACKUP_EMPTY");
  expect(await Enrollment(HOME).countDocuments()).toBe(1203);
});
