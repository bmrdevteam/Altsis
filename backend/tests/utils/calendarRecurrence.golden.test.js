/**
 * 반복 일정 펼치기(utils/calendarRecurrence.js)를 학교 시간대로 옮긴 뒤에도 서울의 결과가 한 시각도 달라지지 않는다.
 * 골든은 고정 +9로 셈하던 때의 출력이다(__fixtures__/calendarRecurrence.golden.json의 note).
 * 서버가 어느 시간대에서 돌든 같다.
 */
import fs from "node:fs";
import path from "node:path";
import { occurrenceDateKey, occurrenceOn, recurrenceSpans } from "../../src/utils/calendarRecurrence.js";

const golden = JSON.parse(fs.readFileSync(path.join(__dirname, "__fixtures__", "calendarRecurrence.golden.json"), "utf8"));
const SERVER_ZONES = ["UTC", "Asia/Seoul", "America/New_York"];
const NY = "America/New_York";
const pairs = (spans) => spans.map((span) => [span.start.toISOString(), span.end.toISOString()]);
const pair = (span) => (span ? [span.start.toISOString(), span.end.toISOString()] : null);
const copy = (value) => JSON.parse(JSON.stringify(value));

describe.each(SERVER_ZONES)("서버 시간대 %s", (serverZone) => {
  const before = process.env.TZ;
  beforeAll(() => {
    process.env.TZ = serverZone;
  });
  afterAll(() => {
    if (before === undefined) delete process.env.TZ;
    else process.env.TZ = before;
  });

  test("서울: 회차가 골든과 같다(시간대를 주지 않을 때와 서울을 줄 때 모두)", () => {
    expect(golden.cases.length).toBeGreaterThan(200);
    for (const { event, from, to, max, spans } of golden.cases) {
      const options = max ? { max } : undefined;
      expect(pairs(recurrenceSpans(copy(event), new Date(from), new Date(to), options))).toEqual(spans);
      expect(pairs(recurrenceSpans(copy(event), new Date(from), new Date(to), { ...options, zone: "Asia/Seoul" }))).toEqual(spans);
    }
  });

  test("서울: 날짜 열쇠와 그날의 회차가 골든과 같다", () => {
    for (const [value, fromDate, fromText] of golden.keys) {
      const raw = value === "__undefined__" ? undefined : value;
      if (fromText === null) expect(occurrenceDateKey(raw)).toBe(fromDate);
      else {
        expect(occurrenceDateKey(new Date(raw))).toBe(fromDate);
        expect(occurrenceDateKey(raw, { zone: "Asia/Seoul" })).toBe(fromText);
      }
    }
    const events = [...new Map(golden.cases.map((item) => [JSON.stringify(item.event), item.event])).values()];
    for (const [index, key, byKey, byInstant] of golden.on) {
      const event = events[index];
      expect(pair(occurrenceOn(copy(event), key))).toEqual(byKey);
      expect(pair(occurrenceOn(copy(event), key, { zone: "Asia/Seoul" }))).toEqual(byKey);
      if (byInstant) expect(occurrenceOn(copy(event), new Date(byInstant[0]))).not.toBeNull();
    }
  });

  test("목록의 map에 그대로 넘겨도 된다(둘째 인자가 번호여도 서울)", () => {
    expect(["2026-12-23T15:00:00.000Z"].map(occurrenceDateKey)).toEqual(["2026-12-24"]);
  });

  const ny = (dateKey, time) => new Date(`${dateKey}T${time}:00Z`);

  test("뉴욕 3월 둘째 주: 매주 반복은 벽시계 09:00을 지킨다(UTC로는 한 시간 당겨진다)", () => {
    const event = { start: ny("2026-02-23", "14:00"), end: ny("2026-02-23", "15:00"), recurrence: { type: "weekly" } };
    const spans = recurrenceSpans(event, ny("2026-02-22", "00:00"), ny("2026-03-25", "00:00"), { zone: NY });
    expect(spans.map((s) => s.start.toISOString())).toEqual([
      "2026-02-23T14:00:00.000Z",
      "2026-03-02T14:00:00.000Z",
      "2026-03-09T13:00:00.000Z",
      "2026-03-16T13:00:00.000Z",
      "2026-03-23T13:00:00.000Z",
    ]);
    expect(spans.every((s) => s.end - s.start === 3600000)).toBe(true);
    // 서울로 풀면 UTC 시각이 그대로다(서머타임 없음).
    expect(recurrenceSpans(event, ny("2026-02-22", "00:00"), ny("2026-03-25", "00:00")).map((s) => s.start.toISOString())[2]).toBe("2026-03-09T14:00:00.000Z");
  });

  test("뉴욕 11월 첫 주: 매주 월·수 반복도 벽시계를 지키고 요일은 뉴욕 요일이다", () => {
    // 2026-10-26(월) 20:00 뉴욕 = 10-27 00:00Z. UTC로는 화요일이지만 뉴욕 월요일이다.
    const event = { start: ny("2026-10-27", "00:00"), end: ny("2026-10-27", "01:30"), recurrence: { type: "weekly", days: [1, 3] } };
    const spans = recurrenceSpans(event, ny("2026-10-25", "00:00"), ny("2026-11-06", "00:00"), { zone: NY });
    expect(spans.map((s) => s.start.toISOString())).toEqual([
      "2026-10-27T00:00:00.000Z",
      "2026-10-29T00:00:00.000Z",
      "2026-11-03T01:00:00.000Z",
      "2026-11-05T01:00:00.000Z",
    ]);
    expect(spans.map((s) => occurrenceDateKey(s.start, { zone: NY }))).toEqual(["2026-10-26", "2026-10-28", "2026-11-02", "2026-11-04"]);
  });

  test("뉴욕: 없는 시각(02:30)의 매일 반복은 그날만 03:00이고 다음 날 02:30으로 돌아온다", () => {
    const event = { start: ny("2026-03-07", "07:30"), end: ny("2026-03-07", "08:00"), recurrence: { type: "daily" } };
    const spans = recurrenceSpans(event, ny("2026-03-07", "00:00"), ny("2026-03-10", "00:00"), { zone: NY });
    expect(spans.map((s) => s.start.toISOString())).toEqual(["2026-03-07T07:30:00.000Z", "2026-03-08T07:00:00.000Z", "2026-03-09T06:30:00.000Z"]);
  });

  test("뉴욕: 종료일(0시 UTC로 저장)은 그 날짜의 뉴욕 끝까지다", () => {
    const event = { start: ny("2026-12-01", "23:00"), end: ny("2026-12-02", "00:00"), recurrence: { type: "daily", endDate: "2026-12-03T00:00:00.000Z" } };
    const spans = recurrenceSpans(event, ny("2026-12-01", "00:00"), ny("2026-12-10", "00:00"), { zone: NY });
    // 18:00 뉴욕. 12월 3일 회차(12-03T23:00Z)까지 나온다.
    expect(spans.map((s) => s.start.toISOString())).toEqual(["2026-12-01T23:00:00.000Z", "2026-12-02T23:00:00.000Z", "2026-12-03T23:00:00.000Z"]);
  });

  test("뉴욕: 그날의 회차 찾기와 빼낸 회차는 뉴욕 날짜로 본다", () => {
    const event = { start: ny("2026-10-27", "00:00"), end: ny("2026-10-27", "01:00"), recurrence: { type: "weekly", exdates: ["2026-11-02"] } };
    expect(pair(occurrenceOn(event, "2026-10-26", { zone: NY }))).toEqual(["2026-10-27T00:00:00.000Z", "2026-10-27T01:00:00.000Z"]);
    expect(occurrenceOn(event, "2026-10-27", { zone: NY })).toBeNull();
    expect(occurrenceOn(event, "2026-11-02", { zone: NY })).toBeNull();
    expect(pair(occurrenceOn(event, "2026-11-09", { zone: NY }))).toEqual(["2026-11-10T01:00:00.000Z", "2026-11-10T02:00:00.000Z"]);
    // 서머타임이 끝나는 날(25시간)의 늦은 회차도 그날 것이다.
    const late = { start: ny("2026-10-26", "03:30"), end: ny("2026-10-26", "03:45"), recurrence: { type: "weekly" } };
    expect(pair(occurrenceOn(late, "2026-11-01", { zone: NY }))).toEqual(["2026-11-02T04:30:00.000Z", "2026-11-02T04:45:00.000Z"]);
  });

  test("뉴욕: 매달 반복은 그달에 없는 날이면 말일, 벽시계는 그대로", () => {
    const event = { start: ny("2026-01-31", "14:00"), end: ny("2026-01-31", "15:00"), recurrence: { type: "monthly" } };
    const spans = recurrenceSpans(event, ny("2026-01-01", "00:00"), ny("2026-04-01", "00:00"), { zone: NY });
    expect(spans.map((s) => s.start.toISOString())).toEqual(["2026-01-31T14:00:00.000Z", "2026-02-28T14:00:00.000Z", "2026-03-31T13:00:00.000Z"]);
  });
});
