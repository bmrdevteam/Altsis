/**
 * 자료 드라이브의 권한 표: 사람 × 모든 경로. 진짜 라우터를 HTTP로 부르고 메모리 Mongo로 본다.
 * 경로를 더하고 이 표에 넣지 않으면 마지막 시험이 떨어진다.
 */
jest.mock("../../src/_s3/fileBucket.js", () => require("../helpers/driveWorld.js").mockBucket());
jest.mock("../../src/_database/redis/index.js", () => require("../helpers/driveWorld.js").mockRedis());
jest.mock("../../src/models/Academy.js", () => require("../helpers/driveWorld.js").mockAcademy());

import { academy, driveWorld } from "../helpers/driveWorld.js";
import { router } from "../../src/routes/drive.js";

const world = driveWorld();
const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);
const PEOPLE = ["manager", "creator", "admin", "writer", "other", "reader", "outsider", "parent"];

/** 여러 개를 다루는 경로는 200 안에 하나마다의 결과가 있다. 막혔으면 그 코드를 상태로 바꿔 본다. */
const outcome = ({ status, body }) => {
  const [first] = body.results || [];
  if (!first || first.ok) return status;
  return { DRIVE_NOT_FOUND: 404, PERMISSION_DENIED: 403, DRIVE_OTHERS_INSIDE: 403 }[first.message] ?? first.message;
};
const everyone = (value) => Object.fromEntries(PEOPLE.map((name) => [name, value]));

/** 보드에서: writer가 만든 파일 하나를 놓고, 사람마다 불러 본다. */
const BOARD = {
  "GET /items": { call: () => ["GET", `/items?space=${world.boardId}`], want: { ...everyone(200), outsider: 404 } },
  "GET /spaces/:space": { call: () => ["GET", `/spaces/${world.boardId}`], want: { ...everyone(200), outsider: 404 } },
  "GET /search": { call: () => ["GET", `/search?space=${world.boardId}&q=파일`], want: { ...everyone(200), outsider: 404 } },
  "GET /items/:id": { call: ({ file }) => ["GET", `/items/${file}`], want: { ...everyone(200), outsider: 404 } },
  "GET /items/:id/signed": { call: ({ file }) => ["GET", `/items/${file}/signed`], want: { ...everyone(200), outsider: 404 } },
  "POST /folders": { call: () => ["POST", "/folders", { space: world.boardId, name: "새 폴더" }], want: { ...everyone(200), reader: 403, parent: 403, outsider: 404 } },
  "POST /files": { call: () => ["POST", `/files?space=${world.boardId}&name=a.txt`, "글"], want: { ...everyone(200), reader: 403, parent: 403, outsider: 404 } },
  "POST /files/check": { call: () => ["POST", "/files/check", { space: world.boardId, names: ["a.txt"] }], want: { ...everyone(200), reader: 403, parent: 403, outsider: 404 } },
  "POST /items/:id/versions": { call: ({ file }) => ["POST", `/items/${file}/versions?name=b.txt`, "글"], want: { ...everyone(200), other: 403, reader: 403, parent: 403, outsider: 404 } },
  "GET /items/:id/content": { call: ({ file }) => ["GET", `/items/${file}/content`], want: { ...everyone(200), outsider: 404 } },
  "PUT /items/:id/content": { call: ({ file, version }) => ["PUT", `/items/${file}/content?base=${version}`, "글"], want: { ...everyone(200), other: 403, reader: 403, parent: 403, outsider: 404 } },
  "GET /items/:id/text": { call: ({ file }) => ["GET", `/items/${file}/text`], want: { ...everyone(200), outsider: 404 } },
  // 워드 파일이 아니라 409. 볼 수 없는 사람은 그 앞에서 404
  "GET /items/:id/html": { call: ({ file }) => ["GET", `/items/${file}/html`], want: { ...everyone(409), outsider: 404 } },
  "GET /items/:id/versions": { call: ({ file }) => ["GET", `/items/${file}/versions`], want: { ...everyone(200), other: 403, reader: 403, parent: 403, outsider: 404 } },
  "POST /items/:id/versions/:version/restore": { call: ({ file, first }) => ["POST", `/items/${file}/versions/${first}/restore`], want: { ...everyone(200), other: 403, reader: 403, parent: 403, outsider: 404 } },
  "GET /thumbs": { call: ({ file }) => ["GET", `/thumbs?space=${world.boardId}&ids=${file}`], want: { ...everyone(200), outsider: 404 } },
  "PUT /items/:id/thumb": { call: ({ file, version }) => ["PUT", `/items/${file}/thumb?version=${version}`, JPEG], want: { ...everyone(200), other: 403, reader: 403, parent: 403, outsider: 404 } },
  "PATCH /items/:id": { call: ({ file }) => ["PATCH", `/items/${file}`, { name: "바꾼 이름" }], want: { ...everyone(200), other: 403, reader: 403, parent: 403, outsider: 404 } },
  "POST /items/move": { call: ({ file, folder }) => ["POST", "/items/move", { ids: [file], space: world.boardId, parent: folder }], want: { ...everyone(200), other: 403, reader: 403, parent: 403, outsider: 404 } },
  // 읽는 사람은 자기 자료로 사본을 둘 수 있다
  "POST /items/copy": { call: ({ file }) => ["POST", "/items/copy", { ids: [file], space: "me" }], want: { ...everyone(200), parent: 403, outsider: 404 } },
  "POST /items/trash": { call: ({ file }) => ["POST", "/items/trash", { ids: [file] }], want: { ...everyone(200), other: 403, reader: 403, parent: 403, outsider: 404 } },
  // 아래 둘은 writer가 버린 파일. 복원할 수 없는 사람에게는 휴지통에 있는 것도 없는 것이다
  "POST /items/restore": { trashed: true, call: ({ file }) => ["POST", "/items/restore", { ids: [file] }], want: { ...everyone(200), other: 404, reader: 404, parent: 403, outsider: 404 } },
  "DELETE /items/:id": { trashed: true, call: ({ file }) => ["DELETE", `/items/${file}`], want: { ...everyone(200), writer: 403, other: 404, reader: 404, parent: 403, outsider: 404 } },
};

