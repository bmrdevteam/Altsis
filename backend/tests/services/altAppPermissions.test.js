/**
 * 웹앱 권한: 응답자는 앱 설계를 바꾸거나 앱·파일을 지울 수 없다.
 * 삭제는 활동 화면과 같은 한 길(removeAltForm)만 쓴다.
 */
var mockState = {};

function mockDoc(data) {
  return {
  ...data,
  saved: false,
  async save() {
    this.saved = true;
    return this;
  },
  markModified() {},
  };
}

function mockMatches(doc, query = {}) {
  return Object.entries(query).every(([key, value]) => {
    if (value && typeof value === "object" && !Array.isArray(value)) return true;
    return String(doc[key]) === String(value);
  });
}

function mockModel(name) {
  return () => {
  const rows = () => mockState[name] || [];
  return {
    findOne: async (query) => rows().find((doc) => mockMatches(doc, query)) || null,
    findById: async (id) => rows().find((doc) => String(doc._id) === String(id)) || null,
    find: (query) => {
      const found = rows().filter((doc) => mockMatches(doc, query));
      const chain = {
        sort: () => chain,
        limit: () => chain,
        lean: async () => found,
        then: (resolve) => resolve(found),
      };
      return chain;
    },
    countDocuments: async (query) => rows().filter((doc) => mockMatches(doc, query)).length,
    updateMany: async (query, update) => {
      (mockState.writes ||= []).push({ name, op: "updateMany", query, update });
      return { modifiedCount: 0 };
    },
    updateOne: async (query, update) => {
      (mockState.writes ||= []).push({ name, op: "updateOne", query, update });
      return { modifiedCount: 0 };
    },
    deleteMany: async (query) => {
      (mockState.writes ||= []).push({ name, op: "deleteMany", query });
      return { deletedCount: 0 };
    },
  };
  };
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
jest.mock("../../src/models/index.js", () => ({
  AltForm: mockModel("AltForm"),
  AltFormFavorite: mockModel("AltFormFavorite"),
  AltSheet: mockModel("AltSheet"),
  AltSheetRow: mockModel("AltSheetRow"),
  QuizAttempt: mockModel("QuizAttempt"),
  Board: mockModel("Board"),
  CalendarEvent: mockModel("CalendarEvent"),
}));
jest.mock("../../src/_s3/fileBucket.js", () => ({
  fileBucket: "bucket",
  fileS3: { deleteObjects: () => ({ promise: async () => ({}) }) },
  signUrlForView: () => "https://example.invalid/file",
}));
jest.mock("../../src/services/academyStorage.js", () => ({ incrementStorageUsage: async () => {} }));
jest.mock("../../src/services/altFormCalendar.js", () => ({
  syncFormCalendar: async () => {},
}));
jest.mock("../../src/services/altAppRealtime.js", () => ({
  dropAppSubscribers: async () => {},
  dropPublicSubscribers: () => {},
  publishAppChange: () => {},
}));
jest.mock("../../src/utils/schoolManager.js", () => ({
  isSchoolManager: () => false,
}));

import { listAssets, removeAsset } from "../../src/services/altAppAssets.js";
import {
  exportPackage,
  issuePublicLink,
  removeCollection,
  revokePublicLink,
  saveCollection,
  updateAppDefinition,
} from "../../src/services/altApps.js";
import { removeAltForm } from "../../src/services/altFormRemoval.js";

const ACADEMY = "acad";
const FORM_ID = "form1";
const teacher = { _id: "teacher", userId: "t", userName: "교사" };
const student = { _id: "student", userId: "s", userName: "학생" };
const other = { _id: "other", userId: "o", userName: "다른 학생" };

const objectIdLike = (value) => ({
  toString: () => value,
  equals: (another) => String(another) === value,
});

function seed({ isDraft = false, status = "open", kind = "app", policyTemplate = "submission" } = {}) {
  for (const key of Object.keys(mockState)) delete mockState[key];
  mockState.AltForm = [
    mockDoc({
      _id: FORM_ID,
      kind,
      board: "board1",
      creator: objectIdLike(teacher._id),
      isActive: true,
      isDraft,
      settings: {},
    }),
  ];
  mockState.Board = [
    {
      _id: "board1",
      creator: "teacher",
      isActive: true,
      // 학생은 보드 응답자다.
      members: [{ user: "student", role: "respondent" }],
    },
  ];
  mockState.AltApp = [
    mockDoc({ _id: "app1", form: FORM_ID, isActive: true, status, policyTemplate, htmlRevision: 0 }),
  ];
  mockState.AltAppCollection = [{ _id: "col1", app: "app1", name: "items", isActive: true }];
  mockState.AltAppPublicLink = [{ _id: "link1", app: "app1" }];
  mockState.AltAppAsset = [
    mockDoc({ _id: "asset-own", app: "app1", isActive: true, purpose: "upload", uploader: "student" }),
    mockDoc({ _id: "asset-other", app: "app1", isActive: true, purpose: "upload", uploader: "other" }),
    mockDoc({ _id: "asset-staff", app: "app1", isActive: true, purpose: "asset", uploader: "student" }),
  ];
  mockState.writes = [];
}

jest.mock("../../src/services/boards.js", () => ({
  resolveAltBoardRole: (board, user) => {
    if (String(board.creator) === String(user._id)) return "admin";
    const member = (board.members || []).find((m) => m.user === String(user._id));
    return member ? member.role : null;
  },
}));

describe("웹앱 설계·관리는 관리자만", () => {
  beforeEach(() => seed());

  test.each([
    ["앱 정의 수정", () => updateAppDefinition(ACADEMY, FORM_ID, student, { title: "x" })],
    ["컬렉션 저장", () => saveCollection(ACADEMY, FORM_ID, student, { name: "items", fields: [] })],
    ["컬렉션 삭제", () => removeCollection(ACADEMY, FORM_ID, student, "items")],
    ["파일 목록", () => listAssets(ACADEMY, FORM_ID, student)],
    ["공개 링크 만들기", () => issuePublicLink(ACADEMY, FORM_ID, student, {}, "ip")],
    ["공개 링크 없애기", () => revokePublicLink(ACADEMY, FORM_ID, student, "link1", "ip")],
    ["내보내기", () => exportPackage(ACADEMY, FORM_ID, student)],
  ])("응답자 차단: %s", async (_label, run) => {
    await expect(run()).rejects.toMatchObject({ status: 403 });
  });

  test("앱을 만든 교사는 정의를 고칠 수 있다", async () => {
    const context = await updateAppDefinition(ACADEMY, FORM_ID, teacher, { title: "새 이름" });
    expect(context.form.title).toBe("새 이름");
  });
});

describe("웹앱 삭제는 활동 삭제와 같은 규칙", () => {
  test("응답자는 비공개 앱도 지울 수 없고 아무것도 바뀌지 않는다", async () => {
    seed({ isDraft: true });
    await expect(
      removeAltForm(ACADEMY, FORM_ID, student, { kind: "app" })
    ).rejects.toMatchObject({ status: 403 });
    expect(mockState.AltForm[0].isActive).toBe(true);
    expect(mockState.AltApp[0].isActive).toBe(true);
    expect(mockState.writes).toEqual([]);
  });

  test("공개 중인 앱은 만든 사람도 비공개로 돌린 뒤 지운다", async () => {
    seed({ isDraft: false });
    await expect(
      removeAltForm(ACADEMY, FORM_ID, teacher, { kind: "app" })
    ).rejects.toMatchObject({ status: 400 });
    expect(mockState.AltApp[0].isActive).toBe(true);
  });

  test("앱이 아닌 활동은 앱 삭제 길로 지울 수 없다", async () => {
    seed({ isDraft: true, kind: "form" });
    await expect(
      removeAltForm(ACADEMY, FORM_ID, teacher, { kind: "app" })
    ).rejects.toMatchObject({ status: 404 });
  });

  test("만든 사람은 비공개 앱을 지우고 앱·기록·파일도 함께 닫힌다", async () => {
    seed({ isDraft: true });
    await removeAltForm(ACADEMY, FORM_ID, teacher, { kind: "app" });
    expect(mockState.AltForm[0].isActive).toBe(false);
    expect(mockState.AltApp[0].isActive).toBe(false);
    const touched = mockState.writes.map((w) => w.name);
    expect(touched).toEqual(
      expect.arrayContaining(["AltAppRecord", "AltAppAsset", "AltSheet", "AltSheetRow"])
    );
  });
});

describe("응답 파일 삭제", () => {
  test("응답자는 다른 사람이 올린 파일을 지울 수 없다", async () => {
    seed();
    await expect(removeAsset(ACADEMY, FORM_ID, student, "asset-other")).rejects.toMatchObject({
      status: 403,
    });
  });

  test("응답자는 앱 자료 파일을 지울 수 없다", async () => {
    seed();
    await expect(removeAsset(ACADEMY, FORM_ID, student, "asset-staff")).rejects.toMatchObject({
      status: 403,
    });
  });

  test("열려 있는 앱에서는 자기가 올린 파일을 지울 수 있다", async () => {
    seed();
    const asset = await removeAsset(ACADEMY, FORM_ID, student, "asset-own");
    expect(asset.isActive).toBe(false);
  });

  test("닫힌 앱에서는 자기가 올린 파일도 지울 수 없다", async () => {
    seed({ status: "closed" });
    await expect(removeAsset(ACADEMY, FORM_ID, student, "asset-own")).rejects.toMatchObject({
      status: 403,
    });
  });

  test("관리자는 누구의 파일이든 지울 수 있다", async () => {
    seed({ status: "closed" });
    const asset = await removeAsset(ACADEMY, FORM_ID, teacher, "asset-other");
    expect(asset.isActive).toBe(false);
  });

  test("이 학생과 다른 학생은 서로의 파일을 지울 수 없다", async () => {
    seed();
    mockState.Board[0].members.push({ user: "other", role: "respondent" });
    await expect(removeAsset(ACADEMY, FORM_ID, other, "asset-own")).rejects.toMatchObject({
      status: 403,
    });
  });
});
