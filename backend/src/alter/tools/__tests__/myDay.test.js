import { agendaByDay, byDayLines, spanLabel } from "../lib/dayAgenda.js";
import { calendarByDay } from "../defs/getMyCalendar.tool.js";
import getMyDay, { calendarWeekShift, dayLinks, evaluationGapLines, nextSchoolDayLine, notStartedLabels, studentGapNote } from "../defs/getMyDay.tool.js";
import { todoSummary } from "../defs/getMyTodos.tool.js";
import { orderedTodoList, projectCourseTodo } from "../lib/todoProjection.js";
import { mustSayLines, stated } from "../../core/counts.js";

const exam = { kind: "school", title: "2학기 기말고사", start: "2026-12-16", end: "2026-12-18", allDay: true };
const science = { kind: "class", title: "2학년 과학", start: "2026-12-16 11:25", end: "2026-12-16 12:10" };
const camp = { kind: "personal", title: "수련회", start: "2026-12-14 09:00", end: "2026-12-15 15:00" };

describe("날짜별 일정(2026-12-11 하루 평가: 12/16~18 기말고사가 목요일에 빠짐)", () => {
  test("여러 날 종일 일정은 걸친 날마다 적힌다", () => {
    const lines = byDayLines(agendaByDay([exam, science], "2026-12-14", "2026-12-20")).split("\n");
    expect(lines).toHaveLength(7);
    expect(lines[2]).toBe("12월 16일(수): 종일 2학기 기말고사(학교, 3일 중 1일째) · 11:25~12:10 2학년 과학(수업)");
    expect(lines[3]).toBe("12월 17일(목): 종일 2학기 기말고사(학교, 3일 중 2일째)");
    expect(lines[4]).toBe("12월 18일(금): 종일 2학기 기말고사(학교, 3일 중 3일째)");
    expect(lines[5]).toBe("12월 19일(토): 일정 없음");
  });

  test("여러 날 시각 일정은 첫날 시작, 끝날 끝 시각", () => {
    const [mon, tue] = agendaByDay([camp], "2026-12-14", "2026-12-15");
    expect(mon.entries).toEqual(["09:00부터 수련회(2일 중 1일째)"]);
    expect(tue.entries).toEqual(["15:00까지 수련회(2일 중 2일째)"]);
  });

  test("다가오는 일 한 줄", () => {
    expect(spanLabel(exam)).toBe("12월 16일(수)~18일(금)");
    expect(spanLabel(science)).toBe("12월 16일(수) 11:25");
  });

  test("get_my_calendar는 하루짜리 질문에 여러 날 일정이 없으면 byDay를 붙이지 않는다", () => {
    expect(calendarByDay([science], "2026-12-16", "2026-12-16")).toBe("");
    expect(calendarByDay([exam], "2026-12-17", "2026-12-17")).toMatch(/3일 중 2일째/);
    expect(calendarByDay([exam, science], "2026-12-14", "2026-12-20").split("\n")).toHaveLength(7);
  });
});

describe("내 할 일과 다른 사람을 기다리는 것(2026-12-11 하루 평가: 다른 선생님 수업 확인 대기 4건이 오늘 할 일로 나열됨)", () => {
  const courseItems = [
    { kind: "confirmPending", syllabusTitle: "1학년 국어" },
    { kind: "confirmPending", syllabusTitle: "2학년 수학" },
    { kind: "evaluation", syllabusTitle: "2학년 과학", evalStatus: "평가중", missingEvalLabels: ["세특"] },
    { kind: "approve", syllabusTitle: "창의융합" },
  ].map(projectCourseTodo);

  test("건수는 내 할 일만 세고 기다리는 것은 따로 한 줄", () => {
    const text = todoSummary([], courseItems);
    expect(text).toBe("수업 평가 1건 · 수업 수업 확인 1건. 다른 사람을 기다리는 것(선생님 차례 아님): 담당 선생님 확인을 기다리는 수업 2개");
  });

  test("차례 목록에 확인 대기 수업이 없다", () => {
    const list = orderedTodoList([], courseItems);
    expect(list).not.toMatch(/국어|수학/);
    expect(list).toMatch(/창의융합/);
  });
});

