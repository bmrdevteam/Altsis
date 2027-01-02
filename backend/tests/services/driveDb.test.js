/** 자료 드라이브의 움직임: 이름, 폴더, 사본, 휴지통, 용량, 하루 정리. 메모리 Mongo와 가짜 S3로 본다. */
jest.mock("../../src/_s3/fileBucket.js", () => require("../helpers/driveWorld.js").mockBucket());
jest.mock("../../src/_database/redis/index.js", () => require("../helpers/driveWorld.js").mockRedis());
jest.mock("../../src/models/Academy.js", () => require("../helpers/driveWorld.js").mockAcademy());

import { academy, driveWorld, redisFail, s3 } from "../helpers/driveWorld.js";
import { cleanAcademy } from "../../src/services/drive/cleanup.js";
import { DRIVE_LIMITS } from "../../src/services/drive/limits.js";
import { purgeItem, trashSpace } from "../../src/services/drive/trash.js";
import { removePersonalData } from "../../src/services/userRemoval.js";

const world = driveWorld();
const DAY = 24 * 60 * 60 * 1000;
const later = (days) => new Date(Date.now() + days * DAY);
const me = () => world.people.writer;
const call = (...args) => world.as(me())(...args);
const many = async (path, body) => (await call("POST", `/items/${path}`, body)).body.results;
const items = () => world.models.DriveItem(world.HOME);
const versions = () => world.models.DriveVersion(world.HOME);
const usedByAcademy = () => academy.doc.plans.shift.usedBytes;

test("같은 것을 두 곳에서 함께 영구 삭제해도 용량은 한 번만 준다", async () => {
  await world.upload(me(), "남는 것.txt", { text: "123" });
  const file = await world.upload(me(), "a.txt", { text: "12345" });
  await many("trash", { ids: [file.id] });
  const root = await items().findById(file.id);
  await Promise.all([purgeItem(world.HOME, root), purgeItem(world.HOME, root)]);
  expect([usedByAcademy(), await versions().countDocuments()]).toEqual([3, 1]);
});

