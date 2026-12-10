/**
 * 기간의 끝을 읽는 법과 시각을 보여 주는 법. 서버가 어느 시간대에서 돌든 결과가 같아야 한다.
 */
import { RANGE_ERROR, seoulRangeEdge, seoulStamp } from "../wallTime.js";

const SERVER_ZONES = ["UTC", "Asia/Seoul", "America/Los_Angeles"];

describe.each(SERVER_ZONES)("서버 시간대 %s", (zone) => {
  const before = process.env.TZ;

  beforeAll(() => {
    process.env.TZ = zone;
  });

  afterAll(() => {
    if (before === undefined) delete process.env.TZ;
    else process.env.TZ = before;
  });

  const iso = (value, edge) => seoulRangeEdge(value, edge)?.toISOString();

  test("날짜만 오면 한국 시간 그날 0시부터 그날의 마지막 순간까지다", () => {
    expect(iso("2026-12-12", "start")).toBe("2026-12-11T15:00:00.000Z");
    expect(iso("2026-12-12", "end")).toBe("2026-12-12T14:59:59.999Z");
    expect(iso(" 2026-01-01 ", "start")).toBe("2025-12-31T15:00:00.000Z");
  });

  test("시간대가 없는 시각은 한국 시간으로 읽고 초는 버린다", () => {
    expect(iso("2026-12-12 14:00", "start")).toBe("2026-12-12T05:00:00.000Z");
    expect(iso("2026-12-12T14:00", "end")).toBe("2026-12-12T05:00:00.000Z");
    expect(iso("2026-12-12T00:30:45", "start")).toBe("2026-12-11T15:30:00.000Z");
    expect(iso("2026-12-12T08:00:00.000", "start")).toBe("2026-12-11T23:00:00.000Z");
  });

  test("시간대가 붙은 시각은 적힌 그대로 읽는다", () => {
    expect(iso("2026-12-12T05:00:00.000Z", "start")).toBe("2026-12-12T05:00:00.000Z");
    expect(iso("2026-12-12T14:00:00+09:00", "end")).toBe("2026-12-12T05:00:00.000Z");
    expect(iso("2026-12-12T00:00:00-0500", "start")).toBe("2026-12-12T05:00:00.000Z");
    expect(iso("2026-12-12 14:00+09:00", "start")).toBe("2026-12-12T05:00:00.000Z");
    expect(iso("2026-12-12t05:00:30.250z", "end")).toBe("2026-12-12T05:00:30.250Z");
  });

  test("없는 날짜와 서버 시간대에 따라 달리 읽히는 모양은 받지 않는다", () => {
    for (const value of [
      "",
      null,
      undefined,
      "2026-02-30",
      "2026-13-01",
      "2026-12-12 25:00",
      "Dec 12, 2026",
      "2026/12/12",
      "12-12-2026",
      "2026-02-30T00:00:00Z",
      "2026-12-12T05",
      "내일",
      "2026-12-12T05:00:00.000Zzz",
      "9".repeat(41),
    ]) {
      expect(seoulRangeEdge(value, "start")).toBeNull();
      expect(seoulRangeEdge(value, "end")).toBeNull();
    }
  });

  test("저장된 시각은 한국 시간 글로, 종일 일정은 날짜만 보여 준다", () => {
    expect(seoulStamp(new Date("2026-12-12T05:00:00Z"))).toBe("2026-12-12 14:00");
    // UTC로는 전날이지만 한국에서는 다음 날 아침이다.
    expect(seoulStamp("2026-12-11T23:30:00.000Z")).toBe("2026-12-12 08:30");
    expect(seoulStamp(new Date("2026-12-12T15:00:00Z"))).toBe("2026-12-13 00:00");
    // 종일 일정은 그 날짜의 UTC 자정에 저장한다.
    expect(seoulStamp(new Date("2026-12-12T00:00:00Z"), true)).toBe("2026-12-12");
  });

  test("값이 없거나 읽을 수 없으면 시각을 지어내지 않는다", () => {
    expect(seoulStamp(null)).toBeUndefined();
    expect(seoulStamp(undefined)).toBeUndefined();
    expect(seoulStamp("")).toBeUndefined();
    expect(seoulStamp("언젠가")).toBeUndefined();
    expect(seoulStamp(null, true)).toBeUndefined();
  });
});

test("기간을 읽지 못했을 때 돌려주는 말에 맞는 모양이 적혀 있다", () => {
  expect(RANGE_ERROR).toContain("YYYY-MM-DD");
  expect(RANGE_ERROR).toContain("한국 시간");
});
