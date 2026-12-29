/** 소유자 「사용량」 한 달 보고서. 메모리 Mongo로 본다. */
jest.mock("../../src/models/Academy.js", () => require("../helpers/driveWorld.js").mockAcademy());

import mongoose from "mongoose";
import { conn } from "../../src/_database/mongodb/index.js";
import { EVAL_ACADEMY, startEvalMongo, stopEvalMongo } from "../../src/alter/eval/mongo.js";
import { AIUsageLog } from "../../src/models/AIUsageLog.js";
import { UsageStat, usageExpiry } from "../../src/models/UsageStat.js";
import { getUsageReport, groupVisits, usageMonth } from "../../src/services/usage/report.js";

const HOME = EVAL_ACADEMY;
const NOW = new Date("2026-12-20T03:00:00Z");
const DECEMBER = usageMonth("", NOW);
const NOVEMBER = usageMonth("2026-11", NOW);
const academy = {
  academyId: HOME,
  academyName: "햇살학교",
  plans: {
    alt: { enabled: true, seasonSeatLimit: 200 },
    shift: { enabled: true, storageLimitBytes: 1000, usedBytes: 610 },
    ctrl: { enabled: true, tokenLimit: 500, usedTokens: 70 },
  },
};
const row = (kind, key, date, count, bytes = 0) => ({ kind, key, date, count, bytes, expiresAt: usageExpiry("2099-01-01") });
const log = (createdAt, more = {}) => ({ user: new mongoose.Types.ObjectId(), userId: "t", userName: "t", model: "m", totalTokens: 10, createdAt, ...more });

let kept;
beforeAll(async () => {
  const connection = await startEvalMongo();
  kept = Object.getOwnPropertyDescriptor(conn, "root");
  conn.root = connection.useDb("usage-root");
});
afterAll(async () => {
  delete conn.root;
  if (kept) Object.defineProperty(conn, "root", kept);
  await stopEvalMongo();
});
beforeEach(() => Promise.all([UsageStat(HOME).deleteMany({}), UsageStat("root").deleteMany({}), AIUsageLog(HOME).deleteMany({})]));

describe("달", () => {
  test("비면 한국 시간 이번 달이고, 앞의 두 달까지 고를 수 있다", () => {
    expect(usageMonth("", new Date("2026-12-31T16:00:00Z"))).toMatchObject({ month: "2027-01", isCurrent: true, firstMonth: "2026-11" });
    expect(NOVEMBER).toMatchObject({ month: "2026-11", isCurrent: false, firstMonth: "2026-10" });
    expect(usageMonth("2026-13", NOW)).toBeNull();
  });
});

test("접속은 봇의 쓰임으로 묶고, 목록에 없는 봇은 그 밖으로 센다", () => {
  const visit = (key, count) => ({ _id: { kind: "visit", key }, count });
  const { visits, bots } = groupVisits([visit("person", 5), visit("other", 1), visit("bot:GPTBot", 3), visit("bot:Yeti", 2), visit("bot:OldBot", 4)]);
  expect(visits).toEqual({ person: 5, ai: 3, search: 2, other: 5 });
  expect(bots).toEqual([
    { name: "GPTBot", purpose: "training", count: 3 },
    { name: "Yeti", purpose: "search", count: 2 },
  ]);
});

describe("한 달 보고서", () => {
  test("이번 달: 그 달의 줄만 더하고, 사용자·저장·AI는 지금 값과 한도다", async () => {
    await UsageStat(HOME).create([
      row("mcp", "a", "2026-12-01", 3),
      row("mcp", "b", "2026-12-31", 4),
      row("mcp", "a", "2026-11-30", 9),
      row("file", "drive", "2026-12-02", 2, 500),
      row("file", "chat", "2026-12-03", 1, 40),
      row("user", "u", "2026-12-03", 99, 99),
      row("visit", "person", "2026-12-04", 6),
      row("visit", "bot:GPTBot", "2026-12-04", 2),
    ]);
    await UsageStat("root").create([row("visit", "bot:GPTBot", "2026-12-04", 5)]);
    const report = await getUsageReport([academy], DECEMBER, false);
    expect(report).toEqual({
      month: "2026-12",
      firstMonth: "2026-10",
      academies: [
        {
          academyId: HOME,
          academyName: "햇살학교",
          seats: { used: 0, limit: 200 },
          storage: { used: 610, limit: 1000 },
          files: { used: 540, limit: null },
          ai: { used: 70, limit: 500 },
          mcp: { used: 7, limit: null },
          visits: { person: 6, ai: 2, search: 0, other: 0 },
        },
      ],
      failed: [],
      unknownVisits: { person: 0, ai: 5, search: 0, other: 0 },
      bots: [{ name: "GPTBot", purpose: "training", count: 7 }],
    });
  });

  test("지난달: 지금 값뿐인 것은 비우고, AI는 기본 키 기록을 더한다", async () => {
    await AIUsageLog(HOME).create([
      log("2026-10-31T15:00:00Z", { altTokens: 30, keySource: "platform" }),
      log("2026-11-10T00:00:00Z"),
      log("2026-11-10T00:00:00Z", { keySource: "academy" }),
      log("2026-11-10T00:00:00Z", { provider: "mcp" }),
      log("2026-11-30T15:00:00Z"),
    ]);
    const { academies } = await getUsageReport([academy], NOVEMBER, false);
    expect(academies[0]).toMatchObject({ seats: { used: null }, storage: { used: null }, ai: { used: 40, limit: 500 } });
  });

  test("기록을 켜지 않았으면 파일 전송과 접속은 0이 아니라 없음이다", async () => {
    const off = await getUsageReport([academy], DECEMBER, false);
    expect(off.academies[0]).toMatchObject({ files: { used: null }, visits: null, mcp: { used: 0 } });
    expect(off.unknownVisits).toBeNull();
    const on = await getUsageReport([academy], DECEMBER, true);
    expect(on.academies[0]).toMatchObject({ files: { used: 0 }, visits: { person: 0, ai: 0, search: 0, other: 0 } });
  });

  test("읽지 못한 학원은 이름만 알리고 나머지는 보인다", async () => {
    const report = await getUsageReport([academy, { academyId: "gone", academyName: "없는학교" }], DECEMBER, false);
    expect(report.academies.map(({ academyId }) => academyId)).toEqual([HOME]);
    expect(report.failed).toEqual(["없는학교"]);
  });
});