describe("업로드", () => {
  test("브라우저가 재생하는 영상은 바로 보는 파일이다", async () => {
    expect(await world.upload(me(), "발표 녹화.mp4")).toMatchObject({ ext: "mp4", viewable: true });
  });
  test("내용을 S3에 두고, 키에 이름을 넣지 않으며, 용량에 더한다", async () => {
    const file = await world.upload(me(), "가정 통신문.PDF", { text: "12345" });
    expect(file).toMatchObject({ name: "가정 통신문.PDF", ext: "pdf", size: 5, fileType: "pdf", viewable: true, can: { change: true } });
    const [key] = [...s3.files.keys()];
    expect(key).toMatch(/^eval\/drive\/[0-9a-f-]{36}\.pdf$/);
    expect(s3.files.get(key)).toBe("12345");
    expect(usedByAcademy()).toBe(5);
    expect(await versions().find({}).lean()).toEqual([expect.objectContaining({ number: 1, original: true, pending: false, size: 5 })]);
  });

  test("같은 이름은 409, keepBoth면 (2)를 붙인다. 맥의 풀어 쓴 한글과 대소문자도 같은 이름이다", async () => {
    await world.upload(me(), "보고서.txt");
    const again = await call("POST", `/files?space=me&name=${encodeURIComponent("보고서.TXT".normalize("NFD"))}`, "x");
    expect([again.status, again.body.message]).toEqual([409, "DRIVE_NAME_TAKEN"]);
    const both = await call("POST", `/files?space=me&keepBoth=true&name=${encodeURIComponent("보고서.txt")}`, "x");
    expect(both.body.item.name).toBe("보고서 (2).txt");
    expect(s3.files.size).toBe(2);
    expect(usedByAcademy()).toBe(Buffer.byteLength("내용") + 1);
  });

  test("같은 이름을 동시에 올려도 하나만 그 이름을 갖고, 진 쪽의 파일은 남지 않는다", async () => {
    const send = () => call("POST", "/files?space=me&name=a.txt", "x");
    const answers = await Promise.all([send(), send(), send(), send()]);
    expect(answers.map(({ status }) => status).sort()).toEqual([200, 409, 409, 409]);
    expect(s3.files.size).toBe(1);
    expect(await versions().countDocuments()).toBe(1);
  });

  test("실행 파일과 너무 큰 파일, 빈 이름은 받지 않는다", async () => {
    const send = async (name, text = "x") => (await call("POST", `/files?space=me&name=${encodeURIComponent(name)}`, text)).body.message;
    expect(await send("setup.exe")).toBe("DRIVE_FILE_BLOCKED");
    expect(await send("사진.jpg\u202e.exe")).toBe("DRIVE_FILE_BLOCKED");
    expect(await send("..")).toBe("DRIVE_NAME_INVALID");
    expect(await send("big.txt", "x".repeat(DRIVE_LIMITS.fileBytes + 1))).toBe("LIMIT_FILE_SIZE");
    expect(s3.files.size).toBe(0);
  });

  test("S3에 쓰지 못하면 아무것도 남기지 않는다", async () => {
    s3.fail = "upload";
    expect((await call("POST", "/files?space=me&name=a.txt", "x")).status).toBe(500);
    expect([await items().countDocuments(), await versions().countDocuments(), usedByAcademy()]).toEqual([0, 0, 0]);
  });

  test("보내는 동안 폴더가 버려지면 받지 않고, 아무것도 남기지 않는다", async () => {
    const folder = await world.folder(me(), "폴더");
    s3.meanwhile = () => items().updateOne({ _id: folder.id }, { $set: { live: false, trashedAt: new Date() } });
    const answer = await call("POST", `/files?space=me&parent=${folder.id}&name=a.txt`, "x");
    expect(answer.status).toBe(404);
    expect([await items().countDocuments({ kind: "file" }), await versions().countDocuments(), s3.files.size, usedByAcademy()]).toEqual([0, 0, 0, 0]);
  });

  test("새 버전: 같은 종류만 받고, 앞 버전은 남으며, 화면의 파일은 하나다", async () => {
    const file = await world.upload(me(), "표.xlsx", { text: "하나" });
    expect((await call("POST", `/items/${file.id}/versions?name=그림.png`, "x")).body.message).toBe("DRIVE_KIND_MISMATCH");
    const next = await call("POST", `/items/${file.id}/versions?name=표.xlsx`, "12345678");
    expect(next.body.item).toMatchObject({ id: file.id, size: 8 });
    const { body } = await call("GET", `/items/${file.id}`);
    expect(body.item).toMatchObject({ versions: 2, totalBytes: 8 + Buffer.byteLength("하나") });
    expect(await world.names(me())).toEqual(["표.xlsx"]);
  });

  test("올리기 전에 같은 이름과 새 버전으로 바꿀 수 있는지를 알려 준다", async () => {
    const file = await world.upload(me(), "a.txt");
    await world.folder(me(), "b.txt");
    const { body } = await call("POST", "/files/check", { space: "me", names: ["A.TXT", "b.txt", "c.txt"] });
    expect(body.same).toEqual([
      { name: "A.TXT", id: file.id, canVersion: true },
      { name: "b.txt", id: expect.any(String), canVersion: false },
    ]);
  });
});

