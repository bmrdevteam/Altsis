/**
 * 기록 파일은 자기 학원의 기록 파일 경로({academyId}/archive/...)에 있는 것만 저장하고 연다(#2783).
 * 전에 저장된 다른 키는 바꾸지 않는다: 그대로 둔 채 다른 칸은 고칠 수 있고, 링크만 내주지 않는다.
 */
import mongoose from "mongoose";
import httpMocks from "node-mocks-http";
import { signArchive } from "../../src/controllers/files.js";
import { updateByRegistration } from "../../src/controllers/archives.js";

var mockState = {};
var mockSigned = [];

jest.mock("../../src/_s3/fileBucket.js", () => ({
  fileS3: {},
  fileBucket: "test-bucket",
  signUrl: (key) => {
    mockSigned.push(key);
    return { preSignedUrl: `signed:${key}`, expiryDate: new Date(0) };
  },
  signUrlForView: (key) => `view:${key}`,
}));
jest.mock("../../src/_s3/archiveMulter.js", () => ({ archiveMulter: {} }));
jest.mock("../../src/_s3/formMulter.js", () => ({ formMulter: {}, isFormFileKey: () => false }));
jest.mock("../../src/services/archiveBulkLock.js", () => ({
  readArchiveBulkLock: async () => null,
  ArchiveBulkLockError: class extends Error {},
}));
const mockArchive = () => ({ findById: async () => mockState.archive });
const mockSchool = () => ({
  findById: () => ({
    lean: async () => mockState.school,
    then: (resolve, reject) => Promise.resolve(mockState.school).then(resolve, reject),
  }),
});
jest.mock("../../src/models/Archive.js", () => ({ Archive: () => mockArchive() }));
jest.mock("../../src/models/School.js", () => ({ School: () => mockSchool() }));
jest.mock("../../src/models/Registration.js", () => ({ Registration: () => ({}) }));
jest.mock("../../src/models/index.js", () => ({
  Archive: () => mockArchive(),
  School: () => mockSchool(),
  Registration: () => ({}),
}));

const oid = () => new mongoose.Types.ObjectId();
const OWN = "acad/archive/1_own.png";
const OLD_FOREIGN = "other/archive/1_old.png";
const FOREIGN = ["other/archive/1_x.png", "acad/backup/2026/archives.json", "acad/archive/../backup/x.json", "acad/archive"];
const user = { _id: oid(), academyId: "acad", auth: "admin", schools: [] };
const fields = ["이름", "사진"].map((label) => ({ label }));

const seed = (dataType, value) => {
  mockSigned.length = 0;
  mockState = {
    school: { _id: oid(), formArchive: [{ label: "기록", dataType, fields, authManager: "viewAndEdit" }] },
    archive: { _id: oid(), school: oid(), user: oid(), data: { 기록: value }, save: async () => undefined },
  };
};
const call = async (handler, req) => {
  const res = httpMocks.createResponse();
  await handler({ user, params: {}, query: {}, body: {}, ...req }, res);
  return { status: res._getStatusCode(), body: res._getData() };
};
const put = (body) =>
  call(updateByRegistration, { params: { _id: String(oid()) }, body: { label: "기록", registration: String(oid()), ...body } });
const sign = (key) => call(signArchive, { query: { key, archive: "a", label: "기록", fieldLabel: "사진", fileName: "a.png" } });
const photo = (key) => ({ key, originalName: "a.png" });

describe("서명", () => {
  test("자기 학원의 기록 파일은 연다", async () => {
    seed("object", { 사진: photo(OWN) });
    expect(await sign(OWN)).toMatchObject({ status: 200, body: { preSignedUrl: `signed:${OWN}` } });
  });

  test.each([...FOREIGN, [[OWN]]])("기록에 저장돼 있어도 자기 학원의 기록 파일이 아니면 400(%s)", async (key) => {
    seed("object", { 사진: photo(key) });
    expect((await sign(key)).status).toBe(400);
    expect(mockSigned).toEqual([]);
  });
});

describe("저장", () => {
  test.each(FOREIGN)("다른 곳의 파일 키는 어느 저장 모양으로도 받지 않는다(%s)", async (key) => {
    const refused = { status: 400, body: { message: "FIELD_INVALID(사진)" } };
    seed("object", { 이름: "가" });
    const before = mockState.archive.data;
    const results = [
      await put({ changes: { edited: [{ base: {}, values: { 사진: photo(key) } }] } }),
      await put({ data: { 이름: "가", 사진: photo(key) } }),
    ];
    seed("array", []);
    results.push(
      await put({ changes: { added: [{ rowId: "row-0000001", values: { 사진: photo(key) } }] } }),
      await put({ data: [{ 사진: photo(key) }] })
    );
    for (const one of results) expect(one.status).toBe(refused.status);
    expect(new Set(results.map((one) => one.body.message)).size).toBe(1);
    expect(before).toEqual({ 기록: { 이름: "가" } });
    expect(mockState.archive.data).toEqual({ 기록: [] });
  });

  test("자기 학원의 파일과 빈 파일 칸은 저장된다", async () => {
    seed("object", {});
    expect((await put({ changes: { edited: [{ base: {}, values: { 이름: "가", 사진: photo(OWN) } }] } })).status).toBe(200);
    expect(mockState.archive.data.기록).toEqual({ 이름: "가", 사진: photo(OWN) });
    expect((await put({ changes: { edited: [{ base: { 사진: photo(OWN) }, values: { 사진: null } }] } })).status).toBe(200);
    expect((await put({ data: { 이름: "나", 사진: {} } })).status).toBe(200);
  });

  test("이미 저장돼 있던 다른 키는 그대로 두고 다른 칸을 고칠 수 있다", async () => {
    seed("array", [{ 이름: "가", 사진: photo(OLD_FOREIGN) }]);
    expect((await put({ data: [{ 이름: "나", 사진: photo(OLD_FOREIGN) }] })).status).toBe(200);
    expect(mockState.archive.data.기록[0]).toMatchObject({ 이름: "나", 사진: photo(OLD_FOREIGN) });
    expect((await sign(OLD_FOREIGN)).status).toBe(400);
  });
});