/** 자리에 묶이지 않은 경로. 하나하나의 내용은 아래 시험이 따로 본다. */
const OTHERS = {
  "GET /spaces": { call: () => ["GET", `/spaces?school=${world.school._id}`], want: everyone(200) },
  "GET /trash": { call: () => ["GET", `/trash?school=${world.school._id}`], want: everyone(200) },
  "GET /usage": { call: () => ["GET", `/usage?school=${world.school._id}`], want: { ...everyone(403), manager: 200 } },
  "PUT /limits": { call: () => ["PUT", "/limits", { school: String(world.school._id), teacher: 10, student: 5 }], want: { ...everyone(403), manager: 200 } },
  "GET /received/content": { call: () => ["GET", `/received/content?id=chat:${world.oid()}`], want: everyone(404) },
  "POST /import": { call: () => ["POST", "/import", { id: `chat:${world.oid()}` }], want: { ...everyone(404), parent: 403 } },
};

const TABLE = { ...BOARD, ...OTHERS };

describe.each(Object.entries(TABLE))("%s", (_route, { call, want, trashed }) => {
  test.each(PEOPLE)("%s", async (name) => {
    const { writer } = world.people;
    const folder = await world.folder(writer, "폴더", { space: world.boardId });
    const file = await world.upload(writer, "파일.txt", { space: world.boardId });
    const { body } = await world.save(writer, file.id, "둘째");
    if (trashed) await world.as(writer)("POST", "/items/trash", { ids: [file.id] });
    const answer = await world.as(world.people[name])(...call({ file: file.id, folder: folder.id, first: file.version, version: body.item.version }));
    expect(outcome(answer)).toBe(want[name]);
    expect(JSON.stringify(answer.body)).not.toContain("/drive/");
  });
});

test("모든 경로가 표에 있다", () => {
  const routes = router.stack
    .filter((layer) => layer.route)
    .flatMap(({ route }) => Object.keys(route.methods).map((method) => `${method.toUpperCase()} ${route.path}`));
  expect(routes.sort()).toEqual(Object.keys(TABLE).sort());
});

test("로그인하지 않으면 401, 스위치가 꺼져 있으면 404", async () => {
  expect((await world.as(null)("GET", "/items?space=me")).status).toBe(401);
  academy.doc.driveEnabled = false;
  expect((await world.as(world.people.writer)("GET", "/items?space=me")).status).toBe(404);
});

describe("내 자료", () => {
  test("학교 관리자를 포함해 누구도 남의 내 자료를 보지 못하고, 없는 것과 답이 같다", async () => {
    const mine = await world.upload(world.people.writer, "일기.txt");
    const missing = String(world.oid());
    for (const name of ["manager", "creator", "admin", "other", "parent"]) {
      const as = world.as(world.people[name]);
      // 머리글에는 보낸 시각(초)이 있어 두 답이 초를 넘기면 다르다. 받는 사람이 구별할 수 있는 상태와 본문을 견준다.
      const [hidden, none] = [await as("GET", `/items/${mine.id}`), await as("GET", `/items/${missing}`)];
      expect([hidden.status, hidden.text]).toEqual([none.status, none.text]);
      expect((await as("GET", `/items/${mine.id}/signed`)).status).toBe(404);
      expect((await as("GET", `/items?space=${world.people.writer._id}`)).status).toBe(404);
      const { body } = await as("GET", `/search?school=${world.school._id}&q=일기`);
      expect(body.items).toEqual([]);
    }
  });

  test("학부모에게는 내 자료가 없고, 읽을 수 있는 보드는 보인다", async () => {
    const as = world.as(world.people.parent);
    expect((await as("GET", "/items?space=me")).status).toBe(404);
    const { body } = await as("GET", `/spaces?school=${world.school._id}`);
    expect(body.me).toBeNull();
    expect(body.boards).toEqual([expect.objectContaining({ id: world.boardId, canWrite: false, canManage: false })]);
  });

  test("학교 관리자는 숫자만 본다", async () => {
    const { writer, manager } = world.people;
    await world.models.User(world.HOME).collection.insertOne({ _id: writer._id, userId: "writer", userName: "쓴이", schools: [{ school: world.school._id }] });
    await world.upload(writer, "비밀 이름.txt", { text: "12345" });
    const { body } = await world.as(manager)("GET", `/usage?school=${world.school._id}`);
    expect(body).toMatchObject({ totalBytes: 5, people: [{ userName: "쓴이", bytes: 5 }] });
    expect(JSON.stringify(body)).not.toContain("비밀");
    await world.models.User(world.HOME).deleteMany({});
  });
});