describe("용량", () => {
  test("사람마다의 한도를 넘으면 막고, 보기와 지우기는 된다. 휴지통도 용량에 들고 영구 삭제하면 줄어든다", async () => {
    await world.as(world.people.manager)("PUT", "/limits", { school: String(world.school._id), teacher: 100, student: 10 });
    const file = await world.upload(me(), "a.txt", { text: "12345678" });
    const over = () => call("POST", "/files?space=me&name=b.txt", "123");
    expect((await over()).body.message).toBe("DRIVE_USER_LIMIT");
    expect((await call("GET", `/items/${file.id}/signed`)).status).toBe(200);
    await many("trash", { ids: [file.id] });
    expect((await over()).body.message).toBe("DRIVE_USER_LIMIT");
    await call("DELETE", `/items/${file.id}`);
    expect((await over()).status).toBe(200);
    expect((await call("GET", "/spaces/me")).body).toMatchObject({ used: 3, limit: 10 });
    expect(usedByAcademy()).toBe(3);
  });

  // 보는 사람 2: 시험 보드의 members에 적힌 둘(역할로 든 사람은 계정 문서가 있어야 센다)
  test("교사는 교사 한도, 보드 자료는 사람 한도를 쓰지 않는다", async () => {
    expect((await call("GET", "/spaces/me")).body.limit).toBe(1024 ** 3);
    await world.models.Registration(world.HOME).collection.insertOne({ user: me()._id, role: "teacher", isActivated: true });
    expect((await call("GET", "/spaces/me")).body.limit).toBe(5 * 1024 ** 3);
    expect((await call("GET", `/spaces/${world.boardId}`)).body).toMatchObject({ limit: null, readers: 2 });
  });

  test("학원 한도를 넘으면 막는다", async () => {
    academy.doc.plans.shift.storageLimitBytes = 4;
    expect((await call("POST", "/files?space=me&name=b.txt", "12345")).body.message).toBe("STORAGE_LIMIT");
    expect(s3.files.size).toBe(0);
  });
});

describe("폴더와 이동", () => {
  test("자기 안이나 자기 아래로는 옮길 수 없다", async () => {
    const top = await world.folder(me(), "위");
    const inner = await world.folder(me(), "아래", { parent: top.id });
    for (const parent of [top.id, inner.id]) {
      expect((await many("move", { ids: [top.id], space: "me", parent }))[0].message).toBe("DRIVE_INTO_ITSELF");
    }
  });

  test("두 폴더를 동시에 서로의 안으로 옮겨도 고리가 생기지 않는다", async () => {
    const [a, b] = [await world.folder(me(), "a"), await world.folder(me(), "b")];
    const answers = await Promise.all([
      many("move", { ids: [a.id], space: "me", parent: b.id }),
      many("move", { ids: [b.id], space: "me", parent: a.id }),
    ]);
    expect(answers.filter(([result]) => result.ok)).toHaveLength(1);
    expect(await world.names(me())).toHaveLength(1);
  });

  test("깊이 10을 넘지 못한다: 만들기, 옮기기, 사본", async () => {
    let parent;
    const chain = [];
    for (let depth = 1; depth <= 10; depth += 1) {
      parent = (await world.folder(me(), `${depth}`, { parent })).id;
      chain.push(parent);
    }
    const over = await call("POST", "/folders", { space: "me", parent, name: "11" });
    expect(over.body.message).toBe("DRIVE_TOO_DEEP");
    const pair = await world.folder(me(), "둘");
    await world.folder(me(), "속", { parent: pair.id });
    for (const path of ["move", "copy"]) {
      expect((await many(path, { ids: [pair.id], space: "me", parent: chain[8] }))[0].message).toBe("DRIVE_TOO_DEEP");
      expect((await many(path, { ids: [pair.id], space: "me", parent: chain[7] }))[0].ok).toBe(true);
    }
    const file = await world.upload(me(), "깊은 파일.txt", { parent });
    expect((await call("GET", `/items/${file.id}`)).body.path).toHaveLength(10);
  });

  test("같은 자리 안의 이동은 파일을 복사하지 않고, 이름이 겹치면 (2)를 붙인다", async () => {
    const folder = await world.folder(me(), "폴더");
    await world.upload(me(), "a.txt", { parent: folder.id });
    const file = await world.upload(me(), "a.txt");
    const [moved] = await many("move", { ids: [file.id], space: "me", parent: folder.id });
    expect(moved.item).toMatchObject({ id: file.id, name: "a (2).txt", parent: folder.id });
    expect(s3.files.size).toBe(2);
  });

  test("이름 바꾸기: 확장자는 지워도 남고, 같은 이름은 막는다", async () => {
    const file = await world.upload(me(), "a.txt");
    await world.upload(me(), "b.txt");
    expect((await call("PATCH", `/items/${file.id}`, { name: "새 이름" })).body.item.name).toBe("새 이름.txt");
    expect((await call("PATCH", `/items/${file.id}`, { name: "B" })).body.message).toBe("DRIVE_NAME_TAKEN");
    expect((await call("PATCH", `/items/${file.id}`, { name: "b", keepBoth: true })).body.item.name).toBe("b (2).txt");
    expect((await call("PATCH", `/items/${file.id}`, { name: "새 이름.TXT" })).status).toBe(200);
  });
});

