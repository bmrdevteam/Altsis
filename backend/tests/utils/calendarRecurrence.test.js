import { recurrenceSpans } from "../../src/utils/calendarRecurrence.js";

const kst = (iso) => new Date(`${iso}+09:00`);
const stamps = (spans) => spans.map((s) => s.start.toISOString());

describe("recurrenceSpans (화면 API와 Alter가 함께 쓰는 반복 펼치기)", () => {
  const withZone = (zone, fn) => {
    const before = process.env.TZ;
    process.env.TZ = zone;
    try {
      return fn();
    } finally {
      if (before === undefined) delete process.env.TZ;
      else process.env.TZ = before;
    }
  };

  test("매주 월·수 반복은 두 요일 모두 펼친다", () => {
    // 2026-12-07(월) 16:00~17:00 한국 시간 시작, 매주 월(1)·수(3), 12월 31일까지
    const event = {
      start: kst("2026-12-07T16:00:00"),
      end: kst("2026-12-07T17:00:00"),
      recurrence: { type: "weekly", days: [1, 3], endDate: new Date("2026-12-31T00:00:00Z") },
    };
    const spans = recurrenceSpans(event, kst("2026-12-07T00:00:00"), kst("2026-12-20T23:59:59"));
    expect(stamps(spans)).toEqual(
      ["2026-12-07", "2026-12-09", "2026-12-14", "2026-12-16"].map((d) => kst(`${d}T16:00:00`).toISOString())
    );
    expect(spans.every((s) => s.end - s.start === 60 * 60 * 1000)).toBe(true);
  });

  test("서버 시간대와 무관하게 같은 회차를 낸다(아침 8시 일정은 UTC로 전날)", () => {
    const event = {
      start: kst("2026-12-08T08:00:00"),
      end: kst("2026-12-08T08:50:00"),
      recurrence: { type: "weekly", days: [2, 4], endDate: null },
    };
    const range = [kst("2026-12-08T00:00:00"), kst("2026-12-18T23:59:59")];
    const seoul = withZone("Asia/Seoul", () => stamps(recurrenceSpans(event, ...range)));
    const utc = withZone("UTC", () => stamps(recurrenceSpans(event, ...range)));
    expect(utc).toEqual(seoul);
    expect(seoul).toEqual(
      ["2026-12-08", "2026-12-10", "2026-12-15", "2026-12-17"].map((d) => kst(`${d}T08:00:00`).toISOString())
    );
  });

  test("반복이 아니면 기간과 겹칠 때 그 일정 하나", () => {
    const event = { start: new Date("2026-12-16T00:00:00Z"), end: new Date("2026-12-18T00:00:00Z"), recurrence: { type: "none" } };
    expect(recurrenceSpans(event, kst("2026-12-17T00:00:00"), kst("2026-12-17T23:59:59"))).toHaveLength(1);
    expect(recurrenceSpans(event, kst("2026-12-19T00:00:00"), kst("2026-12-19T23:59:59"))).toHaveLength(0);
  });

  test("매달 반복과 상한", () => {
    const event = {
      start: kst("2026-09-15T15:00:00"),
      end: kst("2026-09-15T16:00:00"),
      recurrence: { type: "monthly", endDate: null },
    };
    const spans = recurrenceSpans(event, kst("2026-09-01T00:00:00"), kst("2026-12-31T23:59:59"));
    expect(stamps(spans)).toEqual(
      ["2026-09-15", "2026-10-15", "2026-11-15", "2026-12-15"].map((d) => kst(`${d}T15:00:00`).toISOString())
    );
    expect(recurrenceSpans(event, kst("2026-09-01T00:00:00"), kst("2026-12-31T23:59:59"), { max: 2 })).toHaveLength(2);
  });

  test("종료일로 고른 날의 늦은 회차도 나온다(#2535)", () => {
    const event = {
      start: kst("2026-12-23T18:00:00"),
      end: kst("2026-12-23T19:00:00"),
      recurrence: { type: "daily", endDate: new Date("2026-12-25") },
    };
    const spans = recurrenceSpans(event, kst("2026-12-01T00:00:00"), kst("2026-12-31T23:59:59"));
    expect(stamps(spans)).toEqual(["2026-12-23", "2026-12-24", "2026-12-25"].map((d) => kst(`${d}T18:00:00`).toISOString()));
  });

  test("매달 31일 반복은 없는 달에 그달 마지막 날, 다음 달은 다시 31일(#2535)", () => {
    const event = {
      start: kst("2026-12-31T10:00:00"),
      end: kst("2026-12-31T11:00:00"),
      recurrence: { type: "monthly", endDate: new Date("2027-04-30") },
    };
    const spans = recurrenceSpans(event, kst("2026-12-01T00:00:00"), kst("2027-05-31T23:59:59"));
    expect(stamps(spans)).toEqual(
      ["2026-12-31", "2027-01-31", "2027-02-28", "2027-03-31", "2027-04-30"].map((d) => kst(`${d}T10:00:00`).toISOString())
    );
    // 오래된 반복도 기간 안 회차만 같은 값으로
    expect(stamps(recurrenceSpans(event, kst("2027-03-01T00:00:00"), kst("2027-03-31T23:59:59")))).toEqual([kst("2027-03-31T10:00:00").toISOString()]);
  });

  test("요일을 고른 매주 반복도 회차 상한에서 멈춘다", () => {
    const event = {
      start: kst("2026-12-07T16:00:00"),
      end: kst("2026-12-07T17:00:00"),
      recurrence: { type: "weekly", days: [1, 3], endDate: null },
    };
    const spans = recurrenceSpans(event, kst("2026-12-01T00:00:00"), new Date("9999-12-31T00:00:00Z"));
    expect(spans).toHaveLength(5000);
    expect(spans[0].start).toEqual(kst("2026-12-07T16:00:00"));
  });

  test("오래전에 시작한 반복도 상한과 무관하게 조회 기간의 회차가 나온다", () => {
    // 1900-01-01은 월요일. 매주 월~금이면 2026년까지 회차가 상한(5000)을 훨씬 넘는다.
    const event = {
      start: new Date("1900-01-01T07:00:00Z"),
      end: new Date("1900-01-01T08:00:00Z"),
      recurrence: { type: "weekly", days: [1, 2, 3, 4, 5], endDate: null },
    };
    const range = [kst("2026-12-07T00:00:00"), kst("2026-12-13T23:59:59")];
    expect(recurrenceSpans(event, ...range)).toHaveLength(5);
    expect(recurrenceSpans({ ...event, recurrence: { type: "daily", endDate: null } }, ...range)).toHaveLength(7);
  });

  test("같은 요일이 여러 번 저장돼 있어도 회차는 하나다", () => {
    const event = {
      start: kst("2026-12-07T16:00:00"),
      end: kst("2026-12-07T17:00:00"),
      recurrence: { type: "weekly", days: [1, 1, 1], endDate: null },
    };
    expect(recurrenceSpans(event, kst("2026-12-07T00:00:00"), kst("2026-12-13T23:59:59"))).toHaveLength(1);
  });
});
