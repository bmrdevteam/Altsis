/** 학원 백업에 자료 파일 담기와 되살리기. 메모리 Mongo와 가짜 S3로 본다. */
jest.mock("../../src/_s3/fileBucket.js", () => require("../helpers/driveWorld.js").mockBucket());
jest.mock("../../src/_database/redis/index.js", () => require("../helpers/driveWorld.js").mockRedis());
jest.mock("../../src/models/Academy.js", () => require("../helpers/driveWorld.js").mockAcademy());

import { academy, driveWorld, s3 } from "../helpers/driveWorld.js";
import { client } from "../../src/_database/redis/index.js";
import { createBackup, findBackup, removeBackup } from "../../src/controllers/academyBackup.js";
import { findStatus, restore as restoreFiles } from "../../src/controllers/academyFileBackup.js";
import { removeDriveBackup, startDriveBackup, viewDriveBackup } from "../../src/services/drive/backup.js";
import { startDriveRestore } from "../../src/services/drive/backupRestore.js";
import { cleanAcademy } from "../../src/services/drive/cleanup.js";
import { textSettled } from "../../src/services/drive/text.js";

const world = driveWorld();
const DAY = 24 * 60 * 60 * 1000;
const FIRST = "2026-12-27_10:00:00.000";
const SECOND = "2026-12-28_10:00:00.000";
const me = () => world.people.writer;
const items = () => world.models.DriveItem(world.HOME);
const versions = () => world.models.DriveVersion(world.HOME);
const keysIn = (folder) => [...s3.files.keys()].filter((key) => key.startsWith(`${world.HOME}/${folder}/`));
const used = () => academy.doc.plans.shift.usedBytes;
const finish = async (started) => {
  await (await started).finished;
  await textSettled();
  return (await viewDriveBackup(world.HOME)).job;
};
const backup = (title = FIRST) => finish(startDriveBackup(world.HOME, title));
const bringBack = (title = FIRST) => finish(startDriveRestore(world.HOME, title));
/** 휴지통에 넣고 영구 삭제까지 */
const erase = async (user, id) => {
  await world.as(user)("POST", "/items/trash", { ids: [id] });
  expect((await world.as(user)("DELETE", `/items/${id}`)).status).toBe(200);
};
/** 자료의 기록과 파일이 모두 사라진 상태 */
const loseAll = async () => {
  await Promise.all([items().deleteMany({}), versions().deleteMany({})]);
  keysIn("drive").forEach((key) => s3.files.delete(key));
  academy.doc.plans.shift.usedBytes = 0;
};
const contentOf = async (user, id) => (await world.as(user)("GET", `/items/${id}/content`)).text;

beforeEach(async () => {
  await world.models.User(world.HOME).deleteMany({});
  await world.models.User(world.HOME).collection.insertMany(Object.values(world.people).map(({ _id, userId, userName }) => ({ _id, userId, userName })));
});

test("모두 사라져도 폴더·내용·버전·날짜·용량까지 돌아온다", async () => {
  const folder = await world.folder(me(), "수업");
  const inner = await world.folder(me(), "1학기", { parent: folder.id });
  const file = await world.upload(me(), "계획.txt", { parent: inner.id, text: "처음 내용" });
  await world.save(me(), file.id, "고친 내용");
  await world.upload(world.people.other, "안내.txt", { space: world.boardId, text: "보드" });
  const before = { items: await items().find({}).sort("_id").lean(), versions: await versions().find({}).sort("_id").lean(), used: used() };

  expect(await backup()).toMatchObject({ kind: "backup", state: "done", result: { files: 2, bytes: before.used, missing: 0 } });
  expect((await viewDriveBackup(world.HOME, FIRST)).backup).toEqual({ files: 2, bytes: before.used });
  await loseAll();
  expect(await bringBack()).toMatchObject({ kind: "restore", state: "done", result: { restored: 2, repaired: 0, kept: 0, trashed: 0, homeless: 0, missing: 0 } });

  const same = ["name", "parentId", "spaceId", "key", "versionId", "createdAt", "modifiedAt", "live", "createdByName"];
  const pick = (rows, fields) => rows.map((row) => Object.fromEntries(fields.map((field) => [field, row[field]])));
  expect(pick(await items().find({}).sort("_id").lean(), same)).toEqual(pick(before.items, same));
  const kept = ["itemId", "number", "key", "size", "how", "original", "pending", "createdAt"];
  expect(pick(await versions().find({}).sort("_id").lean(), kept)).toEqual(pick(before.versions, kept));
  expect(used()).toBe(before.used);
  expect(await contentOf(me(), file.id)).toBe("고친 내용");
  // 찾기용 글은 담지 않으므로 다시 뽑는다
  expect((await items().findById(file.id).select("+text").lean()).text).toBe("고친 내용");
});

