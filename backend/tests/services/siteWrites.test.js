/** 공개 웹사이트 쓰기: 한도에 걸리면 지금 보이는 파일이 그대로 남고, 용량은 늘고 준 만큼만 바뀐다. */
var mockS3 = { files: new Map(), failOn: "" };
var mockAcademy = {};

const mockLater = (work) => ({ promise: async () => work() });
jest.mock("../../src/_s3/fileBucket.js", () => ({
  fileBucket: "bucket",
  fileS3: {
    // 한 쪽에 두 개만 준다: 뒤쪽을 빠뜨리는 코드가 드러난다
    listObjectsV2: ({ Prefix, ContinuationToken = 0 }) =>
      mockLater(() => {
        const keys = [...mockS3.files.keys()].filter((key) => key.startsWith(Prefix)).sort();
        const end = ContinuationToken + 2;
        return {
          Contents: keys.slice(ContinuationToken, end).map((Key) => ({ Key, Size: mockS3.files.get(Key).length })),
          IsTruncated: end < keys.length,
          NextContinuationToken: end,
        };
      }),
    putObject: ({ Key, Body }) =>
      mockLater(() => {
        if (mockS3.failOn && Key.endsWith(mockS3.failOn)) throw new Error("s3 down");
        mockS3.files.set(Key, Buffer.from(Body));
      }),
    copyObject: ({ CopySource, Key }) => mockLater(() => mockS3.files.set(Key, mockS3.files.get(decodeURIComponent(CopySource).replace("bucket/", "")))),
    deleteObject: ({ Key }) => mockLater(() => mockS3.files.delete(Key)),
    deleteObjects: ({ Delete }) =>
      mockLater(() => {
        Delete.Objects.forEach(({ Key }) => mockS3.files.delete(Key));
        return {};
      }),
    headObject: ({ Key }) =>
      mockLater(() => {
        if (!mockS3.files.has(Key)) throw Object.assign(new Error("NotFound"), { statusCode: 404 });
        return { ContentLength: mockS3.files.get(Key).length };
      }),
  },
}));
jest.mock("../../src/_s3/profileBucket.js", () => ({ profileBucket: "profile", profileS3: {} }));
jest.mock("../../src/models/index.js", () => ({
  Academy: {
    findOne: async () => mockAcademy,
    updateOne: async (_query, { $inc }) => {
      mockAcademy.plans.shift.usedBytes += $inc["plans.shift.usedBytes"];
    },
  },
}));
jest.mock("../../src/services/ctrlUsageNotice.js", () => ({ notifyCtrlUsage: async () => {} }));
jest.mock("../../src/log/logger.js", () => ({ logger: { error: () => {}, warn: () => {}, info: () => {} } }));

jest.mock("../../src/_s3/siteMulter.js", () => ({
  siteMulter: { single: () => (_req, _res, next) => next() },
  siteZipMulter: { single: () => (_req, _res, next) => next() },
}));
jest.mock("../../src/utils/academyScope.js", () => ({ canManageAcademy: () => true }));

import { moveFile, putContent, uploadFile } from "../../src/controllers/sites.js";
import { STORAGE_LIMIT } from "../../src/messages/index.js";
import { MAX_FILE_COUNT, MAX_TOTAL_BYTES } from "../../src/services/sitePath.js";
import { moveSiteObject } from "../../src/services/siteFiles.js";
import { removeSitePath, writeSiteFiles } from "../../src/services/siteWrites.js";

const HOME = "acad";
const read = (path) => mockS3.files.get(`${HOME}/site/${path}`)?.toString();
const put = (path, text) => mockS3.files.set(`${HOME}/site/${path}`, Buffer.from(text));
const write = (files) => writeSiteFiles(mockAcademy, Object.entries(files).map(([path, text]) => ({ path, body: Buffer.from(text) })));
const used = () => mockAcademy.plans.shift.usedBytes;

beforeEach(() => {
  mockS3.files.clear();
  mockS3.failOn = "";
  mockAcademy = {
    academyId: HOME,
    plans: { shift: { enabled: true, storageLimitBytes: 100, usedBytes: 90, usageSyncedAt: new Date() } },
  };
  put("index.html", "처음 글");
});