describe("이음", () => {
  const gaps = evaluationGapLines([
    { classTitle: "2학년 과학", enrolled: 16, items: [{ label: "세특", left: 16 }, { label: "수행평가", left: 3 }, { label: "자기평가", by: "학생", left: 5 }] },
    { classTitle: "1학년 과학", enrolled: 12, items: [{ label: "세특", left: 0 }] },
  ]);

  test("평가 빈칸은 교사 몫만, 빈 수업은 뺀다", () => {
    expect(gaps).toEqual(["2학년 과학(16명): 수행평가 3명, 세특 16명 비어 있음(세특은 아직 아무도 안 씀)"]);
  });

  test("시험이 다가오고 빈칸이 있으면 잇는다", () => {
    const links = dayLinks({
      events: [science, exam, { kind: "personal", title: "학부모 상담", start: "2026-12-14 16:20", end: "2026-12-14 17:00" }],
      gapLines: gaps,
    });
    expect(links[0]).toBe("「2학기 기말고사」(12월 16일(수)~18일(금)) 전에 평가 빈칸이 남아 있음: 2학년 과학(16명): 수행평가 3명, 세특 16명");
    expect(links[1]).toBe("「2학기 기말고사」 기간에 잡힌 내 수업 1회(12월 16일(수) 11:25 2학년 과학): 시험 시간표에 맞춰 그대로 하는지 확인 필요");
    expect(links[2]).toMatch(/^「학부모 상담」\(12월 14일\(월\) 16:20\)/);
  });

  test("상담 학생에게 빈칸이 있으면 그 일이 먼저다", () => {
    const meeting = { kind: "personal", title: "학부모 상담(홍길동03 학부모)", start: "2026-12-14 16:20", end: "2026-12-14 17:00" };
    const links = dayLinks({ events: [science, exam, meeting], gapLines: gaps, meetingNote: "홍길동03 학생 평가 빈칸: 2학년 과학 수행평가" });
    expect(links[0]).toBe("「학부모 상담(홍길동03 학부모)」(12월 14일(월) 16:20) 전에 홍길동03 학생 평가 빈칸: 2학년 과학 수행평가");
    expect(links[1]).toMatch(/^「2학기 기말고사」.*전에 평가 빈칸/);
  });
});