test("지금 있는 자료는 그대로 두고 사라진 것만 채운다. 이름이 겹치면 (2)를 붙인다", async () => {
  const lost = await world.upload(me(), "보고서.txt", { text: "옛것" });
  const stays = await world.upload(me(), "메모.txt", { text: "처음" });
  await backup();
  await erase(me(), lost.id);
  await world.upload(me(), "보고서.txt", { text: "새것" });
  await world.save(me(), stays.id, "백업 뒤에 고침");
  expect((await bringBack()).result).toMatchObject({ restored: 1, kept: 1 });
  expect(await world.names(me())).toEqual(["메모.txt", "보고서 (2).txt", "보고서.txt"]);
  expect(await contentOf(me(), stays.id)).toBe("백업 뒤에 고침");
  // 다시 돌려도 늘지 않는다
  expect((await bringBack()).result).toMatchObject({ restored: 0, kept: 2 });
  expect(await items().countDocuments({})).toBe(3);
});

test("위 폴더가 없거나 휴지통에 있으면 맨 위에 놓고, 휴지통에 있는 것은 건드리지 않는다", async () => {
  const folder = await world.folder(me(), "폴더");
  const inside = await world.upload(me(), "안.txt", { parent: folder.id });
  const binned = await world.upload(me(), "버린 것.txt");
  await backup();
  await erase(me(), inside.id);
  await world.as(me())("POST", "/items/trash", { ids: [folder.id, binned.id] });
  expect((await bringBack()).result).toMatchObject({ restored: 1, trashed: 2 });
  expect(await world.names(me())).toEqual(["안.txt"]);
});

test("휴지통에 있던 것과 그 폴더 안의 것은 담지 않는다", async () => {
  const folder = await world.folder(me(), "버린 폴더");
  await world.upload(me(), "안.txt", { parent: folder.id });
  await world.upload(me(), "남은 것.txt");
  await world.as(me())("POST", "/items/trash", { ids: [folder.id] });
  expect((await backup()).result).toMatchObject({ files: 1 });
  expect(keysIn("backup-files/drive")).toHaveLength(1);
});

test("저장소에서 파일 내용만 사라졌으면 내용을 채우고 기록과 용량은 그대로다", async () => {
  const file = await world.upload(me(), "계획.txt", { text: "내용물" });
  await backup();
  const before = used();
  keysIn("drive").forEach((key) => s3.files.delete(key));
  expect((await bringBack()).result).toMatchObject({ restored: 0, repaired: 1, kept: 1 });
  expect(await contentOf(me(), file.id)).toBe("내용물");
  expect(used()).toBe(before);
});

test("계정이나 보드가 없으면 되살리지 않고 수를 알린다", async () => {
  await world.upload(me(), "내 것.txt");
  await world.upload(me(), "보드 것.txt", { space: world.boardId });
  await backup();
  await loseAll();
  await world.models.Board(world.HOME).deleteMany({});
  expect((await bringBack()).result).toMatchObject({ restored: 1, homeless: 1 });
});

test("다시 백업하면 새 파일만 복사하고, 백업을 지우면 남은 백업이 쓰지 않는 파일만 치운다", async () => {
  const old = await world.upload(me(), "옛것.txt", { text: "옛것" });
  await world.upload(me(), "함께.txt", { text: "함께" });
  await backup(FIRST);
  const firstCopies = new Set(keysIn("backup-files/drive"));
  await erase(me(), old.id);
  await world.upload(me(), "새것.txt", { text: "새것" });
  s3.fail = null;
  await backup(SECOND);
  expect(keysIn("backup-files/drive").filter((key) => !firstCopies.has(key))).toHaveLength(1);

  await removeDriveBackup(world.HOME, FIRST);
  expect((await viewDriveBackup(world.HOME, FIRST)).backup).toBeNull();
  // 막 복사한 것은 다른 서버가 백업하는 중일 수 있어 하루 동안 둔다
  expect(keysIn("backup-files/drive")).toHaveLength(3);
  keysIn("backup-files/drive").forEach((key) => s3.storedAt.set(key, new Date(Date.now() - 2 * DAY)));
  await backup("2026-12-29_10:00:00.000");
  expect(keysIn("backup-files/drive").map((key) => s3.files.get(key)).sort()).toEqual(["새것", "함께"]);
  await loseAll();
  expect((await bringBack(SECOND)).result).toMatchObject({ restored: 2, missing: 0 });
});

test("원본 파일이 없는 것은 빼고 담고 그 수를 알린다", async () => {
  const broken = await world.upload(me(), "깨진 것.txt", { text: "a" });
  await world.upload(me(), "멀쩡한 것.txt", { text: "b" });
  s3.files.delete((await items().findById(broken.id).lean()).key);
  expect((await backup()).result).toMatchObject({ files: 1, missing: 1 });
});

test("학원 용량이 모자라면 멈추고 까닭을 알리며, 끊긴 파일은 남기지 않는다", async () => {
  await world.upload(me(), "큰 것.txt", { text: "12345" });
  await backup();
  await loseAll();
  academy.doc.plans.shift.storageLimitBytes = 3;
  expect(await bringBack()).toMatchObject({ state: "failed", code: "STORAGE_LIMIT" });
  expect([await items().countDocuments({}), await versions().countDocuments({}), keysIn("drive").length, used()]).toEqual([0, 0, 0, 0]);
  academy.doc.plans.shift.storageLimitBytes = null;
  expect((await bringBack()).result).toMatchObject({ restored: 1 });
  expect(used()).toBe(5);
});

