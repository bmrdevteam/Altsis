import { detachedEventData, excludeOccurrence, shiftSeriesFromOccurrence } from "../../src/services/calendarOccurrence.js";
import { getNextRecurringInstance } from "../../src/services/schedulerQueue.js";
import { occurrenceDateKey, occurrenceOn } from "../../src/utils/calendarRecurrence.js";

// 매주 수요일 한국 9시~9시 30분, 12월 9일 시작
const series = () => ({
  title: "주간 회의",
  scope: "personal",
  user: "u1",
  sourceType: "manual",
  color: "#123456",
  start: new Date("2026-12-09T00:00:00Z"),
  end: new Date("2026-12-09T00:30:00Z"),
  isAllDay: false,
  recurrence: { type: "weekly", days: [3], endDate: new Date("2027-02-26T00:00:00Z") },
});

describe("반복 일정의 한 회차(#762)", () => {
  test("회차 날짜 열쇠는 한국 날짜다", () => {
    expect(occurrenceDateKey(new Date("2026-12-22T15:30:00Z"))).toBe("2026-12-23");
    expect(occurrenceDateKey("2026-12-23")).toBe("2026-12-23");
  });

  test("회차를 빼면 그날은 회차가 없고 다른 회차는 남는다", () => {
    const event = series();
    const out = excludeOccurrence(event, "2026-12-23");
    expect(out.key).toBe("2026-12-23");
    expect(event.recurrence.exdates).toEqual(["2026-12-23"]);
    expect(event.recurrence.days).toEqual([3]);
    expect(occurrenceOn(event, "2026-12-23")).toBeNull();
    expect(occurrenceOn(event, "2026-12-30")).not.toBeNull();
    // 두 번 빼도 하나만
    excludeOccurrence(series(), "2026-12-23");
    expect(excludeOccurrence(event, "2026-12-23").error).toBe("NO_OCCURRENCE");
  });

  test("반복 아님·동기화 일정·회차 없는 날은 빼지 않는다", () => {
    expect(excludeOccurrence({ ...series(), recurrence: { type: "none" } }, "2026-12-23").error).toBe("NOT_RECURRING");
    expect(excludeOccurrence({ ...series(), sourceType: "syllabus" }, "2026-12-23").error).toBe("SYNCED");
    expect(excludeOccurrence(series(), "2026-12-22").error).toBe("NO_OCCURRENCE");
  });

  test("떼어 낸 일정은 반복 없이 바꾼 값과 반복 일정의 나머지 값을 갖는다", () => {
    const event = series();
    const { span } = excludeOccurrence(event, "2026-12-23");
    const data = detachedEventData(event, span, { start: "2026-12-23T01:00:00Z", end: "2026-12-23T01:30:00Z" });
    expect(data.recurrence).toEqual({ type: "none" });
    expect(data.title).toBe("주간 회의");
    expect(data.color).toBe("#123456");
    expect(data.start.toISOString()).toBe("2026-12-23T01:00:00.000Z");
    // 이 회차만 다른 캘린더로 옮길 수 있다
    expect(detachedEventData(event, span, {}, { scope: "school", calendarId: "c1", user: "u1" })).toMatchObject({ scope: "school", calendarId: "c1" });
    const kept = detachedEventData(event, span, { title: "회의(장소 변경)" });
    expect(kept.start.toISOString()).toBe("2026-12-23T00:00:00.000Z");
  });

  test("떼어 낸 회차는 시작 알림·학교 전체 알림을 물려받고, 보낸 값이 있으면 그것을 쓴다", () => {
    const span = { start: new Date("2026-12-23T00:00:00Z"), end: new Date("2026-12-23T00:30:00Z") };
    const on = { ...series(), scope: "school", scheduleStart: { enabled: true }, notifySchool: true };
    expect(detachedEventData(on, span)).toMatchObject({ scheduleStart: { enabled: true }, notifySchool: true });
    expect(detachedEventData(on, span, { scheduleStart: { enabled: false }, notifySchool: false })).toMatchObject({ scheduleStart: { enabled: false }, notifySchool: false });
    expect(detachedEventData(series(), span, { scheduleStart: { enabled: true } })).toMatchObject({ scheduleStart: { enabled: true }, notifySchool: false });
    // 학교 일정이 아니게 되면 학교 전체 알림은 꺼진다(만들기와 같은 규칙)
    expect(detachedEventData(on, span, { notifySchool: true }, { scope: "personal", user: "u1" }).notifySchool).toBe(false);
    expect(detachedEventData(series(), span, { notifySchool: true }).notifySchool).toBe(false);
  });

  test("반복 전체를 고칠 때 누른 회차에서 옮긴 만큼만 반복 시작을 옮긴다(앞 회차가 사라지지 않는다)", () => {
    const shifted = shiftSeriesFromOccurrence(series(), "2026-12-23", "2026-12-23T01:00:00Z", "2026-12-23T02:00:00Z");
    expect(shifted.start.toISOString()).toBe("2026-12-09T01:00:00.000Z");
    expect(shifted.end.toISOString()).toBe("2026-12-09T02:00:00.000Z");
  });

  test("알림 대기열은 빼낸 회차를 건너뛴다", () => {
    const before = process.env.TZ;
    process.env.TZ = "Asia/Seoul";
    try {
      const event = series();
      excludeOccurrence(event, "2026-12-23");
      const next = getNextRecurringInstance(event, new Date("2026-12-20T00:00:00Z"));
      expect(occurrenceDateKey(next)).toBe("2026-12-30");
    } finally {
      if (before === undefined) delete process.env.TZ;
      else process.env.TZ = before;
    }
  });
});