describe("get_my_day 실행", () => {
  const at = (stamp) => new Date(`${stamp}+09:00`);
  const ctx = {
    academyId: "a1",
    user: { _id: "u1", auth: "member" },
    registration: { role: "teacher" },
    school: { _id: "s1" },
    seasonId: "season1",
    now: "2026-12-11T00:00:00Z",
    listPersonalEvents: async () => [
      { title: "2학년 과학", sourceType: "syllabus", start: at("2026-12-11T11:25:00"), end: at("2026-12-11T12:10:00") },
      { title: "학부모 상담", start: at("2026-12-14T16:20:00"), end: at("2026-12-14T17:00:00") },
    ],
    listSchoolEvents: async () => [
      { title: "2학기 기말고사", isAllDay: true, start: new Date("2026-12-16T00:00:00Z"), end: new Date("2026-12-18T00:00:00Z") },
    ],
    deps: {
      getSchoolTodosForUser: async () => ({ items: [] }),
      getCourseTodosForUser: async () => ({
        items: [
          { kind: "confirmPending", syllabusTitle: "1학년 국어" },
          { kind: "evaluation", syllabusTitle: "2학년 과학", evalStatus: "평가중", missingEvalLabels: ["세특", "수행평가"] },
        ],
      }),
    },
    loadCourseEvaluations: async () => ({
      courses: [{ classTitle: "2학년 과학", enrolled: 16, items: [{ label: "세특", left: 16 }, { label: "수행평가", left: 3 }] }],
    }),
  };

  test("오늘 일정, 내 할 일, 다가오는 시험과 평가 빈칸 이음", async () => {
    const out = await getMyDay.handler(ctx, {});
    expect(out.error).toBeUndefined();
    expect(out.schedule).toBe("12월 11일(금): 11:25~12:10 2학년 과학(수업)");
    expect(out.mine).toBe("1. 수업 평가 입력 1개 수업: 2학년 과학(세특·수행평가)");
    expect(out.waiting).toMatch(/담당 선생님 확인을 기다리는 수업 1개/);
    expect(out.ahead).toEqual(["12월 14일(월) 16:20 학부모 상담", "12월 16일(수)~18일(금) 2학기 기말고사(학교)"]);
    expect(out.links[0]).toMatch(/^「2학기 기말고사」.*수행평가 3명/);
    expect(mustSayLines(out.mustSay)).toEqual(["다가오는 일: 12월 16일(수)~18일(금) 2학기 기말고사(학교)"]);
    expect(out.display).toBe("오늘 12월 11일(금): 수업 1개(첫 수업 11:25), 일정 0건. 내가 할 일 1가지, 이후 7일 다가오는 일 2건");
  });

  test("한 주는 날마다", async () => {
    const out = await getMyDay.handler(ctx, { date: "2026-12-14", days: 7 });
    expect(out.schedule.split("\n")).toHaveLength(7);
    expect(out.schedule).toMatch(/12월 17일\(목\): 종일 2학기 기말고사\(학교, 3일 중 2일째\)/);
  });

  test("지난 날 겹침·바쁜 날은 셈에서 뺀다(토요일에 이번 주를 물은 경우)", async () => {
    const clashCtx = {
      ...ctx,
      now: "2026-12-12T05:00:00Z",
      listPersonalEvents: async () => [
        { title: "한국사", sourceType: "syllabus", start: at("2026-12-08T09:05:00"), end: at("2026-12-08T10:35:00") },
        { title: "교직원 회의", start: at("2026-12-08T09:30:00"), end: at("2026-12-08T10:00:00") },
        { title: "주말 연수", start: at("2026-12-13T10:00:00"), end: at("2026-12-13T12:00:00") },
        { title: "온라인 모임", start: at("2026-12-13T11:00:00"), end: at("2026-12-13T11:30:00") },
      ],
    };
    const out = await getMyDay.handler(clashCtx, { date: "2026-12-07", days: 7 });
    expect(out.clashes).toEqual([expect.stringMatching(/^12월 13일\(일\) 10:00~12:00 주말 연수/)]);
    expect(out.passed).toMatch(/^12월 7일\(월\)부터 12월 11일\(금\)까지는 지난 날/);
    expect(out.busiest || "").not.toMatch(/12월 8일/);
  });

  test("토요일에 이번 주 수업 준비를 물으면 다음 주를 읽고 그 사실을 준다(#757)", async () => {
    const satCtx = { ...ctx, now: "2026-12-12T08:00:00Z", userMessage: "이번 주 수업 준비 정리해 줘" };
    const out = await getMyDay.handler(satCtx, { date: "2026-12-07", days: 7 });
    expect(out.weekShift).toBe(
      "오늘(12월 12일(토))은 주말이라 12월 7일(월)~12월 13일(일) 주의 수업은 모두 끝났습니다. 준비는 다음 주(12월 14일(월)~12월 18일(금))를 기준으로 읽었습니다."
    );
    expect(out.schedule.split("\n")[0]).toMatch(/^12월 14일\(월\)/);
    expect(mustSayLines(out.mustSay)[0]).toMatch(/준비는 다음 주/);
  });

  test("준비가 아닌 정리이거나 학교 날이 남았으면 준비 바꿈은 없다", async () => {
    const sat = await getMyDay.handler({ ...ctx, now: "2026-12-12T08:00:00Z", userMessage: "이번 주 어땠는지 정리해 줘" }, { date: "2026-12-07", days: 7 });
    // 정리는 다음 주로 넘기지 않고, 캘린더와 같은 그 주(일~토)로 본다(#901).
    expect(sat.weekShift).toBe("이번 주는 캘린더 화면과 같은 일~토 기간(12월 6일(일)~12월 12일(토))으로 읽었습니다.");
    const thu = await getMyDay.handler({ ...ctx, now: "2026-12-10T08:00:00Z", userMessage: "이번 주 수업 준비" }, { date: "2026-12-07", days: 7 });
    expect(thu.weekShift).toBeUndefined();
  });

  test("일요일에 이번 주를 물으면 캘린더처럼 오늘(일)~토요일을 읽고 그 기간을 준다(#901)", async () => {
    const sunCtx = { ...ctx, now: "2026-12-13T00:00:00Z", userMessage: "이번 주 내 일정 알려줘" };
    const out = await getMyDay.handler(sunCtx, { date: "2026-12-07", days: 7 });
    expect(out.weekShift).toBe("이번 주는 캘린더 화면과 같은 일~토 기간(12월 13일(일)~12월 19일(토))으로 읽었습니다.");
    // 화요일에도 월~일(12/14~12/20)이 아니라 캘린더와 같은 12/13~12/19로 읽는다(#901 12/15 재검증).
    const tue = await getMyDay.handler({ ...sunCtx, now: "2026-12-15T00:00:00Z" }, { date: "2026-12-14", days: 7 });
    expect(mustSayLines(tue.mustSay)[0]).toMatch(/12월 13일\(일\)~12월 19일\(토\)/);
    expect(mustSayLines(out.mustSay)[0]).toMatch(/12월 13일\(일\)~12월 19일\(토\)/);
    expect(out.summary).toMatch(/첫 줄/);
  });

  test("한 주를 물으면 바꿈이 없어도 답 첫 줄에 읽은 기간을 넣게 한다(#901 재시험)", async () => {
    const sunCtx = { ...ctx, now: "2026-12-13T00:00:00Z", userMessage: "이번 주 내 일정 알려줘" };
    const out = await getMyDay.handler(sunCtx, { date: "2026-12-13", days: 7 });
    expect(out.weekShift).toBeUndefined();
    expect(out.summary).toMatch(/^답 첫 줄은 「이번 주\(12월 13일\(일\)~12월 19일\(토\)\) 일정입니다」/);
    const next = await getMyDay.handler({ ...ctx, now: "2026-12-10T00:00:00Z", userMessage: "다음주 일정 정리" }, { date: "2026-12-14", days: 7 });
    expect(next.summary).toMatch(/^답 첫 줄은 「다음 주\(12월 14일\(월\)~12월 20일\(일\)\) 일정입니다」/);
    const day = await getMyDay.handler({ ...ctx, now: "2026-12-10T00:00:00Z", userMessage: "이번 주 목요일 일정" }, { date: "2026-12-10", days: 1 });
    expect(day.summary).not.toMatch(/답 첫 줄은/);
    const shifted = await getMyDay.handler(sunCtx, { date: "2026-12-07", days: 7 });
    expect(shifted.summary.match(/첫 줄/g)).toHaveLength(1);
  });

  test("말한 기간(21일부터 25일까지)은 모델이 달력 한 주로 넓혀 불러도 그대로 읽는다(r6 db-week)", async () => {
    const said = { ...ctx, now: "2026-12-17T00:00:00Z", userMessage: "다음 주 12월 21일부터 25일까지 한눈에 정리해 줘" };
    const out = await getMyDay.handler(said, { date: "2026-12-20", days: 7 });
    expect(out.summary).toMatch(/12월 21일\(월\)~12월 25일\(금\)/);
    expect(out.summary).not.toMatch(/12월 20일|12월 26일/);
    expect(out.weekShift).toBeUndefined();
  });

  test("일요일이 아니거나 이번 주가 아니거나 이미 오늘부터 읽으면 그대로 둔다", () => {
    const base = { from: "2026-12-07", days: 7, today: "2026-12-13", message: "이번 주 일정" };
    expect(calendarWeekShift(base)).toBe("2026-12-13");
    expect(calendarWeekShift({ ...base, today: "2026-12-12" })).toBe("2026-12-06");
    expect(calendarWeekShift({ ...base, today: "2026-12-15", from: "2026-12-14" })).toBe("2026-12-13");
    expect(calendarWeekShift({ ...base, today: "2026-12-12", message: "이번 주 수업 준비" })).toBe("");
    expect(calendarWeekShift({ ...base, message: "지난주 일정" })).toBe("");
    expect(calendarWeekShift({ ...base, from: "2026-12-13" })).toBe("");
    expect(calendarWeekShift({ ...base, from: "2026-12-14" })).toBe("");
    expect(calendarWeekShift({ ...base, days: 1 })).toBe("");
  });

  test("학생은 쓸 수 없다", async () => {
    const out = await getMyDay.handler({ ...ctx, registration: { role: "student" } }, {});
    expect(out.error).toBeTruthy();
  });
});