test("되살리다 서버가 죽어 남은 기록이 있어도 다시 하면 용량이 두 번 늘지 않는다", async () => {
  await world.upload(me(), "계획.txt", { text: "12345" });
  await backup();
  const [record] = await versions().find({}).lean();
  await loseAll();
  await versions().collection.insertOne({ ...record, pending: true, counted: true, createdAt: new Date() });
  academy.doc.plans.shift.usedBytes = 5;
  expect((await bringBack()).result).toMatchObject({ restored: 1 });
  expect(used()).toBe(5);
  // 되살린 것은 하루 정리가 치우지 않는다
  await cleanAcademy(world.HOME, new Date(Date.now() + 2 * DAY));
  expect(keysIn("drive")).toHaveLength(1);
});

test("파일을 복사하지 못하면 실패로 끝나고 되살릴 수 있는 백업으로 보이지 않는다", async () => {
  await world.upload(me(), "계획.txt");
  s3.fail = "copy";
  const job = await backup();
  expect(job).toMatchObject({ state: "failed" });
  expect(job.code).toBeUndefined();
  s3.fail = null;
  expect((await viewDriveBackup(world.HOME, FIRST)).backup).toBeNull();
  await expect(startDriveRestore(world.HOME, FIRST)).rejects.toMatchObject({ status: 404, code: "DRIVE_BACKUP_MISSING" });
  await expect(startDriveRestore(world.HOME, "../lists/x")).rejects.toMatchObject({ status: 404 });
});

test("한 번에 하나만 돌고, 만드는 중인 백업은 지우지 못하며, 서버가 죽으면 끊김으로 보인다", async () => {
  await world.upload(me(), "계획.txt");
  const running = await startDriveBackup(world.HOME, FIRST);
  await expect(startDriveBackup(world.HOME, SECOND)).rejects.toMatchObject({ status: 409, code: "DRIVE_BACKUP_BUSY" });
  await expect(removeDriveBackup(world.HOME, FIRST)).rejects.toMatchObject({ status: 409 });
  await running.finished;
  await client.v4.set(`drive-backup-status:${world.HOME}`, JSON.stringify({ kind: "backup", title: FIRST, state: "running", done: 1, total: 5 }));
  expect((await viewDriveBackup(world.HOME)).job).toMatchObject({ state: "stopped", done: 1 });
});

describe("요청", () => {
  const call = async (handler, user, { title, models, academyId = world.HOME } = {}) => {
    const answer = {};
    const res = {
      status: (code) => {
        answer.status = code;
        return res;
      },
      send: (body) => {
        answer.body = body;
        return res;
      },
    };
    await handler({ user, method: "GET", params: { academyId }, query: title ? { title } : {}, body: { title, models } }, res);
    return answer;
  };
  const admin = () => ({ ...world.people.admin, auth: "admin" });

  test("학원 관리자와 소유자만, 자기 학원만 쓴다", async () => {
    for (const user of [world.people.manager, world.people.writer, { ...admin(), academyId: "other" }]) {
      expect((await call(findStatus, user)).status).toBe(403);
      expect((await call(restoreFiles, user, { title: FIRST })).status).toBe(403);
    }
    expect(await call(findStatus, admin())).toEqual({ status: 200, body: { job: null, backup: null } });
    expect(await call(restoreFiles, admin(), { title: FIRST })).toEqual({ status: 404, body: { message: "DRIVE_BACKUP_MISSING" } });
  });

  test("학원 백업에서 자료를 고르면 데이터와 함께 담고, 백업을 지우면 함께 지운다", async () => {
    await world.upload(me(), "계획.txt");
    const made = await call(createBackup, admin(), { models: [{ title: "users" }, { title: "drive" }] });
    expect(made.body.drive).toBe("started");
    while ((await viewDriveBackup(world.HOME)).job.state === "running") await new Promise((resolve) => setTimeout(resolve, 10));
    const { backupList } = (await call(findBackup, admin())).body;
    expect(backupList).toHaveLength(1);
    const { title } = backupList[0];
    expect((await call(findBackup, admin(), { title })).body.backup.map((file) => file.title).sort()).toEqual(["log.txt", "users.json"]);
    expect((await call(findStatus, admin(), { title })).body.backup).toMatchObject({ files: 1 });
    expect((await call(removeBackup, admin(), { title })).status).toBe(200);
    expect([keysIn("backup"), keysIn("backup-files/lists")]).toEqual([[], []]);
    // 자료를 고르지 않은 백업은 전과 같다
    expect((await call(createBackup, admin(), { models: [{ title: "users" }] })).body).toEqual({ logs: expect.any(Array), failed: [] });
  });

  test("파일 이름은 주지 않는다", async () => {
    await world.upload(me(), "비밀 일기.txt");
    await backup();
    expect(JSON.stringify((await call(findStatus, admin(), { title: FIRST })).body)).not.toContain("비밀");
  });
});