test("이름을 바꿔 실행 파일로 만들 수 없고, 없던 확장자는 새로 생긴다", async () => {
  const file = await world.upload(me(), "메모");
  for (const name of ["a.exe", "a.exe."]) {
    expect((await call("PATCH", `/items/${file.id}`, { name })).body.message).toBe("DRIVE_FILE_BLOCKED");
    expect((await call("POST", `/files?space=me&name=${name}`, "x")).body.message).toBe("DRIVE_FILE_BLOCKED");
  }
  expect((await call("PATCH", `/items/${file.id}`, { name: "메모.pdf" })).body.item).toMatchObject({ ext: "pdf", viewable: true });
});

test("잠금을 풀지 못해도 끝난 일은 끝난 것으로 답한다", async () => {
  redisFail.eval = true;
  expect((await call("POST", "/folders", { space: "me", name: "폴더" })).status).toBe(200);
  redisFail.eval = false;
});

describe("다른 자리로", () => {
  const filled = async () => {
    const folder = await world.folder(me(), "수업");
    const inner = await world.folder(me(), "1주", { parent: folder.id });
    await world.upload(me(), "a.txt", { parent: folder.id });
    await world.upload(me(), "b.txt", { parent: inner.id });
    return folder;
  };

  test("폴더째 보드로 옮기면 사본이 생기고 원본은 휴지통에 있다. 원본을 영구 삭제해도 사본은 열린다", async () => {
    const folder = await filled();
    const [moved] = await many("move", { ids: [folder.id], space: world.boardId });
    expect(moved.item).toMatchObject({ space: world.boardId, name: "수업" });
    expect(await world.names(me(), { space: world.boardId, parent: moved.item.id })).toEqual(["1주", "a.txt"]);
    expect(await world.names(me())).toEqual([]);
    await call("DELETE", `/items/${folder.id}`);
    expect(s3.files.size).toBe(2);
    const { body } = await world.as(world.people.reader)("GET", `/items?space=${world.boardId}&parent=${moved.item.id}`);
    const file = body.items.find((item) => item.name === "a.txt");
    expect((await world.as(world.people.reader)("GET", `/items/${file.id}/signed`)).status).toBe(200);
  });

  test("사본을 만들다 실패하면 원본은 그대로고, 만들던 것은 남지 않는다", async () => {
    const folder = await filled();
    s3.fail = "copy";
    const [moved] = await many("move", { ids: [folder.id], space: world.boardId });
    expect(moved.ok).toBe(false);
    expect(await world.names(me())).toEqual(["수업"]);
    expect(await items().countDocuments({ spaceType: "board" })).toBe(0);
    expect(await versions().countDocuments({ spaceType: "board" })).toBe(0);
  });
});