describe("상담 학생 평가 빈칸과 다음 수업일(2026-12-12 하루 평가: 토요일 정리에 월요일 수업·상담 준비가 없음)", () => {
  test("여러 수업 모양과 한 수업 모양을 다 읽는다", () => {
    const many = {
      detail: false,
      byStudent: true,
      courses: [
        { classTitle: "2학년 과학", students: [{ name: "홍길동03", missing: ["수행평가"] }] },
        { classTitle: "창의융합 프로젝트", students: [{ name: "홍길동03", missing: ["세특"] }] },
      ],
    };
    expect(studentGapNote("홍길동03", many)).toBe("홍길동03 학생 평가 빈칸: 2학년 과학 수행평가, 창의융합 프로젝트 세특");
    const one = { detail: true, courses: [{ classTitle: "2학년 과학" }], students: [{ name: "홍길동03" }] };
    expect(studentGapNote("홍길동03", one)).toBe("홍길동03 학생 평가는 다 채워져 있음");
    expect(studentGapNote("홍길동09", one)).toBe("");
  });

  test("상담 이음에 학생 빈칸을 넣는다", () => {
    const meeting = { kind: "personal", title: "학부모 상담(홍길동03 학부모)", start: "2026-12-14 16:20", end: "2026-12-14 17:00" };
    const [link] = dayLinks({ events: [meeting], meetingNote: "홍길동03 학생 평가 빈칸: 2학년 과학 수행평가" });
    expect(link).toBe("「학부모 상담(홍길동03 학부모)」(12월 14일(월) 16:20) 전에 홍길동03 학생 평가 빈칸: 2학년 과학 수행평가");
  });

  test("상담 학생을 찾아 본 사실은 준비할 때 알 것으로 적고, 기록을 볼 수 있다고 약속하지 않는다", () => {
    const meeting = { kind: "personal", title: "학부모 상담(시험학생API 학부모)", start: "2026-12-18 13:10", end: "2026-12-18 13:55" };
    const [link] = dayLinks({ events: [meeting], meetingNote: "시험학생API 학생은 이번 학기 이 학교 명부에 없음(미리 볼 학생 기록 없음)" });
    expect(link).toBe("「학부모 상담(시험학생API 학부모)」(12월 18일(금) 13:10) 준비: 시험학생API 학생은 이번 학기 이 학교 명부에 없음(미리 볼 학생 기록 없음)");
    const [plain] = dayLinks({ events: [{ ...meeting, title: "학부모 상담" }] });
    expect(plain).toBe("「학부모 상담」(12월 18일(금) 13:10) 전에 상담에서 나눌 이야기·요청 사항을 정리해 둘 것");
  });

  test("다음 수업 있는 날 한 줄", () => {
    const mon = { kind: "class", title: "2학년 과학", start: "2026-12-14 09:00", end: "2026-12-14 09:45" };
    const meeting = { kind: "personal", title: "학부모 상담", start: "2026-12-14 16:20", end: "2026-12-14 17:00" };
    expect(nextSchoolDayLine([meeting, mon, science], "2026-12-12")).toBe(
      "12월 14일(월): 09:00~09:45 2학년 과학(수업) · 16:20~17:00 학부모 상담"
    );
    expect(nextSchoolDayLine([meeting], "2026-12-12")).toBe("");
  });

  test("토요일 하루 정리: 다음 수업일과 상담 학생 빈칸", async () => {
    const at = (stamp) => new Date(`${stamp}+09:00`);
    const asked = [];
    const out = await getMyDay.handler(
      {
        academyId: "a1",
        user: { _id: "u1", auth: "member" },
        registration: { role: "teacher" },
        school: { _id: "s1" },
        seasonId: "season1",
        now: "2026-12-12T01:00:00Z",
        listPersonalEvents: async () => [
          { title: "2학년 과학", sourceType: "syllabus", start: at("2026-12-14T09:00:00"), end: at("2026-12-14T09:45:00") },
          { title: "학부모 상담(홍길동03 학부모)", start: at("2026-12-14T16:20:00"), end: at("2026-12-14T17:00:00") },
        ],
        listSchoolEvents: async () => [],
        deps: { getSchoolTodosForUser: async () => ({ items: [] }), getCourseTodosForUser: async () => ({ items: [] }) },
        loadCourseEvaluations: async (args) => {
          asked.push(args.student);
          return { detail: false, courses: [{ classTitle: "2학년 과학", students: [{ name: "홍길동03", missing: ["수행평가"] }] }] };
        },
      },
      {}
    );
    expect(out.error).toBeUndefined();
    expect(out.schedule).toBe("12월 12일(토): 일정 없음");
    expect(out.nextSchoolDay).toMatch(/^12월 14일\(월\): 09:00~09:45 2학년 과학\(수업\)/);
    expect(out.summary).toMatch(/nextSchoolDay/);
    expect(asked).toEqual(["홍길동03"]);
    expect(out.firstStep).toBe("「학부모 상담(홍길동03 학부모)」(12월 14일(월) 16:20) 전에 홍길동03 학생 평가 빈칸: 2학년 과학 수행평가");
    expect(out.summary).toMatch(/firstStep을 먼저 하라고/);
  });
});

