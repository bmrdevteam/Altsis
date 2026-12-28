/** 웹앱 파일: 방문자끼리 서로의 파일을 열 수 없고, 한도는 받기 전에 보며, 지운 파일은 저장소에서도 지운다. */
var mockState = {};

const mockSame = (doc, query) =>
  Object.entries(query).every(([key, value]) => {
    if (value && typeof value === "object" && "$ne" in value) return (doc[key] ?? null) !== value.$ne;
    if (value === null) return (doc[key] ?? null) === null;
    return String(doc[key]) === String(value);
  });

function mockModel(name) {
  const rows = () => (mockState[name] ||= []);
  return () => ({
    findOne: async (query) => rows().find((doc) => mockSame(doc, query)) || null,
    findById: async (id) => rows().find((doc) => String(doc._id) === String(id)) || null,
    countDocuments: async (query) => rows().filter((doc) => mockSame(doc, query)).length,
    find: (query) => {
      const found = rows().filter((doc) => mockSame(doc, query));
      const chain = {};
      for (const step of ["select", "sort", "skip", "limit"]) chain[step] = () => chain;
      chain.lean = async () => found;
      chain.then = (resolve) => resolve(found);
      return chain;
    },
    create: async (data) => {
      const doc = { _id: `${name}-${rows().length + 1}`, isActive: true, ...data, save: async () => doc };
      rows().push(doc);
      return doc;
    },
    updateMany: async (query, update) => rows().filter((doc) => mockSame(doc, query)).forEach((doc) => Object.assign(doc, update)),
  });
}

jest.mock("../../src/models/AltForm.js", () => ({ AltForm: mockModel("AltForm") }));
jest.mock("../../src/models/AltSheet.js", () => ({ AltSheet: mockModel("AltSheet") }));
jest.mock("../../src/models/AltApp.js", () => ({ AltApp: mockModel("AltApp") }));
jest.mock("../../src/models/AltAppCollection.js", () => ({ AltAppCollection: mockModel("AltAppCollection") }));
jest.mock("../../src/models/AltAppRecord.js", () => ({ AltAppRecord: mockModel("AltAppRecord") }));
jest.mock("../../src/models/AltAppAsset.js", () => ({ AltAppAsset: mockModel("AltAppAsset") }));
jest.mock("../../src/models/AltAppPublicLink.js", () => ({ AltAppPublicLink: mockModel("AltAppPublicLink") }));
jest.mock("../../src/models/AltAppAudit.js", () => ({ AltAppAudit: mockModel("AltAppAudit") }));
jest.mock("../../src/models/Board.js", () => ({ Board: mockModel("Board") }));
jest.mock("../../src/_s3/fileBucket.js", () => ({ signUrlForView: (key) => `https://files.test/${key}` }));
jest.mock("../../src/_s3/driveFiles.js", () => ({
  deleteDriveFiles: async (keys) => {
    if (mockState.s3Down) throw new Error("s3 down");
    mockState.deleted.push(...keys);
  },
}));
jest.mock("../../src/services/academyStorage.js", () => ({
  incrementStorageUsage: async (academyId, bytes) => mockState.storage.push([academyId, bytes]),
}));
jest.mock("../../src/services/boards.js", () => ({
  resolveAltBoardRole: (_board, user) => (user._id === "teacher" ? "admin" : "respondent"),
}));
jest.mock("../../src/services/altAppRealtime.js", () => ({
  dropAppSubscribers: async () => {},
  dropPublicSubscribers: () => {},
  publishAppChange: () => {},
}));
jest.mock("../../src/services/altFormRemoval.js", () => ({ removeAltForm: async () => {} }));
jest.mock("../../src/controllers/altAppUploadSteps.js", () => ({
  uploadSingle: () => {},
  commitStorage: () => () => {},
  deleteUploadedObject: async () => {},
}));
jest.mock("../../src/services/accountAccess.js", () => ({ isAcademyOpen: async () => !mockState.academyClosed }));
jest.mock("../../src/_database/mongodb/index.js", () => ({ conn: {}, hasAcademyConnection: (id) => id === "acad" }));
jest.mock("../../src/services/creatorLocale.js", () => ({ defaultNameFor: async () => "앱", localeOfUser: async () => "ko" }));
jest.mock("../../src/utils/schoolManager.js", () => ({ isSchoolManager: () => false }));
jest.mock("../../src/log/logger.js", () => ({ logger: { error: () => {}, warn: () => {}, info: () => {} } }));

import crypto from "crypto";
import { publicUpload } from "../../src/controllers/altApps.js";
import { LIMITS } from "../../src/services/altAppPolicy.js";
import { createRecord, purgeAppByForm, queryRecords, resolvePublicLink, updateRecord } from "../../src/services/altApps.js";
import { assertCanUpload, removeAsset, saveAsset, signedAssetUrl } from "../../src/services/altAppAssets.js";

