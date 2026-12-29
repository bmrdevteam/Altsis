/**
 * 학생 기록 변경 이력을 실제 DB(암호화된 기록)로 본다. 메모리 DB에서만 돈다(alter/eval/mongo.js).
 */
import mongoose from "mongoose";
import httpMocks from "node-mocks-http";
import { startEvalMongo, stopEvalMongo, EVAL_ACADEMY } from "../../src/alter/eval/mongo.js";
import { Archive, ArchiveHistory, Registration, School } from "../../src/models/index.js";
import { updateByRegistration } from "../../src/controllers/archives.js";
import { findHistory } from "../../src/controllers/archiveHistories.js";
import { archiveHistoryEntries } from "../../src/services/archiveHistory.js";
import { purgeArchiveForm } from "../../src/services/archiveFormPurge.js";

jest.mock("../../src/services/archiveBulkLock.js", () => ({
  ...jest.requireActual("../../src/services/archiveBulkLock.js"),
  readArchiveBulkLock: async () => null,
}));

const oid = () => new mongoose.Types.ObjectId();
const FORM = {
  label: "봉사",
  dataType: "array",
  authManager: "viewAndEdit",
  authTeacher: "viewAndEditMyStudents",
  authStudent: "viewAndEdit",
  fields: [{ label: "내용", type: "input", maxBytes: 30 }, { label: "시간", type: "input-number" }],
};

let school;
let season;
let admin;
beforeAll(startEvalMongo);
afterAll(stopEvalMongo);
beforeEach(async () => {
  [school, season] = [oid(), oid()];
  admin = { _id: oid(), academyId: EVAL_ACADEMY, auth: "admin", userName: "김관리", schools: [] };
  await School(EVAL_ACADEMY).create({ _id: school, schoolId: `s${String(school).slice(-10)}`, schoolName: "이력학교", formArchive: [FORM] });
});

const call = async (handler, user, req) => {
  const res = httpMocks.createResponse();
  await handler({ user, body: {}, params: {}, query: {}, ...req }, res);
  return { status: res._getStatusCode(), body: res._getData() };
};
const student = async (teacher = oid()) => {
  const user = oid();
  const [reg] = await Registration(EVAL_ACADEMY).insertMany([{ school, season, user, role: "student", userId: String(user), userName: "학생", teacher }]);
  const archive = await Archive(EVAL_ACADEMY).create({ school, user, userName: "학생", data: { 봉사: [{ 내용: "처음", 시간: "1" }] } });
  return { user, reg: String(reg._id), archive };
};
const save = (who, one, body) =>
  call(updateByRegistration, who, { params: { _id: String(one.archive._id) }, body: { label: "봉사", registration: one.reg, ...body } });
const read = (who, list, extra = {}) => call(findHistory, who, { body: { registrations: list.map((one) => one.reg), label: "봉사", ...extra } });
const add = (rowId, 내용) => ({ changes: { added: [{ rowId, values: { 내용 } }] } });

test("고친 칸·더한 줄·지운 줄이 고친 사람과 함께 새것부터 남는다", async () => {
  const one = await student();
  const rowId = (await save(admin, one, add("row-new-01", "둘째"))).body.archive.data.봉사[0]._rowId;
  await save(admin, one, { changes: { edited: [{ rowId, base: { 내용: "처음" }, values: { 내용: "고침" } }] }, via: "excel" });
  await save(admin, one, { changes: { removed: [{ rowId: "row-new-01", base: { 내용: "둘째" } }] }, via: "이상한 값" });
  const { status, body } = await read(admin, [one]);
  expect(status).toBe(200);
  expect(body.more).toBe(false);
  expect(body.history.map((doc) => [doc.byName, doc.via, doc.entries])).toEqual([
    ["김관리", "", [{ kind: "remove", rowId: "row-new-01", values: { 내용: "둘째" } }]],
    ["김관리", "excel", [{ kind: "edit", rowId, field: "내용", before: "처음", after: "고침" }]],
    ["김관리", "", [{ kind: "add", rowId: "row-new-01", values: { 내용: "둘째" } }]],
  ]);
  const onlyRow = await read(admin, [one], { rowId });
  expect(onlyRow.body.history).toHaveLength(1);
  const older = await read(admin, [one], { before: body.history[1].createdAt.toISOString() });
  expect(older.body.history).toHaveLength(1);
});