test("남의 파일이 든 폴더는 버리거나 옮길 수 없고, 보드 관리자는 할 수 있다", async () => {
  const { writer, other, admin } = world.people;
  const space = world.boardId;
  const folder = await world.folder(writer, "함께", { space });
  await world.upload(other, "남의 것.txt", { space, parent: folder.id });
  const ids = [folder.id];
  for (const [path, body] of [["/items/trash", { ids }], ["/items/move", { ids, space: "me" }]]) {
    const answer = await world.as(writer)("POST", path, body);
    expect(answer.body.results[0].message).toBe("DRIVE_OTHERS_INSIDE");
  }
  expect(await world.names(writer)).toEqual([]);
  expect(outcome(await world.as(admin)("POST", "/items/trash", { ids }))).toBe(200);
});

test("보드 목록에 없는 보드에서 학교 관리자가 버린 것도 휴지통에서 되돌린다. 남이 버린 것은 나오지 않는다", async () => {
  const { manager, writer } = world.people;
  const space = world.boardId;
  const [mine, others] = [await world.upload(writer, "a.txt", { space }), await world.upload(writer, "b.txt", { space })];
  const as = world.as(manager);
  expect((await as("GET", `/spaces?school=${world.school._id}`)).body.boards).toEqual([]);
  await as("POST", "/items/trash", { ids: [mine.id] });
  await world.as(writer)("POST", "/items/trash", { ids: [others.id] });
  const { body } = await world.as(manager)("GET", `/trash?school=${world.school._id}`);
  expect(body.items).toEqual([expect.objectContaining({ id: mine.id, spaceName: "시험 보드", can: { change: false, restore: true, purge: true } })]);
});

test("쓸 수 없게 된 사람은 자기가 만든 것도 바꾸지 못한다", async () => {
  const { writer } = world.people;
  const file = await world.upload(writer, "a.txt", { space: world.boardId });
  await world.models.Board(world.HOME).updateOne({ _id: world.board._id }, { $set: { [`altBoardRole.${writer._id}`]: "respondent" } });
  expect((await world.as(writer)("PATCH", `/items/${file.id}`, { name: "b" })).status).toBe(403);
});

describe("함께 편집", () => {
  const board = { get space() { return world.boardId; } };

  test("켜면 쓰는 사람은 내용만 고친다. 이름·이동·버리기·켜고 끄기는 그대로 만든 사람과 관리자의 일이다", async () => {
    const { writer, other, reader } = world.people;
    const file = await world.upload(writer, "a.txt", { space: board.space });
    expect((await world.as(other)("PATCH", `/items/${file.id}`, { coEdit: true })).status).toBe(403);
    expect((await world.as(writer)("PATCH", `/items/${file.id}`, { coEdit: true })).body.item).toMatchObject({ coEdit: true });

    const as = world.as(other);
    expect((await as("GET", `/items/${file.id}`)).body.item).toMatchObject({ coEdit: true, can: { change: false, edit: true } });
    expect((await world.save(other, file.id, "함께")).status).toBe(200);
    expect((await as("GET", `/items/${file.id}/versions`)).body.versions).toHaveLength(2);
    expect((await as("PATCH", `/items/${file.id}`, { name: "b" })).status).toBe(403);
    expect((await as("PATCH", `/items/${file.id}`, { coEdit: false })).status).toBe(403);
    expect(outcome(await as("POST", "/items/trash", { ids: [file.id] }))).toBe(403);
    expect((await world.save(reader, file.id, "읽는 사람")).status).toBe(403);
  });

  test("내 자료와 폴더에는 없다", async () => {
    const { writer } = world.people;
    const mine = await world.upload(writer, "a.txt");
    const folder = await world.folder(writer, "폴더", { space: board.space });
    for (const { id } of [mine, folder]) expect((await world.as(writer)("PATCH", `/items/${id}`, { coEdit: true })).status).toBe(400);
  });

  test("읽는 사람은 지금 버전만 연다. 옛 버전은 주소를 알아도 열지 못한다", async () => {
    const { writer, reader } = world.people;
    const file = await world.upload(writer, "a.txt", { space: board.space, text: "초안" });
    const { body } = await world.save(writer, file.id, "완성");
    const as = world.as(reader);
    expect((await as("GET", `/items/${file.id}/content?version=${body.item.version}`)).text).toBe("완성");
    for (const path of ["content", "signed"]) expect((await as("GET", `/items/${file.id}/${path}?version=${file.version}`)).status).toBe(403);
  });
});