const ACADEMY = "acad";
const FORM = "form1";
const SUBMIT = "a".repeat(64);
const READ = "b".repeat(64);
const visitorA = "1".repeat(32);
const visitorB = "2".repeat(32);
const teacher = { _id: "teacher" };
const student = { _id: "student" };
const classmate = { _id: "classmate" };
const hashOf = (secret) => crypto.createHash("sha256").update(secret).digest("hex");

const visit = async (secret, visitorKey) => {
  const resolved = await resolvePublicLink(`${ACADEMY}.${secret}`, { visitorKey, requireVisitor: true });
  return { user: null, context: resolved, linkMode: resolved.linkMode, publicSubject: resolved.publicSubject };
};
const member = (user) => ({ user, linkMode: null, publicSubject: "" });
const staffContext = { form: { _id: FORM, settings: {} }, app: { _id: "app1", status: "open", policyTemplate: "submission" }, board: { _id: "board1" }, isStaff: true };
const upload = (principal, name = "a.png", size = 10, meta) =>
  saveAsset(ACADEMY, FORM, principal, { originalname: name, mimetype: "image/png", size, key: `${ACADEMY}/apps/${FORM}/${name}` }, meta);
const insert = (principal, photo) => createRecord(ACADEMY, FORM, principal, { collection: "items", data: { photo } });
const fill = (count, size, uploader = null) => {
  for (let at = 0; at < count; at += 1) mockState.AltAppAsset.push({ _id: `f${at}`, app: "app1", isActive: true, uploader, size, key: `k${at}` });
};

beforeEach(() => {
  mockState = {
    deleted: [],
    storage: [],
    AltForm: [{ _id: FORM, kind: "app", board: "board1", creator: "teacher", isActive: true, isDraft: false, settings: {} }],
    Board: [{ _id: "board1", isActive: true }],
    AltApp: [{ _id: "app1", form: FORM, isActive: true, status: "open", policyTemplate: "submission", save: async () => {} }],
    AltAppCollection: [{ _id: "col1", app: "app1", name: "items", isActive: true, fields: [{ key: "photo", type: "file" }] }],
    AltAppPublicLink: [
      { _id: "l1", app: "app1", form: FORM, tokenHash: hashOf(SUBMIT), mode: "submit" },
      { _id: "l2", app: "app1", form: FORM, tokenHash: hashOf(READ), mode: "read" },
    ],
    AltAppAsset: [],
    AltAppRecord: [],
  };
});

describe("방문자의 파일", () => {
  test("올린 방문자는 열고, 다른 방문자는 열 수 없다", async () => {
    const asset = await upload(await visit(SUBMIT, visitorA));
    const opened = await signedAssetUrl(ACADEMY, FORM, await visit(SUBMIT, visitorA), asset._id);
    expect(opened.preSignedUrl).toContain(asset.key);
    await expect(signedAssetUrl(ACADEMY, FORM, await visit(SUBMIT, visitorB), asset._id)).rejects.toMatchObject({ status: 403 });
    await expect(signedAssetUrl(ACADEMY, FORM, await visit(READ, visitorB), asset._id)).rejects.toMatchObject({ status: 403 });
  });

  test("읽기 링크·응답·저장된 값 어디에도 방문자 키가 없다", async () => {
    const author = await visit(SUBMIT, visitorA);
    const asset = await upload(author);
    const created = await insert(author, asset._id);
    const listed = await queryRecords(ACADEMY, FORM, await visit(READ, visitorB), { collection: "items" });
    expect(listed.records).toHaveLength(1);
    expect(listed.records[0]).not.toHaveProperty("ownerKey");
    const everything = JSON.stringify([created, listed.records, mockState.AltAppRecord, mockState.AltAppAsset]);
    expect(everything).not.toContain(visitorA);
  });

  test("저장된 주체 값을 방문자 키로 보내도 그 방문자가 되지 않는다", async () => {
    const asset = await upload(await visit(SUBMIT, visitorA));
    const stored = asset.publicSubject.split(":").pop();
    await expect(signedAssetUrl(ACADEMY, FORM, await visit(SUBMIT, stored), asset._id)).rejects.toMatchObject({ status: 403 });
  });
});

describe("꺼진 학원", () => {
  test("읽기·제출 링크 모두 없는 주소와 같게 닫히고, 다시 켜면 같은 주소로 열린다", async () => {
    mockState.academyClosed = true;
    for (const secret of [SUBMIT, READ]) await expect(visit(secret, visitorA)).rejects.toMatchObject({ status: 404 });
    mockState.academyClosed = false;
    for (const secret of [SUBMIT, READ]) expect((await visit(secret, visitorA)).context.academyId).toBe(ACADEMY);
  });

  test("연결되지 않은 학원의 주소도 404다", async () => {
    await expect(resolvePublicLink(`nosuch.${READ}`)).rejects.toMatchObject({ status: 404 });
  });
});