describe("한도에 걸린 쓰기", () => {
  test("학원 용량이 차면 같은 이름으로 올려도 원래 파일이 남는다", async () => {
    await expect(write({ "index.html": "x".repeat(50) })).rejects.toMatchObject({ code: STORAGE_LIMIT });
    expect(read("index.html")).toBe("처음 글");
    expect(used()).toBe(90);
  });

  test("사이트 용량 한도를 넘어도 원래 파일이 남는다", async () => {
    mockAcademy.plans.shift.storageLimitBytes = null;
    await expect(write({ "index.html": "x".repeat(MAX_TOTAL_BYTES + 1) })).rejects.toMatchObject({ code: "SITE_SIZE_LIMIT" });
    expect(read("index.html")).toBe("처음 글");
  });

  test("파일 수 한도: 새 파일은 막고, 있는 파일은 바꿀 수 있다", async () => {
    mockAcademy.plans.shift.storageLimitBytes = null;
    for (let at = 1; at < MAX_FILE_COUNT; at += 1) put(`p${at}.html`, "x");
    await expect(write({ "new.html": "x" })).rejects.toMatchObject({ code: "SITE_FILE_LIMIT" });
    await write({ "index.html": "새 글" });
    expect(read("index.html")).toBe("새 글");
  });

  test("이미 용량이 찬 학원도 파일을 줄일 수 있다", async () => {
    mockAcademy.plans.shift.usedBytes = 150;
    await write({ "index.html": "a" });
    expect(read("index.html")).toBe("a");
    expect(used()).toBe(150 - Buffer.byteLength("처음 글") + 1);
  });
});

describe("용량 세기", () => {
  test("덮어쓰면 늘어난 만큼만 넣는다", async () => {
    const before = Buffer.byteLength("처음 글");
    await write({ "index.html": "x".repeat(before + 3) });
    expect(used()).toBe(93);
  });

  test("여러 파일 중간에 실패하면 쓴 것만 센다", async () => {
    mockS3.failOn = "b.html";
    await expect(write({ "a.html": "123", "b.html": "4567" })).rejects.toThrow("s3 down");
    expect(used()).toBe(93);
  });

  test("파일과 폴더를 지우면 돌려준다", async () => {
    await write({ "img/a.txt": "123", "img/b.txt": "45", "img/c.txt": "6" });
    expect(used()).toBe(96);
    expect(await removeSitePath(HOME, "img", { recursive: true })).toEqual({ deleted: 3 });
    expect(used()).toBe(90);
    await removeSitePath(HOME, "index.html");
    expect(used()).toBe(90 - Buffer.byteLength("처음 글"));
    expect(mockS3.files.size).toBe(0);
  });
});

test("이름을 바꿀 때 같은 이름의 파일을 덮어쓰지 않는다", async () => {
  put("draft.html", "초안");
  await expect(moveSiteObject(HOME, "draft.html", "index.html")).rejects.toMatchObject({ code: "SITE_FILE_EXISTS" });
  expect(read("index.html")).toBe("처음 글");
  expect(read("draft.html")).toBe("초안");
  await moveSiteObject(HOME, "draft.html", "about.html");
  expect(read("about.html")).toBe("초안");
  expect(read("draft.html")).toBeUndefined();
});

describe("사이트 관리 요청", () => {
  const call = (handler, req) =>
    new Promise((resolve) => {
      const res = { status: (code) => ((res.code = code), res), send: (body) => resolve({ status: res.code, body }) };
      handler({ params: { academyId: HOME }, user: {}, ...req }, res);
    });
  const upload = (path, text) =>
    call(uploadFile, { file: { buffer: Buffer.from(text), size: Buffer.byteLength(text) }, tmp: { relativePath: path } });
  beforeEach(() => {
    mockAcademy.sitePublishEnabled = true;
  });

  test("올리기: 한도 안이면 바꾸고, 넘으면 오류만 답한다", async () => {
    expect(await upload("index.html", "새 글")).toMatchObject({ status: 200, body: { path: "index.html", contentType: "text/html; charset=utf-8" } });
    expect(await upload("index.html", "x".repeat(50))).toEqual({ status: 403, body: { message: STORAGE_LIMIT } });
    expect(read("index.html")).toBe("새 글");
  });

  test("편집 저장과 이름 바꾸기", async () => {
    expect(await call(putContent, { body: { path: "a.css", content: "b{}" } })).toEqual({ status: 200, body: { path: "a.css" } });
    expect(await call(moveFile, { body: { from: "a.css", to: "index.html" } })).toMatchObject({ status: 409, body: { code: "SITE_FILE_EXISTS" } });
    expect(read("index.html")).toBe("처음 글");
  });
});