describe("아직 시작 전과 놓친 빈칸", () => {
  const courses = [
    { classTitle: "1학년 과학", enrolled: 14, items: [{ label: "세특", left: 14 }] },
    { classTitle: "2학년 과학", enrolled: 16, items: [{ label: "수행평가", left: 3 }, { label: "세특", left: 16 }] },
  ];
  test("놓친 빈칸이 있는 수업을 앞에 둔다", () => {
    expect(evaluationGapLines(courses)[0]).toMatch(/^2학년 과학/);
  });
  test("반 전원이 빈 항목은 학생 빈칸에서 뺀다", () => {
    const notStarted = notStartedLabels(courses);
    expect([...notStarted]).toEqual(["1학년 과학 세특", "2학년 과학 세특"]);
    const found = { courses: [{ classTitle: "2학년 과학", students: [{ name: "홍길동03", missing: ["수행평가", "세특"] }] }] };
    expect(studentGapNote("홍길동03", found, notStarted)).toBe("홍길동03 학생 평가 빈칸: 2학년 과학 수행평가");
    const onlyFresh = { courses: [{ classTitle: "2학년 과학", students: [{ name: "홍길동04", missing: ["세특"] }] }] };
    expect(studentGapNote("홍길동04", onlyFresh, notStarted)).toBe("홍길동04 학생만 빠진 평가는 없음(반 전체가 아직 안 쓴 항목만 남음)");
  });
});
