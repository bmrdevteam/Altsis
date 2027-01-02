/**
 * 보드 삭제와 웹앱: 보드를 지우면 그 안의 웹앱 기록과 올린 파일도 지우고 학원 용량을 돌려준다.
 * 메모리 Mongo로 보고, 저장소(S3)·용량 셈·실시간 연결만 가짜로 둔다. 자료는 지어낸 것만 쓴다.
 */
const mockFiles = { deleted: [], storage: [], dropped: [], down: false };
jest.mock("../../src/_s3/driveFiles.js", () => ({
  ...jest.requireActual("../../src/_s3/driveFiles.js"),
  deleteDriveFiles: async (keys) => {
    if (mockFiles.down) throw new Error("s3 down");
    mockFiles.deleted.push(...keys);
  },
}));
jest.mock("../../src/services/academyStorage.js", () => ({
  ...jest.requireActual("../../src/services/academyStorage.js"),
  incrementStorageUsage: async (academyId, bytes) => mockFiles.storage.push([academyId, bytes]),
}));
jest.mock("../../src/services/notifications.js", () => ({ isBoardNotificationEnabled: async () => false, sendAutoNotification: async () => [] }));
jest.mock("../../src/services/altAppRealtime.js", () => ({ dropAppSubscribers: async (_academyId, appId) => mockFiles.dropped.push(appId), publishAppChange: () => {} }));
jest.mock("../../src/services/boardChat.js", () => ({ syncBoardChatParticipants: async () => {}, deactivateBoardChatRoom: async () => {} }));

import { startEvalMongo, stopEvalMongo, EVAL_ACADEMY as HOME } from "../../src/alter/eval/mongo.js";
import { AltForm, Board } from "../../src/models/index.js";
import { AltApp } from "../../src/models/AltApp.js";
import { AltAppAsset } from "../../src/models/AltAppAsset.js";
import { AltAppCollection } from "../../src/models/AltAppCollection.js";
import { AltAppPublicLink } from "../../src/models/AltAppPublicLink.js";
import { AltAppRecord } from "../../src/models/AltAppRecord.js";
import { remove } from "../../src/controllers/boards.js";
import { call, oid, person } from "../helpers/packWorld.js";

const APP_MODELS = [AltApp, AltAppCollection, AltAppRecord, AltAppPublicLink];
const school = { _id: oid(), schoolId: "samplehs", schoolName: "시험학교" };
const manager = person(HOME, "sample-manager", "manager", [school]);
const student = person(HOME, "sample-student", "member");

const addBoard = (slug) =>
  Board(HOME).create({ school: school._id, schoolId: school.schoolId, schoolName: school.schoolName, name: slug, slug, creator: manager._id, creatorId: manager.userId, creatorName: manager.userName, boardMode: "alt" });

/** 웹앱 활동 하나와 기록 하나, 파일들. sizes의 파일은 `{이름}-{순서}`가 저장소 키다. */
const addApp = async (board, name, sizes) => {
  const form = await AltForm(HOME).create({ board: board._id, school: school._id, title: name, kind: "app", creator: manager._id, creatorId: manager.userId, creatorName: manager.userName });
  const app = await AltApp(HOME).create({ form: form._id, board: board._id, school: school._id, status: "open" });
  const ids = { app: app._id, form: form._id };
  const collection = await AltAppCollection(HOME).create({ ...ids, name: "items" });
  await AltAppRecord(HOME).create({ ...ids, board: board._id, collectionId: collection._id, collectionName: "items", data: { memo: "시험 기록" } });
  await AltAppPublicLink(HOME).create({ ...ids, tokenHash: `hash-${name}`, mode: "submit" });
  await AltAppAsset(HOME).create(sizes.map((size, index) => ({ ...ids, board: board._id, originalName: "a.png", size, key: `${name}-${index}` })));
  return app;
};
const removeBoard = (board, user = manager) => call(remove, user, { params: { _id: String(board._id) } });
const counts = (app) => Promise.all(APP_MODELS.map((model) => model(HOME).countDocuments(model === AltApp ? { _id: app._id } : { app: app._id })));
const openFiles = (app) => AltAppAsset(HOME).countDocuments({ app: app._id, isActive: true });

let board;
let first;
let second;

beforeAll(startEvalMongo);
afterAll(stopEvalMongo);
beforeEach(async () => {
  Object.assign(mockFiles, { deleted: [], storage: [], dropped: [], down: false });
  for (const model of [Board, AltForm, AltAppAsset, ...APP_MODELS]) await model(HOME).deleteMany({});
  board = await addBoard("sample-board");
  first = await addApp(board, "first", [10, 20]);
  second = await addApp(board, "second", [5]);
});

describe("웹앱이 있는 보드 삭제", () => {
  test("웹앱마다 기록과 파일을 지우고 용량을 돌려준다", async () => {
    expect((await removeBoard(board)).status).toBe(200);
    for (const app of [first, second]) {
      expect(await counts(app)).toEqual([0, 0, 0, 0]);
      expect(await openFiles(app)).toBe(0);
    }
    expect(mockFiles.deleted.sort()).toEqual(["first-0", "first-1", "second-0"]);
    expect(mockFiles.storage.reduce((sum, [, bytes]) => sum + bytes, 0)).toBe(-35);
    expect(mockFiles.dropped.sort()).toEqual([String(first._id), String(second._id)].sort());
    expect(await Board(HOME).countDocuments({ _id: board._id })).toBe(0);
  });

  test("다른 보드의 웹앱은 그대로다", async () => {
    const other = await addApp(await addBoard("other-board"), "other", [7]);
    await removeBoard(board);
    expect(await counts(other)).toEqual([1, 1, 1, 1]);
    expect(await openFiles(other)).toBe(1);
    expect(mockFiles.deleted).not.toContain("other-0");
  });

  test("이미 지운 파일의 용량은 두 번 돌려주지 않는다", async () => {
    await AltAppAsset(HOME).updateOne({ key: "first-0" }, { isActive: false });
    await removeBoard(board);
    expect(mockFiles.deleted.sort()).toEqual(["first-1", "second-0"]);
    expect(mockFiles.storage.reduce((sum, [, bytes]) => sum + bytes, 0)).toBe(-25);
  });

  test("저장소가 실패해도 보드는 지워지고 용량은 그대로다", async () => {
    mockFiles.down = true;
    expect((await removeBoard(board)).status).toBe(200);
    expect(await openFiles(first)).toBe(0);
    expect(mockFiles.storage).toEqual([]);
  });

  test("보드를 지울 수 없는 사람이면 웹앱에 손대지 않는다", async () => {
    expect((await removeBoard(board, student)).status).toBe(403);
    expect(await counts(first)).toEqual([1, 1, 1, 1]);
    expect(mockFiles.deleted).toEqual([]);
  });
});
