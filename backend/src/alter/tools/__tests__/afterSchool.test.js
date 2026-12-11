import { afterSchoolRedo, lastClassOn, dayShapeFromForm, saysAfterSchool, weekdayOf } from "../lib/afterSchool.js";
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

  const row = (start, end, label, extra = {}) => [
    { id: `t${start}`, type: "timeRange", timeRangeStart: start, timeRangeEnd: end },
    ...(label === null ? [] : [{ id: `l${start}`, type: "paragraph", data: { text: label }, ...extra }]),
    { id: `m${start}`, type: "paragraph", data: { text: "" } },
  ];
  // 2026-12-12 햇살중 시간표 양식: 기상부터 종례·청소(21:20)까지, '구분' 칸이 시각 옆에 있고 1/2교시는 두 줄을 합친다.
  const boarding = [
    {
      type: "table",
      data: {
        table: [
          row("06:30", "07:00", "기상시간"),
          row("09:05", "09:50", "1/2교시", { rowSpan: 2 }),
          row("09:50", "10:35", null),
          row("15:40", "16:25", "8교시"),
          row("16:30", "17:15", "방과후 1교시"),
          row("17:20", "18:05", "방과후 2교시"),
          row("19:00", "20:00", "저녁활동 1교시"),
          row("21:00", "21:20", "종례/청소시간"),
        ],
      },
    },
  ];
  const plain = [{ type: "table", data: { table: [row("09:00", "09:45", "1교시"), row("14:50", "15:35", "7교시"), row("15:40", "16:30", "청소")] } }];

  test("시간표 양식에서 방과 후 시작과 정규 교시 끝을 읽는다(종례·저녁활동은 일과 끝이 아니다)", () => {
    expect(dayShapeFromForm(boarding)).toEqual({ afterStart: "16:30", afterLabel: "방과후 1교시", regularEnd: "16:25", regularLabel: "8교시" });
    expect(dayShapeFromForm(plain)).toEqual({ afterStart: "", afterLabel: "", regularEnd: "15:35", regularLabel: "7교시" });
    expect(dayShapeFromForm([])).toBeNull();
  });

  test("양식에 방과후 행이 있으면 그 시작을, 없으면 마지막 정규 교시 뒤를 코드가 채우고, 개설 수업으로만 짐작할 땐 되돌린다", async () => {
    const thin = [{ classTitle: "1학년 과학", time: [{ label: "수4", day: "수", start: "10:50", end: "11:30" }] }];
    const ask = (form) => afterSchoolRedo({ userMessage: "다음 주 수요일 방과 후에 보충수업 넣어 줘", deps: { loadSeasonCourses: async () => thin, loadTimetableForm: async () => form } }, { date: "2026-12-16" });
    const fromRow = await ask(boarding);
    expect(fromRow.startTime).toBe("16:30");
    expect(fromRow.card).toBe(" 시작 시각은 학교 시간표의 방과후 1교시 시작입니다.");
    expect(fromRow.summary).toContain("방과후 1교시 시작인 16:30에 맞췄습니다");
    const fromPeriod = await ask(plain);
    expect(fromPeriod.startTime).toBe("15:50");
    expect(fromPeriod.summary).toContain("7교시가 15:35에 끝나므로 시작 시각을 15:50에 맞췄습니다");
    const fromCourses = await ask([]);
    expect(fromCourses.startTime).toBeUndefined();
    expect(fromCourses.redo).toBe(true);
    expect(fromCourses.summary).toContain("11:30에 모두 끝납니다");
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

describe("방과 후 시각을 채운 카드(2026-12-12: 되돌린 모델이 시각 대신 시험 질문만 했다)", () => {
  const boardingForm = [
    {
      type: "table",
      data: {
        table: [
          [{ data: { text: "시간" } }, { data: { text: "구분" } }],
          [{ data: { text: "14:50~15:35" }, timeRangeStart: "14:50", timeRangeEnd: "15:35" }, { data: { text: "7교시" } }],
          [{ data: { text: "15:40~16:25" }, timeRangeStart: "15:40", timeRangeEnd: "16:25" }, { data: { text: "8교시" } }],
          [{ data: { text: "16:30~17:15" }, timeRangeStart: "16:30", timeRangeEnd: "17:15" }, { data: { text: "방과후 1교시" } }],
        ],
      },
    },
  ];
  test("시각을 채운 입력을 카드에 싣고 모델에게 그 시각과 출처를 알린다", async () => {
    const ctx = {
      mode: "chat",
      academyId: "a",
      user: { _id: "u" },
      schoolId: "s",
      userMessage: "다음 주 수요일 방과 후에 2학년 과학 보충수업 하려고 해. 내 일정에 넣어 줘",
      listPersonalEvents: async () => [],
      listSchoolEvents: async () => [],
      deps: { loadSeasonCourses: async () => [], loadTimetableForm: async () => boardingForm },
    };
    const out = await createCalendarEvent.propose(ctx, { title: "2학년 과학 보충수업", date: "2026-12-16" });
    expect(out.error).toBeUndefined();
    expect(out.input).toMatchObject({ date: "2026-12-16", startTime: "16:30" });
    expect(out.summary).toContain("16:30");
    expect(out.summary).toContain("시작 시각은 학교 시간표의 방과후 1교시 시작입니다.");
    expect(out.followUp).toContain("16:30에 맞췄습니다");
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
