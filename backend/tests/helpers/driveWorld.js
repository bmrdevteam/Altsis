/**
 * 자료 드라이브 시험이 함께 쓰는 자리: 메모리 Mongo, 가짜 S3·Redis, 진짜 라우터를 얹은 서버.
 *
 *   jest.mock("../../src/_s3/fileBucket.js", () => require("../helpers/driveWorld.js").mockBucket());
 *   jest.mock("../../src/_database/redis/index.js", () => require("../helpers/driveWorld.js").mockRedis());
 *   jest.mock("../../src/models/Academy.js", () => require("../helpers/driveWorld.js").mockAcademy());
 *   const world = driveWorld();
 */
import http from "http";
import { Readable } from "stream";

/** 가짜 S3. files는 키 → 글, fail은 다음 복사·쓰기를 실패시키고, meanwhile은 파일을 받는 동안 한 번 일어나는 일이다. */
export const s3 = { files: new Map(), fail: null, meanwhile: null, metadata: new Map(), storedAt: new Map() };
/** 시험이 「오래전에 저장한 파일」을 만들 때 storedAt을 바꾼다. 없으면 지금이다. */
const PAGE = 2;
const later = (work) => ({ promise: async () => work() });
const failing = (name) => {
  if (s3.fail === name) throw new Error(`s3 ${name} failed`);
};

