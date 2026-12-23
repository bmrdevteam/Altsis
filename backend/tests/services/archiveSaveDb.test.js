/**
 * 학생 기록 저장(PUT /archives/:_id)과 기록 양식 완전 삭제를 실제 DB(암호화된 기록)로 본다.
 * 메모리 DB에서만 돈다(alter/eval/mongo.js).
 */
import mongoose from "mongoose";
import httpMocks from "node-mocks-http";
import { startEvalMongo, stopEvalMongo, EVAL_ACADEMY } from "../../src/alter/eval/mongo.js";
import { Archive, School } from "../../src/models/index.js";
import * as archives from "../../src/controllers/archives.js";
import * as schools from "../../src/controllers/schools.js";
import { withoutRowIds } from "../../src/services/archiveMerge.js";
import { changeArchive } from "../../src/services/archiveStore.js";
import { countLeftoverLabels, purgeArchiveForm } from "../../src/services/archiveFormPurge.js";

jest.mock("../../src/services/archiveBulkLock.js", () => ({
  ...jest.requireActual("../../src/services/archiveBulkLock.js"),
  readArchiveBulkLock: async () => null,
}));

const oid = () => new mongoose.Types.ObjectId();
const field = (label) => ({ label, type: "input" });
const form = (label, dataType, labels) => ({ label, dataType, fields: labels.map(field), authManager: "viewAndEdit" });
const FORMS = [form("종합의견", "object", ["1학기", "2학기"]), form("진로", "object", ["희망"]), form("봉사", "array", ["날짜", "내용"])];
const registration = String(oid());

let schoolId;
let user;
beforeAll(startEvalMongo);
afterAll(stopEvalMongo);
beforeEach(async () => {
  schoolId = oid();
  user = { _id: oid(), academyId: EVAL_ACADEMY, auth: "admin", schools: [] };
  await School(EVAL_ACADEMY).create({ _id: schoolId, schoolId: `s${String(schoolId).slice(-10)}`, schoolName: "기록학교", formArchive: FORMS });
});

const addArchive = (data, school = schoolId) =>
  Archive(EVAL_ACADEMY).create({ school, user: oid(), userName: "학생", data });
const dataOf = async (archive) => (await Archive(EVAL_ACADEMY).findById(archive._id)).data;
const call = async (handler, req) => {
  const res = httpMocks.createResponse();
  await handler({ user, body: {}, params: {}, query: {}, ...req }, res);
  return { status: res._getStatusCode(), body: res._getData() };
};
const put = (archive, label, body) =>
  call(archives.updateByRegistration, { params: { _id: String(archive._id) }, body: { label, registration, ...body } });
const cell = (name, base, value) => ({ changes: { edited: [{ base: { [name]: base }, values: { [name]: value } }] } });
const line = (rowId, 내용) => ({ changes: { added: [{ rowId, values: { 날짜: "3/1", 내용 } }] } });

test("동시에 서로 다른 항목·칸·줄을 저장해도 모두 남는다", async () => {
  const archive = await addArchive({ 종합의견: { "1학기": "", "2학기": "" }, 봉사: [{ 날짜: "2/1", 내용: "처음" }] });
  const results = await Promise.all([
    put(archive, "종합의견", cell("1학기", "", "김교사")),
    put(archive, "종합의견", cell("2학기", "", "이교사")),
    put(archive, "진로", cell("희망", null, "수의사")),
    put(archive, "봉사", line("row-kim-01", "김교사 줄")),
    put(archive, "봉사", line("row-lee-01", "이교사 줄")),
  ]);
  expect(results.map((one) => one.status)).toEqual([200, 200, 200, 200, 200]);
  const data = await dataOf(archive);
  expect(data.종합의견).toEqual({ "1학기": "김교사", "2학기": "이교사" });
  expect(data.진로).toEqual({ 희망: "수의사" });
  expect(withoutRowIds(data.봉사).map((one) => one.내용).sort()).toEqual(["김교사 줄", "이교사 줄", "처음"]);
});

test("같은 칸이 겹치면 409와 두 값을 돌려주고 먼저 저장한 글을 지키며, 고른 뒤 다시 보내면 저장된다", async () => {
  const archive = await addArchive({ 종합의견: { "1학기": "처음" } });
  expect((await put(archive, "종합의견", cell("1학기", "처음", "김교사"))).status).toBe(200);
  const clash = await put(archive, "종합의견", cell("1학기", "처음", "이교사"));
  expect(clash.status).toBe(409);
  expect(clash.body).toMatchObject({ message: "ARCHIVE_CONFLICT", conflicts: [{ field: "1학기", mine: "이교사", theirs: "김교사" }] });
  expect((await dataOf(archive)).종합의견).toEqual({ "1학기": "김교사" });
  expect((await put(archive, "종합의견", cell("1학기", "김교사", "이교사"))).status).toBe(200);
  expect((await dataOf(archive)).종합의견).toEqual({ "1학기": "이교사" });
});

test("조회가 준 줄 번호로, 번호가 없던 옛 줄을 여러 번 고칠 수 있다", async () => {
  const archive = await addArchive({ 봉사: [{ 날짜: "2/1", 내용: "처음" }, { 날짜: "2/2", 내용: "둘째" }] });
  const first = await put(archive, "봉사", line("row-kim-01", "더한 줄"));
  const [one, two] = first.body.archive.data.봉사;
  const edit = (rowId, before, after) => ({ changes: { edited: [{ rowId, base: { 내용: before }, values: { 내용: after } }] } });
  await put(archive, "봉사", edit(two._rowId, "둘째", "둘째 고침"));
  await put(archive, "봉사", { changes: { removed: [{ rowId: one._rowId, base: { 내용: "처음" } }] } });
  await put(archive, "봉사", edit(two._rowId, "둘째 고침", "둘째 또 고침"));
  expect(withoutRowIds((await dataOf(archive)).봉사).map((row) => row.내용)).toEqual(["둘째 또 고침", "더한 줄"]);
});

