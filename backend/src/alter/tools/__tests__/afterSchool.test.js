import { expectCardSaid } from "./helpers/cardSaid.js";
import { afterSchoolRedo, lastClassOn, dayShapeFromForm, formTimeRows, pickTimeWord, saysAfterSchool, weekdayOf } from "../lib/afterSchool.js";
import createCalendarEvent from "../defs/createCalendarEvent.tool.js";
import { dayEventsLine, clashNote } from "../lib/timeClash.js";
import { say, sayJoin, saidOf } from "../../core/say.js";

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

  test("두 줄을 합친 「1/2교시」는 1교시와 2교시로 나누고, 수가 맞지 않으면 이름을 그대로 둔다(174묶음)", () => {
    expect(formTimeRows(boarding).slice(0, 4)).toEqual([
      { label: "기상시간", start: "06:30", end: "07:00" },
      { label: "1교시", start: "09:05", end: "09:50" },
      { label: "2교시", start: "09:50", end: "10:35" },
      { label: "8교시", start: "15:40", end: "16:25" },
    ]);
    const wide = [{ type: "table", data: { table: [row("09:00", "10:30", "1/2교시"), row("10:40", "11:00", "쉬는 시간", { rowSpan: 2 }), row("11:00", "11:20", null)] } }];
    expect(formTimeRows(wide).map((one) => one.label)).toEqual(["1/2교시", "쉬는 시간", "쉬는 시간"]);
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
    expectCardSaid(out, "create_calendar_event");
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

  test("다른 언어 화면에는 행사 날짜를 값으로 넘긴다(영어 카드에 「12월 16일」이 섞였다)", () => {
    const trip = { title: "체험학습", start: new Date(Date.UTC(2026, 11, 16)), end: new Date(Date.UTC(2026, 11, 16)), isAllDay: true };
    const days = { key: "say.value.eventDays", params: { title: "2학기 기말고사", day: "2026-12-16", dayTo: "2026-12-18" } };
    expect(saidOf(dayEventsLine([exam], "2026-12-16"))).toEqual({ key: "say.note.dayEvents", params: { listSay: days } });
    expect(saidOf(dayEventsLine([trip, exam], "2026-12-16"))).toEqual({ key: "say.note.dayEventsTwo", params: { list: "체험학습", otherSay: days } });
    // 겹침 문장 뒤에 이어 붙은 둘째 조각에도 날짜 값이 남는다(영어 카드에 「{{list}}」가 그대로 보였다)
    const note = sayJoin([say("say.note.dayEventsTwo", { list: "가", other: "나" }).text, dayEventsLine([exam], "2026-12-16")]);
    expect(saidOf(note).parts[1]).toEqual({ key: "say.note.dayEvents", params: { listSay: days } });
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

describe("학교 시간 말(점심시간·N교시)은 학교 시간표 양식의 행으로 시각을 채운다(2026-12-12: 점심시간 협의회가 종일 일정)", () => {
  const dayForm = [
    {
      type: "table",
      data: {
        table: [
          [{ data: { text: "시간" } }, { data: { text: "구분" } }],
          [{ data: { text: "11:30~12:15" }, timeRangeStart: "11:30", timeRangeEnd: "12:15" }, { data: { text: "4교시" } }],
          [{ data: { text: "12:15~13:10" }, timeRangeStart: "12:15", timeRangeEnd: "13:10" }, { data: { text: "점심시간" } }],
          [{ data: { text: "13:10~13:55" }, timeRangeStart: "13:10", timeRangeEnd: "13:55" }, { data: { text: "5교시" } }],
        ],
      },
    },
  ];
  const baseCtx = (userMessage, form = dayForm) => ({
    mode: "chat",
    academyId: "a",
    user: { _id: "u" },
    schoolId: "s",
    userMessage,
    listPersonalEvents: async () => [],
    listSchoolEvents: async () => [],
    deps: { loadSeasonCourses: async () => [], loadTimetableForm: async () => form },
  });

  test("여러 일정을 한 말에 담아도 메모에 넣은 '점심시간'으로 그 일정만 채우고 메모는 비운다", async () => {
    const ctx = baseCtx("다음 주 월요일 4시에 학부모 상담, 목요일 점심시간에 과학과 협의회 내 일정에 넣어 줘");
    const out = await createCalendarEvent.propose(ctx, { title: "과학과 협의회", date: "2026-12-17", memo: "점심시간" });
    expect(out.input).toMatchObject({ startTime: "12:15", endTime: "13:10" });
    expect(out.input.memo).toBeUndefined();
    expect(out.summary).toContain("12:15 ~ 13:10");
    expect(out.summary).toContain("시각은 학교 시간표의 점심시간(12:15~13:10)입니다.");
    expect(out.summary).not.toContain("메모");
    // 끝 시각은 시간표 양식에서 왔으므로 정한 길이 안내는 없다.
    expect(out.followUp).not.toContain("말하지 않아");
  });

  test("timeWord로 받은 N교시는 그 교시 행의 시작·끝으로 채운다", async () => {
    const ctx = baseCtx("목요일 5교시에 상담 넣어 줘");
    const out = await createCalendarEvent.propose(ctx, { title: "상담", date: "2026-12-17", timeWord: "5교시" });
    expect(out.input).toEqual({ title: "상담", date: "2026-12-17", startTime: "13:10", endTime: "13:55" });
  });

  test("시각이 있는 일정은 사용자 말에 시간 말이 있어도 건드리지 않는다", async () => {
    const ctx = baseCtx("다음 주 월요일 4시에 학부모 상담, 목요일 점심시간에 과학과 협의회 내 일정에 넣어 줘");
    const out = await createCalendarEvent.propose(ctx, { title: "학부모 상담", date: "2026-12-14", startTime: "16:00" });
    expect(out.input).toBeUndefined();
    // 끝 시각을 말하지 않았으면 정한 길이를 모델에게 알려 답에서 함께 말하게 한다(카드 글에는 넣지 않는다).
    expect(out.followUp).toContain("카드에 든 「학부모 상담」 끝 시각은 사용자가 말하지 않아 1시간(17:00까지)입니다.");
    expect(out.followUp).not.toMatch(/잡았습니다/); // 카드 전에 끝난 일처럼 옮기지 않게(daybrief r12)
    expect(out.summary).not.toContain("말하지 않아");
    expect(out.summary).not.toContain("학교 시간표");
  });

  test("양식에 그 행이 없으면 종일 카드를 만들지 않고 시각을 묻게 한다", async () => {
    const ctx = baseCtx("목요일 점심시간에 협의회 넣어 줘", []);
    const out = await createCalendarEvent.propose(ctx, { title: "협의회", date: "2026-12-17" });
    expect(out).toMatchObject({ error: "NEEDS_TIME" });
    expect(out.redo).toBeUndefined();
  });

  test("pickTimeWord: 시각이 적힌 말은 보지 않고, '조회해 줘'는 학교 시간 말이 아니다", () => {
    expect(pickTimeWord({}, "월요일 4시 상담, 목요일 점심시간 협의회")).toBeNull();
    expect(pickTimeWord({}, "내 일정 조회해 줘")).toBeNull();
    expect(pickTimeWord({}, "내일 점심 약속 넣어 줘")).toMatchObject({ kind: "lunch", from: "message" });
  });
});

test("교시를 시각 칸에 적은 기본 시간표 양식에서도 교시 이름을 읽는다", async () => {
  const { formTimeRows } = await import("../lib/afterSchool.js");
  const { periodsOf } = await import("../lib/schoolSheet.js");
  const { buildTimetable } = await import("../../../../scripts/lib/templateSeeds/timetable.js");
  const { data } = buildTimetable({ prefix: "t", title: "시간표", minutes: 45, starts: ["09:00", "15:20"] });
  expect(formTimeRows(data)).toEqual([
    { label: "1교시", start: "09:00", end: "09:45" },
    { label: "2교시", start: "15:20", end: "16:05" },
  ]);
  const table = [[{ type: "paragraph", data: { text: "7교시" }, timeRangeStart: "15:20", timeRangeEnd: "16:05" }, { type: "checkbox" }]];
  expect([...periodsOf(formTimeRows([{ type: "table", data: { table } }])).keys()]).toEqual([7]);
});
