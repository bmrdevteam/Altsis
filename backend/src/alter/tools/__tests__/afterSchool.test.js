import { afterSchoolRedo, lastClassOn, lastPeriodInForm, saysAfterSchool, weekdayOf } from "../lib/afterSchool.js";
import createCalendarEvent from "../defs/createCalendarEvent.tool.js";
import { dayEventsLine, clashNote } from "../lib/timeClash.js";

const courses = [
  { classTitle: "2학년 과학", time: [{ label: "수5", day: "수", start: "13:40", end: "14:25" }, { label: "월2", day: "월", start: "09:55", end: "10:40" }] },
  { classTitle: "창의융합 프로젝트", time: [{ label: "수7", day: "수", start: "15:30", end: "16:15" }] },
  { classTitle: "방과후 코딩반", time: [{ label: "수9", day: "수", start: "17:00", end: "18:00" }] },
];

describe("방과 후 일정은 종일로 넣지 않는다(2026-12-12: 보충수업이 종일 + 메모 '방과 후'로 잡힘)", () => {
  test("시각 없이 방과 후를 말한 말만 고른다", () => {
    expect(saysAfterSchool("다음 주 수요일 방과 후에 보충수업 넣어 줘")).toBe(true);
    expect(saysAfterSchool("수업 끝나고 상담 잡아 줘")).toBe(true);
    expect(saysAfterSchool("방과 후 4시에 보충수업")).toBe(false);
    expect(saysAfterSchool("다음 주 수요일 보충수업")).toBe(false);
  });

  test("그 요일 학교 마지막 수업 끝 시각을 찾는다(방과 후 수업은 뺀다)", () => {
    expect(weekdayOf("2026-12-16")).toBe("수");
    expect(lastClassOn(courses, "수")).toEqual({ title: "창의융합 프로젝트", period: 7, end: "16:15" });
    expect(lastClassOn(courses, "금")).toBeNull();
  });

  test("시간표 양식의 교시 칸이 더 늦게 끝나면 그쪽을 일과 끝으로 본다(개설 수업이 적은 학교)", async () => {
    const form = [
      { type: "table", data: { rows: [[{ type: "timeRange", timeRangeStart: "08:50", timeRangeEnd: "09:35", timeRangeDisplayText: "1교시" }],
        [{ type: "timeRange", timeRangeStart: "15:40", timeRangeEnd: "16:25", timeRangeDisplayText: "7교시" }],
        [{ type: "timeRange", timeRangeStart: "16:40", timeRangeEnd: "18:00", timeRangeDisplayText: "방과후" }]] } },
    ];
    expect(lastPeriodInForm(form)).toEqual({ title: "7교시", end: "16:25" });
    const thin = [{ classTitle: "1학년 과학", time: [{ label: "수4", day: "수", start: "10:50", end: "11:30" }] }];
    const ctx = { userMessage: "다음 주 수요일 방과 후에 보충수업 넣어 줘", deps: { loadSeasonCourses: async () => thin, loadTimetableForm: async () => form } };
    const redo = await afterSchoolRedo(ctx, { date: "2026-12-16" });
    expect(redo.summary).toContain("수업은 7교시, 16:25에 모두 끝납니다");
    expect(redo.summary).toContain("예: 16:40");
  });

  test("수업이 있으면 시각을 넣어 다시 부르게, 없으면 사용자에게 묻게 한다", async () => {
    const ctx = { userMessage: "다음 주 수요일 방과 후에 보충수업 넣어 줘", deps: { loadSeasonCourses: async () => courses, loadTimetableForm: async () => [] } };
    const redo = await afterSchoolRedo(ctx, { date: "2026-12-16" });
    expect(redo.redo).toBe(true);
    expect(redo.summary).toContain("수업은 7교시, 16:15에 모두 끝납니다");
    expect(redo.summary).toContain("예: 16:30");
    const none = await afterSchoolRedo(ctx, { date: "2026-12-18" });
    expect(none.redo).toBe(false);
    expect(none.summary).toContain("사용자에게 시작 시각을 물으세요");
    expect(none.summary).toContain("수업 끝 시각을 찾지 못해");
    expect(await afterSchoolRedo(ctx, { date: "2026-12-16", startTime: "16:30" })).toBeNull();
  });

  test("쓰기 도구가 카드를 만들지 않고 돌려보낸다", async () => {
    const ctx = {
      mode: "chat",
      userMessage: "다음 주 수요일 방과 후에 2학년 과학 보충수업 하려고 해. 내 일정에 넣어 줘",
      deps: { loadSeasonCourses: async () => courses, loadTimetableForm: async () => [] },
    };
    const out = await createCalendarEvent.handler(ctx, { title: "2학년 과학 보충수업", date: "2026-12-16", memo: "방과 후" });
    expect(out.error).toBe("NEEDS_TIME");
    expect(out.redo).toBe(true);
    expect(out.confirmation).toBeUndefined();
  });
});

describe("그날을 덮는 학교 행사는 종일 일정 카드에도 적는다(2026-12-12: 기말고사 첫날 보충수업)", () => {
  const exam = { title: "2학기 기말고사", start: new Date(Date.UTC(2026, 11, 16)), end: new Date(Date.UTC(2026, 11, 18)), isAllDay: true };
  const meeting = { title: "교직원 회의", start: new Date("2026-12-16T15:30:00+09:00"), end: new Date("2026-12-16T16:30:00+09:00") };

  test("종일·여러 날 행사만, 되풀이 행사는 빼고 적는다", () => {
    expect(dayEventsLine([exam, meeting], "2026-12-16")).toBe(" 이 날 학교 일정: 2학기 기말고사(12월 16일~12월 18일).");
    expect(dayEventsLine([{ ...exam, recurrence: { type: "weekly" } }], "2026-12-16")).toBe("");
    expect(dayEventsLine([exam], "2026-12-19")).toBe("");
  });

  test("종일 일정과 시각 일정 모두 그날 행사를 붙인다", async () => {
    const ctx = { academyId: "a", user: { _id: "u" }, schoolId: "s", listPersonalEvents: async () => [], listSchoolEvents: async () => [exam, meeting] };
    expect(await clashNote(ctx, { start: new Date(Date.UTC(2026, 11, 16)), end: new Date(Date.UTC(2026, 11, 16)), isAllDay: true })).toBe(
      " 이 날 학교 일정: 2학기 기말고사(12월 16일~12월 18일)."
    );
    expect(
      await clashNote(ctx, { start: new Date("2026-12-16T16:30:00+09:00"), end: new Date("2026-12-16T17:30:00+09:00") })
    ).toBe(" 이 시간에 겹치는 다른 일정은 없습니다. 이 날 학교 일정: 2학기 기말고사(12월 16일~12월 18일).");
    expect(
      await clashNote(ctx, { start: new Date("2026-12-16T16:00:00+09:00"), end: new Date("2026-12-16T17:00:00+09:00") })
    ).toBe(" 이 시간과 겹치는 일정: 「교직원 회의」(15:30~16:30). 이 날 학교 일정: 2학기 기말고사(12월 16일~12월 18일).");
  });
});