test("항목 전체를 보내는 옛 탭이 저장해도 다른 항목은 덮지 않는다", async () => {
  const archive = await addArchive({});
  await Promise.all([put(archive, "종합의견", { data: { "1학기": "옛 탭" } }), put(archive, "진로", cell("희망", null, "수의사"))]);
  expect(await dataOf(archive)).toMatchObject({ 종합의견: { "1학기": "옛 탭" }, 진로: { 희망: "수의사" } });
});

describe("기록 양식 완전 삭제", () => {
  const trash = (label) =>
    School(EVAL_ACADEMY).updateOne(
      { _id: schoolId },
      { $pull: { formArchive: { label } }, $push: { deletedFormArchive: { ...FORMS.find((one) => one.label === label), deletedAt: new Date() } } }
    );
  const remove = (label) =>
    call(schools.removeFormArchive, { params: { _id: String(schoolId), label: encodeURIComponent(label) } });
  const trashOf = async () => (await School(EVAL_ACADEMY).findById(schoolId)).deletedFormArchive.map((one) => one.label);

  test("그 학교 모든 학생의 그 항목만 실제로 지우고 휴지통에서 뺀다", async () => {
    const list = await Promise.all(Array.from({ length: 23 }, (_, i) => addArchive({ 봉사: [{ 내용: `줄${i}` }], 진로: { 희망: `꿈${i}` } })));
    const without = await addArchive({ 진로: { 희망: "그대로" } });
    const elsewhere = await addArchive({ 봉사: [{ 내용: "다른 학교" }] }, oid());
    await trash("봉사");
    const { status, body } = await remove("봉사");
    expect(status).toBe(200);
    expect(body.deletedFormArchive).toHaveLength(0);
    for (const [i, archive] of list.entries()) expect(await dataOf(archive)).toEqual({ 진로: { 희망: `꿈${i}` } });
    expect(await dataOf(without)).toEqual({ 진로: { 희망: "그대로" } });
    expect(await dataOf(elsewhere)).toEqual({ 봉사: [{ 내용: "다른 학교" }] });
    expect(await trashOf()).toEqual([]);
  });

  test("지우는 동안 교사가 저장한 다른 항목의 글이 남는다", async () => {
    const list = await Promise.all(Array.from({ length: 12 }, () => addArchive({ 봉사: [{ 내용: "줄" }], 종합의견: { "1학기": "" } })));
    await trash("봉사");
    const [purged, ...saved] = await Promise.all([remove("봉사"), ...list.map((archive) => put(archive, "종합의견", cell("1학기", "", "교사 글")))]);
    expect([purged, ...saved].every((one) => one.status === 200)).toBe(true);
    for (const archive of list) expect(await dataOf(archive)).toEqual({ 종합의견: { "1학기": "교사 글" } });
  });

  test("중간에 실패하면 휴지통에 남고 복원은 막히며, 다시 누르면 끝까지 지운다", async () => {
    const archive = await addArchive({ 봉사: [{ 내용: "줄" }] });
    await trash("봉사");
    const save = jest.spyOn(mongoose.Model.prototype, "save").mockRejectedValue(new Error("DB 끊김"));
    expect((await remove("봉사")).status).toBe(500);
    save.mockRestore();
    expect(await trashOf()).toEqual(["봉사"]);
    const restored = await call(schools.restoreFormArchive, { params: { _id: String(schoolId), label: encodeURIComponent("봉사") } });
    expect(restored).toMatchObject({ status: 409, body: { message: "FORM_ARCHIVE_PURGING" } });
    expect((await remove("봉사")).status).toBe(200);
    expect(await dataOf(archive)).toEqual({});
    expect(await trashOf()).toEqual([]);
  });

  test("휴지통에 없는 양식은 404이고 학생 값을 건드리지 않는다", async () => {
    const archive = await addArchive({ 봉사: [{ 내용: "줄" }] });
    expect((await remove("봉사")).status).toBe(404);
    expect(await purgeArchiveForm({ academyId: EVAL_ACADEMY, schoolId, label: "봉사" })).toBeNull();
    expect(await dataOf(archive)).toEqual({ 봉사: [{ 내용: "줄" }] });
  });
});

test("양식에도 휴지통에도 없는 이름으로 남은 값만 센다", async () => {
  await addArchive({ "지운 양식": { 칸: "값" }, 진로: { 희망: "꿈" } });
  await addArchive({ "지운 양식": { 칸: "값" }, 봉사: [] });
  const school = { formArchive: [{ label: "진로" }], deletedFormArchive: [{ label: "봉사" }] };
  const counts = await countLeftoverLabels(Archive(EVAL_ACADEMY).find({ school: schoolId }).cursor(), school);
  expect([...counts]).toEqual([["지운 양식", 2]]);
});

test("다른 저장과 겹치면 최신 문서를 다시 읽고 고침을 다시 얹는다", async () => {
  const archive = await addArchive({ 진로: { 희망: "처음" } });
  let calls = 0;
  const stale = await Archive(EVAL_ACADEMY).findById(archive._id);
  await changeArchive(EVAL_ACADEMY, archive._id, (data) => ({ ...data, 종합의견: { "1학기": "먼저" } }));
  await changeArchive(EVAL_ACADEMY, archive._id, (data) => { calls += 1; return { ...data, 진로: { 희망: "나중" } }; }, { first: stale });
  expect(calls).toBe(2);
  expect(await dataOf(archive)).toEqual({ 종합의견: { "1학기": "먼저" }, 진로: { 희망: "나중" } });
});
