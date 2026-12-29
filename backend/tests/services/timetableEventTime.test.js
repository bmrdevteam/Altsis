/**
 * 시간표 → 캘린더 동기화의 첫 회차 시각. 골든은 컨트롤러가 서버 시간대(서울)로 셈하던 때의 출력이다.
 */
import fs from "node:fs";
import path from "node:path";
import { firstWeeklyBlockSpan } from "../../src/services/timetableEventTime.js";
import { SERVER_ZONES, isoOf, useServerZone } from "./_serverZones.js";

const golden = JSON.parse(fs.readFileSync(path.join(__dirname, "__fixtures__", "timetableEventTime.golden.json"), "utf8"));
const NY = "America/New_York";
const span = (block, zone) => {
  const out = firstWeeklyBlockSpan({ ...block, periodStart: new Date(block.periodStart), periodEnd: new Date(block.periodEnd) }, zone);
  return out ? [isoOf(out.start), isoOf(out.end)] : null;
};

test("시간을 비워 둔 칸은 없다", () => {
  const block = { periodStart: "2026-03-02", periodEnd: "2026-07-17", weekday: 3 };
  expect(span(block)).toBeNull();
  expect(span({ ...block, start: "09:00", end: null })).toBeNull();
});

describe.each(SERVER_ZONES)("서버 시간대 %s", (serverZone) => {
  useServerZone(serverZone);

  test("서울: 골든과 같다", () => {
    expect(golden.blocks.length).toBeGreaterThan(200);
    for (const [periodStart, periodEnd, rawDay, start, end, expected] of golden.blocks) {
      const block = { periodStart, periodEnd, weekday: rawDay === "__undefined__" ? undefined : rawDay, start, end };
      // 시각이 아닌 칸은 예전에는 틀린 시각(Invalid Date)이 되어 동기화 전체가 멈췄다. 이제 그 칸만 빠진다.
      const want = expected?.includes("Invalid") ? null : expected;
      expect([periodStart, rawDay, start, end, span(block)]).toEqual([periodStart, rawDay, start, end, want]);
      expect(span(block, "Asia/Seoul")).toEqual(want);
    }
  });

  test("뉴욕: 요일은 학기 날짜의 요일, 시각은 뉴욕 벽시계", () => {
    // 2026-03-02는 월요일. 수요일(3) 09:00~09:50 → 3월 4일 09:00 EST = 14:00Z
    const block = { periodStart: "2026-03-02", periodEnd: "2026-07-17", weekday: 3, start: "09:00", end: "09:50" };
    expect(span(block, NY)).toEqual(["2026-03-04T14:00:00.000Z", "2026-03-04T14:50:00.000Z"]);
    // 시작일과 같은 요일이면 그날이다.
    expect(span({ ...block, weekday: 1, start: "19:30", end: "21:00" }, NY)).toEqual(["2026-03-03T00:30:00.000Z", "2026-03-03T02:00:00.000Z"]);
    // 서머타임이 시작된 뒤(3월 9일 월요일)에는 EDT다.
    expect(span({ ...block, periodStart: "2026-03-09", weekday: 1 }, NY)).toEqual(["2026-03-09T13:00:00.000Z", "2026-03-09T13:50:00.000Z"]);
    // 같은 칸을 서울로 풀면 서울 벽시계다.
    expect(span(block)).toEqual(["2026-03-04T00:00:00.000Z", "2026-03-04T00:50:00.000Z"]);
  });

  test("뉴욕: 첫 회차가 기간 끝보다 늦거나 요일이 없으면 없다", () => {
    const block = { periodStart: "2026-03-02", periodEnd: "2026-03-03", weekday: 3, start: "09:00", end: "09:50" };
    expect(span(block, NY)).toBeNull();
    expect(span({ ...block, weekday: 2 }, NY)).toEqual(["2026-03-03T14:00:00.000Z", "2026-03-03T14:50:00.000Z"]);
    expect(span({ ...block, weekday: null }, NY)).toBeNull();
  });
});
