import { DEFAULT_RULE, formatDocNo, numberPeriod, readRule, sanitizeRule, takeDocNo } from "../../src/services/docNumber.js";
import { SERVER_ZONES, useServerZone } from "./_serverZones.js";

const PLAIN = { format: "{year}-{no}", digits: 0, startMonth: 1 };
const at = (iso) => new Date(iso);

/** 메모리 셈: 학기별 순번과 쓴 번호 */
const memory = (used = [], start = {}) => {
  const seqs = { ...start };
  const taken = new Set(used);
  return {
    bump: async (_a, _s, period) => (seqs[period] = (seqs[period] || 0) + 1),
    isUsed: async (_a, _s, no) => taken.has(no),
  };
};
const take = (rule, when, store, extra = {}) =>
  takeDocNo({ academyId: "a", schoolId: "s", rule, formTitle: "재학증명서", at: at(when), store, ...extra });

describe.each(SERVER_ZONES)("문서번호의 연도 — 서버 시간대 %s", (serverZone) => {
  useServerZone(serverZone);

  test("서울: 12월 31일 15:00Z부터 새해다(전과 같다)", () => {
    expect(numberPeriod(DEFAULT_RULE, at("2026-12-31T14:59:59.999Z")).year).toBe(2026);
    expect(numberPeriod(DEFAULT_RULE, at("2026-12-31T15:00:00.000Z")).year).toBe(2027);
    expect(numberPeriod(DEFAULT_RULE, at("2026-12-31T15:00:00.000Z"), "Asia/Seoul").year).toBe(2027);
  });

  test("뉴욕: 1월 1일 05:00Z부터 새해다", () => {
    expect(numberPeriod(DEFAULT_RULE, at("2027-01-01T04:59:59.999Z"), "America/New_York").year).toBe(2026);
    expect(numberPeriod(DEFAULT_RULE, at("2027-01-01T05:00:00.000Z"), "America/New_York").year).toBe(2027);
  });

  test("3월에 새로 시작하면 이듬해 2월까지 앞 연도(학년도)다", () => {
    const rule = { ...PLAIN, startMonth: 3 };
    expect(numberPeriod(rule, at("2027-02-28T14:59:00Z"))).toEqual({ year: 2026, period: 2026 });
    expect(numberPeriod(rule, at("2027-02-28T15:00:00Z"))).toEqual({ year: 2027, period: 2027 });
  });

  test("이어 가면 연도는 달력 연도, 셈은 하나다", () => {
    expect(numberPeriod({ ...PLAIN, startMonth: 0 }, at("2027-02-01T00:00:00Z"))).toEqual({ year: 2027, period: 0 });
  });
});

describe("문서번호 규칙", () => {
  test("규칙을 정하지 않은 학교는 전과 같은 번호다", async () => {
    expect(readRule(undefined)).toEqual(DEFAULT_RULE);
    expect(await take(undefined, "2026-06-01T00:00:00Z", memory([], { 2026: 6 }))).toBe("2026-0007");
  });

  test("연도-순번, 0 채우기, 앞뒤 글자, 양식 이름", () => {
    const value = { year: 2024, seq: 206, formTitle: "재학 $& 증명서" };
    expect(formatDocNo(PLAIN, value)).toBe("2024-206");
    expect(formatDocNo({ ...PLAIN, digits: 4 }, value)).toBe("2024-0206");
    expect(formatDocNo({ ...PLAIN, format: "제{year}-{no}호" }, value)).toBe("제2024-206호");
    expect(formatDocNo({ ...PLAIN, format: "{form} {no}" }, value)).toBe("재학 $& 증명서 206");
  });

  test("이미 쓴 번호는 건너뛴다", async () => {
    const store = memory(["2026-1", "2026-2"]);
    expect(await take(PLAIN, "2026-06-01T00:00:00Z", store)).toBe("2026-3");
    expect(await take(PLAIN, "2026-06-01T00:00:00Z", store)).toBe("2026-4");
  });

  test("비는 번호가 끝내 없으면 까닭을 담아 멈춘다", async () => {
    const store = { bump: async () => 1, isUsed: async () => true };
    await expect(take(PLAIN, "2026-06-01T00:00:00Z", store)).rejects.toMatchObject({ code: "DOC_NO_USED", status: 409 });
  });

  test.each([
    [{ ...PLAIN, format: "{year}-" }, "DOC_NO_NEEDS_SEQ"],
    [{ ...PLAIN, format: "{no}-{no}" }, "DOC_NO_NEEDS_SEQ"],
    [{ ...PLAIN, format: "x".repeat(60) + "{no}" }, "DOC_NO_NEEDS_SEQ"],
    [{ ...PLAIN, format: "교무-{no}" }, "DOC_NO_NEEDS_YEAR"],
    [{ ...PLAIN, digits: 9 }, "DOC_NO_RULE_INVALID"],
    [{ ...PLAIN, startMonth: 7 }, "DOC_NO_RULE_INVALID"],
    [undefined, "DOC_NO_NEEDS_SEQ"],
  ])("맞지 않는 규칙 %#", (rule, code) => {
    expect(sanitizeRule(rule)).toMatchObject({ ok: false, code });
  });

  test("이어 가면 연도가 없어도 된다", () => {
    expect(sanitizeRule({ format: " 교무-{no} ", digits: 3, startMonth: 0, extra: 1 })).toEqual({ ok: true, value: { format: "교무-{no}", digits: 3, startMonth: 0 } });
  });
});
