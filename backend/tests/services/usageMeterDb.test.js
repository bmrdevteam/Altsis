/** 사용량을 모았다가 데이터베이스에 더하는 것. 메모리 Mongo로 본다. */
jest.mock("../../src/models/Academy.js", () => require("../helpers/driveWorld.js").mockAcademy());

import { EventEmitter } from "events";
import mongoose from "mongoose";
import { EVAL_ACADEMY, startEvalMongo, stopEvalMongo } from "../../src/alter/eval/mongo.js";
import { requestTracker } from "../../src/middleware/requestTracker.js";
import { RequestStat } from "../../src/models/RequestStat.js";
import { UsageStat } from "../../src/models/UsageStat.js";
import { flushUsage, recordMcpCall, recordRequest } from "../../src/services/usage/meter.js";

const HOME = EVAL_ACADEMY;
const NOON = Date.parse("2026-12-29T12:00:00Z");
const teacher = new mongoose.Types.ObjectId();
const request = (more = {}) => ({ academyId: HOME, user: teacher, userId: "teacher01", ms: 100, dataIn: 10, dataOut: 1000, ...more });
const rows = (filter) => UsageStat(HOME).find(filter).sort({ key: 1 }).lean();

beforeAll(async () => {
  await startEvalMongo();
  await UsageStat(HOME).init();
});
afterAll(stopEvalMongo);
beforeEach(async () => {
  await flushUsage();
  await RequestStat(HOME).deleteMany({});
  await UsageStat(HOME).deleteMany({});
});

describe("모아서 더하기", () => {
  test("비울 때마다 하루 합계와 계정별 줄에 더해진다", async () => {
    recordRequest(request(), NOON);
    recordRequest(request({ user: new mongoose.Types.ObjectId(), userId: "student01" }), NOON);
    await flushUsage(NOON);
    recordRequest(request(), NOON + 11_000);
    await flushUsage(NOON + 11_000);
    expect(await RequestStat(HOME).findOne({ date: "2026-12-29" }).lean()).toMatchObject({
      requests: 3,
      totalResponseTime: 300,
      dataOut: 3000,
      uniqueUsers: ["teacher01", "student01"],
    });
    // 두 번으로 나눠 비워도 1분에 부른 수는 이어서 센다
    expect(await rows({ key: String(teacher) })).toMatchObject([{ kind: "user", count: 2, bytes: 2000, peak: 2 }]);
  });

  test("MCP는 연결마다 세고 화면 요청 합계에는 넣지 않는다", async () => {
    const call = { academyId: HOME, connection: "oauth:1", user: teacher, name: "Claude", dataOut: 50 };
    recordMcpCall(call, NOON);
    recordMcpCall(call, NOON + 61_000);
    await flushUsage(NOON);
    expect(await rows({ kind: "mcp" })).toMatchObject([{ key: "oauth:1", name: "Claude", user: teacher, count: 2, bytes: 100, peak: 1 }]);
    expect(await RequestStat(HOME).countDocuments()).toBe(0);
  });

  test("그사이 지운 학원의 것은 버린다", async () => {
    recordRequest(request({ academyId: "gone" }), NOON);
    await expect(flushUsage(NOON)).resolves.toBeUndefined();
  });
});

describe("요청 하나를 세는 자리", () => {
  const finish = async (req) => {
    const res = Object.assign(new EventEmitter(), { locals: { bodyBytes: "700" }, get: () => undefined });
    requestTracker({ get: () => undefined, ...req }, res, () => {});
    res.emit("finish");
    await flushUsage();
  };

  test("MCP는 토큰을 확인한 곳이 남긴 연결로, 화면은 로그인한 계정으로 센다", async () => {
    await finish({ user: { academyId: HOME, _id: teacher, userId: "teacher01" } });
    await finish({ mcpCaller: { academyId: HOME, connection: "t1", user: teacher, name: "토큰" } });
    await finish({});
    expect(await rows({ kind: "user" })).toMatchObject([{ key: String(teacher), bytes: 700, count: 1 }]);
    expect(await rows({ kind: "mcp" })).toMatchObject([{ key: "t1", bytes: 700, count: 1 }]);
    expect(await UsageStat(HOME).countDocuments()).toBe(2);
  });
});