describe("기록의 파일 칸", () => {
  test("방문자는 다른 방문자의 파일을 자기 기록에 넣을 수 없다", async () => {
    const asset = await upload(await visit(SUBMIT, visitorA));
    await expect(insert(await visit(SUBMIT, visitorB), asset._id)).rejects.toMatchObject({ status: 400 });
  });

  test("학생은 자기 파일과 앱 자료만 넣고, 저장된 값은 그대로 다시 보낼 수 있다", async () => {
    const theirs = await upload(member(classmate));
    const material = await upload({ ...member(teacher), context: staffContext }, "m.png", 10, { purpose: "asset" });
    const mine = await upload(member(student));
    await expect(insert(member(student), theirs._id)).rejects.toMatchObject({ status: 400 });
    expect((await insert(member(student), material._id)).data.photo).toBe(material._id);
    const record = await insert(member(student), mine._id);
    mine.isActive = false;
    Object.assign(mockState.AltAppRecord.at(-1), { markModified: () => {} });
    const again = await updateRecord(ACADEMY, FORM, member(student), record._id, { data: { photo: mine._id } });
    expect(again.data.photo).toBe(mine._id);
  });
});

/** 공개 올리기의 첫 단계. 다음(파일 받기)으로 넘어갔는지와 응답 코드를 돌려준다. */
const startPublicUpload = async (secret) => {
  const result = { received: false, status: 0 };
  const res = { status: (code) => ((result.status = code), res), send: () => res };
  const req = { params: { token: `${ACADEMY}.${secret}` }, get: () => visitorA, body: {} };
  await publicUpload[0](req, res, () => (result.received = true));
  return result;
};

describe("앱 한도", () => {
  test("공개 올리기는 올릴 수 있는 링크일 때만 파일을 받기 시작한다", async () => {
    expect(await startPublicUpload(SUBMIT)).toEqual({ received: true, status: 0 });
    expect(await startPublicUpload(READ)).toEqual({ received: false, status: 403 });
    fill(LIMITS.assetsPerApp, 1);
    expect(await startPublicUpload(SUBMIT)).toEqual({ received: false, status: 400 });
  });

  test("읽기 링크와 닫힌 앱은 파일을 받기 전에 막는다", async () => {
    await expect(assertCanUpload(ACADEMY, await visit(READ, visitorA))).rejects.toMatchObject({ status: 403 });
    mockState.AltApp[0].status = "closed";
    await expect(assertCanUpload(ACADEMY, await visit(SUBMIT, visitorA))).rejects.toMatchObject({ status: 403 });
  });

  test("방문자가 파일 수를 다 써도 학생은 올린다", async () => {
    fill(LIMITS.assetsPerApp, 1);
    await expect(assertCanUpload(ACADEMY, await visit(SUBMIT, visitorA))).rejects.toMatchObject({ status: 400 });
    await expect(upload(member(student))).resolves.toMatchObject({ isActive: true });
  });

  test("크기 합계를 넘는 파일은 저장하지 않는다", async () => {
    fill(1, LIMITS.appBytes - 5);
    const visitor = await visit(SUBMIT, visitorA);
    await expect(upload(visitor, "big.png", 6)).rejects.toMatchObject({ status: 400 });
    await expect(upload(visitor, "small.png", 5)).resolves.toMatchObject({ size: 5 });
  });
});

describe("지운 파일", () => {
  test("저장소에서 지우고 용량을 돌려준다", async () => {
    const asset = await upload(member(student), "a.png", 30);
    await removeAsset(ACADEMY, FORM, student, asset._id);
    expect(asset.isActive).toBe(false);
    expect(mockState.deleted).toEqual([asset.key]);
    expect(mockState.storage).toEqual([[ACADEMY, -30]]);
  });

  test("저장소가 실패하면 파일은 닫히고 용량은 그대로다", async () => {
    const asset = await upload(member(student));
    mockState.s3Down = true;
    await removeAsset(ACADEMY, FORM, student, asset._id);
    expect(asset.isActive).toBe(false);
    expect(mockState.storage).toEqual([]);
  });

  test("앱을 지우면 200개가 넘는 파일도 모두 지운다", async () => {
    fill(LIMITS.assetsPerApp + 50, 2);
    await purgeAppByForm(ACADEMY, FORM);
    expect(mockState.deleted).toHaveLength(LIMITS.assetsPerApp + 50);
    expect(mockState.storage).toEqual([[ACADEMY, -2 * (LIMITS.assetsPerApp + 50)]]);
  });
});