test("바뀐 것이 없거나 저장하지 못했으면 남기지 않는다", async () => {
  const one = await student();
  expect((await save(admin, one, add("row-long-01", "서른 바이트를 넘는 긴 글입니다"))).body).toMatchObject({ message: "ARCHIVE_TEXT_TOO_LONG", field: "내용", maxBytes: 30 });
  await save(admin, one, { data: [{ 내용: "처음", 시간: 1 }] });
  expect((await read(admin, [one])).body.history).toEqual([]);
});

test("DB에는 글이 암호화되어 있다", async () => {
  const one = await student();
  await save(admin, one, add("row-new-01", "비밀 글"));
  const raw = await ArchiveHistory(EVAL_ACADEMY).collection.findOne({ archive: one.archive._id });
  expect(raw.entries).toBeUndefined();
  expect(raw._ct).toBeTruthy();
});

test("고칠 수 있는 학생의 이력만 보인다. 학생 본인에게는 보이지 않는다", async () => {
  const teacher = { _id: oid(), academyId: EVAL_ACADEMY, auth: "member", userName: "이담임", schools: [] };
  const [mine, others] = [await student(teacher._id), await student()];
  await save(admin, mine, add("row-new-01", "내 반"));
  await save(admin, others, add("row-new-02", "다른 반"));
  const seen = (await read(teacher, [mine, others])).body.history;
  expect(seen.map((doc) => String(doc.archive))).toEqual([String(mine.archive._id)]);
  const self = { _id: mine.user, academyId: EVAL_ACADEMY, auth: "member", schools: [] };
  expect((await read(self, [mine])).body.history).toEqual([]);
});

test("요청 모양이 다르면 400, 없는 항목이면 404", async () => {
  const one = await student();
  expect((await call(findHistory, admin, { body: { registrations: "x", label: "봉사" } })).status).toBe(400);
  expect((await call(findHistory, admin, { body: { registrations: [{ $ne: null }], label: "봉사" } })).status).toBe(400);
  expect((await call(findHistory, admin, { body: { registrations: [one.reg] } })).status).toBe(400);
  expect((await read(admin, [one], { before: "어제" })).status).toBe(400);
  expect((await read(admin, [one], { label: "없음" })).status).toBe(404);
});

test("기록 양식을 완전히 지우면 이력도 지운다", async () => {
  const one = await student();
  await save(admin, one, add("row-new-01", "둘째"));
  await School(EVAL_ACADEMY).updateOne({ _id: school }, { $set: { formArchive: [], deletedFormArchive: [{ ...FORM, deletedAt: new Date() }] } });
  await purgeArchiveForm({ academyId: EVAL_ACADEMY, schoolId: school, label: "봉사" });
  expect(await ArchiveHistory(EVAL_ACADEMY).countDocuments({ school })).toBe(0);
});

test("한 줄 기록은 칸으로 견주고, 파일은 서명 주소만 바뀌면 고친 것이 아니다", () => {
  const item = { dataType: "object" };
  const file = { key: "a", originalName: "a.pdf", preSignedUrl: "1" };
  expect(archiveHistoryEntries(item, { 글: "전", 파일: file }, { 글: "후", 파일: { ...file, preSignedUrl: "2" } })).toEqual([
    { kind: "edit", field: "글", before: "전", after: "후" },
  ]);
  expect(archiveHistoryEntries(item, undefined, { 글: "" })).toEqual([]);
});