describe("휴지통", () => {
  test("폴더는 통째로 사라지고 통째로 돌아온다. 안의 것은 찾기와 주소로도 열리지 않는다", async () => {
    const folder = await world.folder(me(), "폴더");
    const file = await world.upload(me(), "안의 것.txt", { parent: folder.id });
    expect((await call("GET", "/items?space=me")).body.items).toEqual([expect.objectContaining({ id: folder.id, count: 1 })]);
    await many("trash", { ids: [folder.id] });
    expect((await call("GET", `/items/${file.id}`)).status).toBe(404);
    expect((await call("GET", `/items/${file.id}/signed`)).status).toBe(404);
    expect((await call("GET", "/search?space=me&q=안의")).body.items).toEqual([]);
    expect((await call("POST", `/files?space=me&parent=${folder.id}&name=c.txt`, "x")).status).toBe(404);
    const trash = (await call("GET", `/trash?school=${world.school._id}`)).body.items;
    expect(trash).toEqual([expect.objectContaining({ id: folder.id, can: { change: false, restore: true, purge: true } })]);
    await many("restore", { ids: [folder.id] });
    expect((await call("GET", "/search?space=me&q=안의")).body.items).toEqual([expect.objectContaining({ id: file.id, path: [{ id: folder.id, name: "폴더" }] })]);
  });

  test("있던 폴더가 없으면 맨 위로, 이름이 겹치면 (2)로 돌아온다", async () => {
    const folder = await world.folder(me(), "폴더");
    const file = await world.upload(me(), "a.txt", { parent: folder.id });
    const placeOf = async () => (await call("GET", `/trash?school=${world.school._id}`)).body.items.find(({ id }) => id === file.id).path;
    await many("trash", { ids: [file.id] });
    expect(await placeOf()).toEqual([{ id: folder.id, name: "폴더" }]);
    await many("trash", { ids: [folder.id] });
    expect(await placeOf()).toEqual([]);
    await world.upload(me(), "a.txt");
    const [result] = await many("restore", { ids: [file.id] });
    expect(result).toMatchObject({ ok: true, toTop: true, item: { name: "a (2).txt", parent: null } });
  });

  test("있던 폴더가 깊은 곳으로 옮겨져 깊이 한도를 넘으면 맨 위로 돌아오고, 안의 것이 열린다", async () => {
    const home = await world.folder(me(), "집");
    const inside = await world.folder(me(), "안", { parent: home.id });
    const deeper = await world.folder(me(), "더 안", { parent: inside.id });
    const file = await world.upload(me(), "a.txt", { parent: deeper.id });
    await many("trash", { ids: [inside.id] });
    let parent;
    for (let depth = 1; depth <= 8; depth += 1) parent = (await world.folder(me(), `${depth}`, { parent })).id;
    expect((await many("move", { ids: [home.id], space: "me", parent }))[0].ok).toBe(true);
    const [result] = await many("restore", { ids: [inside.id] });
    expect(result).toMatchObject({ ok: true, toTop: true, item: { parent: null } });
    expect((await call("GET", `/items/${file.id}`)).body.path.map((step) => step.name)).toEqual(["안", "더 안"]);
  });

  test("30일이 지나면 하루 정리가 안의 것까지 지운다. 두 번 돌려도 용량이 맞다", async () => {
    const folder = await world.folder(me(), "폴더");
    await world.upload(me(), "a.txt", { parent: folder.id, text: "12345" });
    await world.upload(me(), "남는 것.txt", { text: "123" });
    await many("trash", { ids: [folder.id] });
    await cleanAcademy(world.HOME, later(29));
    expect(s3.files.size).toBe(2);
    s3.fail = "delete";
    await cleanAcademy(world.HOME, later(31));
    expect(await versions().countDocuments()).toBe(2);
    s3.fail = null;
    await cleanAcademy(world.HOME, later(31));
    await cleanAcademy(world.HOME, later(31));
    expect([s3.files.size, await items().countDocuments(), await versions().countDocuments(), usedByAcademy()]).toEqual([1, 1, 1, 3]);
  });

  test("보드가 지워지면 그 자료는 30일 뒤 지워지고, 내 자료는 그대로다", async () => {
    await world.upload(me(), "보드 것.txt", { space: world.boardId });
    await world.upload(me(), "내 것.txt");
    await trashSpace(world.HOME, { type: "board", id: world.board._id });
    await cleanAcademy(world.HOME, later(31));
    expect((await items().find({}).lean()).map((item) => item.name)).toEqual(["내 것.txt"]);
  });
});

test("계정을 지우면 내 자료는 30일 뒤 지워지고, 보드에 올린 것은 남는다", async () => {
  await world.upload(me(), "보드 것.txt", { space: world.boardId });
  await world.upload(me(), "내 것.txt");
  await removePersonalData(world.HOME, me()._id);
  await cleanAcademy(world.HOME, later(31));
  expect((await items().find({}).lean()).map((item) => item.name)).toEqual(["보드 것.txt"]);
});

