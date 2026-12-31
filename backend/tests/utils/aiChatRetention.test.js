/** AI 대화 보관 기간의 셈: 정하지 않았거나 모르는 값이면 언제나 「계속」이다. */
import fs from "fs";
import path from "path";
import { addMonths, isRetentionServer, nextRetention, retentionCutoff, retentionExpiry, retentionRule } from "../../src/utils/aiChatRetention.js";

const day = (text) => new Date(`${text}T00:00:00Z`);
const now = day("2027-06-30");
const old = day("2020-01-01");

test.each([
  ["값 없음", undefined],
  ["빈 값", {}],
  ["계속", { months: 0, since: old }],
  ["모르는 기간", { months: 1, since: old }],
  ["글자", { months: "6", since: old }],
  ["정한 때 없음", { months: 6 }],
  ["잘못된 때", { months: 6, since: "언젠가" }],
])("%s이면 아무것도 지우지 않는다", (_name, raw) => {
  expect(retentionRule(raw)).toBeNull();
  expect(retentionCutoff(raw, now)).toBeNull();
  expect(retentionExpiry(raw, old, now)).toBeNull();
});

test("정하고 30일이 지나야 지우기 시작한다", () => {
  expect(retentionCutoff({ months: 12, since: day("2027-06-10") }, now)).toBeNull();
  expect(retentionCutoff({ months: 12, since: day("2027-05-31") }, now)).toEqual(day("2026-06-30"));
});

test("없는 날은 그달의 마지막 날로 맞춘다", () => {
  expect(addMonths(day("2026-08-31"), 6)).toEqual(day("2027-02-28"));
  expect(addMonths(day("2027-03-31"), -6)).toEqual(day("2026-09-30"));
});

test("지워질 날은 30일 안일 때만 알리고, 알린 날보다 먼저 지우지 않는다", () => {
  const rule = { months: 6, since: old };
  expect(retentionExpiry(rule, day("2027-01-10"), now)).toEqual(day("2027-07-10"));
  expect(retentionExpiry(rule, day("2027-03-01"), now)).toBeNull();
  expect(retentionExpiry({ months: 6, since: day("2027-06-20") }, old, now)).toEqual(day("2027-07-20"));
  for (let i = 0; i < 400; i += 1) {
    const last = new Date(day("2026-01-01").getTime() + i * 864e5);
    const end = addMonths(last, 6);
    expect(retentionCutoff(rule, new Date(end.getTime() - 1)) < last).toBe(true);
  }
});

test("같은 기간을 다시 골라도 정한 때는 그대로고, 0이면 「계속」으로 돌아간다", () => {
  const first = nextRetention(undefined, { alter: 12 }, old);
  expect(first).toEqual({ alter: { months: 12, since: old } });
  expect(nextRetention(first, { alter: 12, formChat: 36 }, now)).toEqual({ alter: { months: 12, since: old }, formChat: { months: 36, since: now } });
  expect(nextRetention(first, { alter: 6 }, now)).toEqual({ alter: { months: 6, since: now } });
  expect(nextRetention(first, { alter: 0 }, now)).toBeUndefined();
  expect(nextRetention(first, { alter: "6" }, now)).toBeUndefined();
});

describe("지우는 서버", () => {
  const kept = process.env.AI_CHAT_RETENTION;
  afterEach(() => {
    if (kept === undefined) delete process.env.AI_CHAT_RETENTION;
    else process.env.AI_CHAT_RETENTION = kept;
  });

  test("켜 두지 않은 서버는 지우지 않는다", () => {
    delete process.env.AI_CHAT_RETENTION;
    expect(isRetentionServer()).toBe(false);
    process.env.AI_CHAT_RETENTION = "on";
    expect(isRetentionServer()).toBe(true);
  });

  test("운영과 같은 DB를 쓰는 시험 서버의 배포에는 켜는 값이 없다", () => {
    const workflow = (name) => fs.readFileSync(path.resolve(__dirname, "../../../.github/workflows", name), "utf8");
    expect(workflow("test-backend-pipeline.yml")).not.toContain("AI_CHAT_RETENTION");
    expect(workflow("backend-pipeline.yml")).toContain("AI_CHAT_RETENTION=on");
  });
});