export const mockBucket = () => ({
  fileBucket: "bucket",
  fileS3: {
    // 한 쪽에 몇 개만 준다: 뒤쪽을 빠뜨리는 코드가 드러난다
    listObjectsV2: ({ Prefix, Delimiter, ContinuationToken = 0 }) =>
      later(() => {
        if (Delimiter) {
          const folders = [...s3.files.keys()].filter((key) => key.startsWith(Prefix)).map((key) => key.slice(0, key.indexOf(Delimiter, Prefix.length) + 1));
          return { CommonPrefixes: [...new Set(folders)].map((folder) => ({ Prefix: folder })) };
        }
        const keys = [...s3.files.keys()].filter((key) => key.startsWith(Prefix)).sort();
        const end = ContinuationToken + PAGE;
        return {
          Contents: keys.slice(ContinuationToken, end).map((Key) => ({ Key, LastModified: s3.storedAt.get(Key) ?? new Date() })),
          IsTruncated: end < keys.length,
          NextContinuationToken: end,
        };
      }),
    deleteObject: ({ Key }) => later(() => void s3.files.delete(Key)),
    upload: ({ Key, Body, Metadata }) =>
      later(async () => {
        if (Metadata) s3.metadata.set(Key, Metadata);
        const chunks = [];
        for await (const chunk of typeof Body === "string" ? [Buffer.from(Body)] : Body) chunks.push(chunk);
        failing("upload");
        await s3.meanwhile?.();
        s3.files.set(Key, Buffer.concat(chunks).toString());
      }),
    copyObject: ({ CopySource, Key }) =>
      later(() => {
        failing("copy");
        const from = decodeURIComponent(CopySource).replace(/^bucket\//, "");
        if (!s3.files.has(from)) throw Object.assign(new Error("NoSuchKey"), { statusCode: 404 });
        s3.files.set(Key, s3.files.get(from));
      }),
    getObject: ({ Key }) => ({
      promise: async () => {
        if (!s3.files.has(Key)) throw Object.assign(new Error("NoSuchKey"), { statusCode: 404 });
        return { Body: Buffer.from(s3.files.get(Key)) };
      },
      createReadStream: () => {
        const file = s3.files.get(Key);
        return new Readable({
          read() {
            if (file === undefined) this.destroy(new Error("NoSuchKey"));
            else {
              if (file) this.push(Buffer.from(file));
              this.push(null);
            }
          },
        });
      },
    }),
    headObject: ({ Key }) =>
      later(() => {
        if (!s3.files.has(Key)) throw Object.assign(new Error("NotFound"), { statusCode: 404 });
        return { ContentLength: Buffer.byteLength(s3.files.get(Key)), Metadata: s3.metadata.get(Key) ?? {} };
      }),
    deleteObjects: ({ Delete }) =>
      later(() => {
        failing("delete");
        Delete.Objects.forEach(({ Key }) => s3.files.delete(Key));
        return {};
      }),
  },
  signUrl: (key, name) => ({ preSignedUrl: `https://files.test/download?name=${encodeURIComponent(name)}` }),
  signUrlForView: () => "https://files.test/view",
});

const redis = new Map();
export const redisFail = { eval: false };
export const mockRedis = () => ({
  isConnected: true,
  client: {
    v4: {
      set: async (key, value, { NX } = {}) => {
        if (NX && redis.has(key)) return null;
        redis.set(key, value);
        return "OK";
      },
      get: async (key) => redis.get(key) ?? null,
      eval: async (_script, { keys, arguments: [token] }) => {
        if (redisFail.eval) throw new Error("redis down");
        return redis.get(keys[0]) === token && redis.delete(keys[0]) ? 1 : 0;
      },
    },
  },
});

/** 학원 문서 하나. 용량을 더하고 뺀 것이 usedBytes에 남는다. */
export const academy = { doc: null };
export const mockAcademy = () => ({
  Academy: {
    // 기다려도 되고 .select().lean()을 이어도 되는 조회
    findOne: () => Object.assign(Promise.resolve(academy.doc), { select: () => ({ lean: async () => academy.doc }) }),
    updateOne: async (_query, { $inc }) => {
      academy.doc.plans.shift.usedBytes += $inc["plans.shift.usedBytes"];
    },
  },
});

export const driveWorld = () => {
  const { startEvalMongo, stopEvalMongo, EVAL_ACADEMY: HOME } = require("../../src/alter/eval/mongo.js");
  const models = require("../../src/models/index.js");
  const { oid } = require("./packWorld.js");
  const { Board, DriveItem, DriveVersion, Registration, School } = models;
  const world = { HOME, models };
  let server;
  let current = null;

  beforeAll(async () => {
    await startEvalMongo();
    await Promise.all([DriveItem(HOME).init(), DriveVersion(HOME).init()]);
    const express = require("express");
    const { router } = require("../../src/routes/drive.js");
    const { parentGuard } = require("../../src/middleware/parentGuard.js");
    const app = express();
    app.use(express.json());
    app.use((req, _res, next) => {
      req.user = current;
      req.isAuthenticated = () => Boolean(current);
      next();
    });
    app.use("/api", parentGuard);
    app.use("/api/drive", router);
    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  });
  afterAll(async () => {
    await require("../../src/services/drive/text.js").textSettled();
    await new Promise((resolve) => server.close(resolve));
    await stopEvalMongo();
  });

  beforeEach(async () => {
    for (const model of [Board, DriveItem, DriveVersion, Registration, School]) await model(HOME).deleteMany({});
    s3.files.clear();
    s3.metadata.clear();
    s3.storedAt.clear();
    s3.fail = null;
    s3.meanwhile = null;
    redis.clear();
    academy.doc = {
      academyId: HOME,
      driveEnabled: true,
      boardEnabled: true,
      chatEnabled: true,
      plans: { shift: { enabled: true, storageLimitBytes: null, usedBytes: 0, usageSyncedAt: new Date() } },
    };
    const { insertedId } = await School(HOME).collection.insertOne({ schoolId: "samplehs", schoolName: "시험학교" });
    const school = { _id: insertedId, schoolId: "samplehs", schoolName: "시험학교" };
    world.school = school;
    const account = (name, auth) => ({
      _id: oid(),
      academyId: HOME,
      userId: name,
      userName: `시험 ${name}`,
      auth,
      schools: [{ school: school._id, schoolId: school.schoolId, schoolAuth: auth }],
    });
    const member = (name) => account(name, "member");
    world.people = {
      manager: account("manager", "manager"),
      creator: member("creator"),
      admin: member("admin"),
      writer: member("writer"),
      other: member("other"),
      reader: member("reader"),
      outsider: member("outsider"),
      parent: { ...member("parent"), isParent: true },
    };
    const { creator, admin, writer, other, reader, parent } = world.people;
    world.board = await Board(HOME).create({
      school: school._id,
      schoolId: school.schoolId,
      schoolName: school.schoolName,
      name: "시험 보드",
      slug: "sample",
      creator: creator._id,
      creatorId: creator.userId,
      creatorName: creator.userName,
      altBoardRole: { [admin._id]: "admin", [writer._id]: "writer", [other._id]: "writer" },
      members: { groups: {}, users: [reader, parent].map(({ _id, userId, userName }) => ({ user: _id, userId, userName })) },
    });
    world.boardId = String(world.board._id);
  });

  /** 그 사람으로 부른다. body가 글이면 파일로 보낸다. */
  world.as = (user) => async (method, path, body) => {
    current = user;
    const file = typeof body === "string" || Buffer.isBuffer(body);
    const res = await fetch(`http://127.0.0.1:${server.address().port}/api/drive${path}`, {
      method,
      ...(body === undefined ? {} : { body: file ? body : JSON.stringify(body), headers: { "Content-Type": file ? "application/octet-stream" : "application/json" } }),
    });
    const text = await res.text();
    let answer = {};
    try {
      answer = JSON.parse(text);
    } catch {
      // 파일 내용은 JSON이 아니다. text로 본다.
    }
    return { status: res.status, body: answer, text, headers: res.headers };
  };
  const made = ({ status, body }) => {
    if (status !== 200) throw new Error(`${status} ${body.message}`);
    return body.item;
  };
  const at = (space, parent) => `space=${space}${parent ? `&parent=${parent}` : ""}`;
  world.upload = async (user, name, { space = "me", parent, text = "내용" } = {}) =>
    made(await world.as(user)("POST", `/files?${at(space, parent)}&name=${encodeURIComponent(name)}`, text));
  world.folder = async (user, name, { space = "me", parent } = {}) => made(await world.as(user)("POST", "/folders", { space, parent, name }));
  world.names = async (user, { space = "me", parent } = {}) => {
    const { body } = await world.as(user)("GET", `/items?${at(space, parent)}&sort=name`);
    return body.items?.map((item) => item.name);
  };
  /** 편집기에서 저장한다. base를 주지 않으면 지금 버전 위에 저장한다. */
  world.save = async (user, id, text, { base, lost, over } = {}) => {
    const as = world.as(user);
    const from = base ?? (await as("GET", `/items/${id}`)).body.item?.version;
    return as("PUT", `/items/${id}/content?base=${from}${lost ? `&lost=${lost}` : ""}${over ? "&over=1" : ""}`, text);
  };
  world.oid = oid;
  return world;
};