test("서버가 죽어 끝나지 않은 업로드: 하루 지난 것만 치우고, 항목까지 만든 것은 살린다", async () => {
  const file = await world.upload(me(), "산 것.txt");
  await versions().updateMany({}, { $set: { pending: true } });
  s3.files.set("eval/drive/lost.txt", "x");
  const lost = { spaceType: "user", spaceId: me()._id, number: 1, by: me()._id };
  await versions().create({ ...lost, itemId: world.oid(), key: "eval/drive/lost.txt", size: 7, counted: true });
  // 학원 사용량에 더하기 전에 멈춘 것은 빼지 않는다.
  await versions().create({ ...lost, itemId: world.oid(), key: "eval/drive/early.txt", size: 100 });
  const before = usedByAcademy();
  academy.doc.plans.shift.usedBytes += 7;
  await cleanAcademy(world.HOME);
  expect(s3.files.size).toBe(2);
  await cleanAcademy(world.HOME, later(2));
  expect(s3.files.has("eval/drive/lost.txt")).toBe(false);
  expect(usedByAcademy()).toBe(before);
  expect(await versions().find({}).lean()).toEqual([expect.objectContaining({ pending: false })]);
  expect((await call("GET", `/items/${file.id}/signed`)).status).toBe(200);
});

describe("목록", () => {
  test.each([
    ["name", "asc"],
    ["name", "desc"],
    ["modified", "desc"],
    ["size", "asc"],
  ])("%s %s: 폴더가 먼저고, 쪽을 넘겨도 빠지거나 겹치지 않는다", async (sort, order) => {
    const at = new Date();
    const rows = Array.from({ length: 230 }, (_, index) => ({
      spaceType: "user",
      spaceId: me()._id,
      kind: index % 3 ? "file" : "folder",
      rank: index % 3 ? 1 : 0,
      name: `항목 ${index}`,
      nameKey: `항목 ${index}`,
      size: index % 5,
      modifiedAt: new Date(at.getTime() + (index % 7) * 1000),
      createdBy: me()._id,
    }));
    await items().insertMany(rows);
    const seen = [];
    let cursor = "";
    do {
      const { body } = await call("GET", `/items?space=me&sort=${sort}&order=${order}${cursor && `&cursor=${cursor}`}`);
      seen.push(...body.items);
      cursor = body.nextCursor;
    } while (cursor);
    expect(new Set(seen.map((item) => item.id)).size).toBe(230);
    expect(seen).toHaveLength(230);
    expect(seen.findIndex((item) => item.kind === "file")).toBe(77);
    const files = seen.filter((item) => item.kind === "file").map((item) => ({ name: item.name, modified: item.modifiedAt, size: item.size })[sort]);
    const sorted = [...files].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
    expect(files).toEqual(order === "asc" ? sorted : sorted.reverse());
  });

  test("값이 이상한 주소는 400이다", async () => {
    for (const query of ["sort=key", "cursor=abc", "sort=__proto__"]) {
      expect((await call("GET", `/items?space=me&${query}`)).status).toBe(400);
    }
    expect((await call("GET", "/search?space=me&q=.*")).body.items).toEqual([]);
  });
});

test("받은 파일을 내 자료에 두면 사본이라, 원본이 지워져도 남는다", async () => {
  s3.files.set("eval/chat/room/1.txt", "받은 글");
  const { insertedId } = await world.models.ChatFile(world.HOME).collection.insertOne({ user: me()._id, fileName: "받은 것.txt", key: "eval/chat/room/1.txt" });
  // 글·채팅·양식에 다시 붙일 때는 내용만 읽는다. 남에게는 보이지 않는다.
  const content = `/received/content?id=chat:${insertedId}`;
  expect((await call("GET", content)).text).toBe("받은 글");
  expect((await world.as(world.people.other)("GET", content)).status).toBe(403);
  const { body } = await call("POST", "/import", { id: `chat:${insertedId}` });
  s3.files.delete("eval/chat/room/1.txt");
  expect(body.item).toMatchObject({ name: "받은 것.txt", space: "me", size: Buffer.byteLength("받은 글") });
  expect([...s3.files.values()]).toEqual(["받은 글"]);
});
