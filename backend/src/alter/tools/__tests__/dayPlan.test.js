import { adviceAnswer, dayPlan, keepAdvice, PLAN_LIMIT } from "../lib/dayPlan.js";
import { saidSpanDays } from "../lib/dayPrep.js";
import { asksDayAdvice, asksDaySummary, asksDayView, asksFreeTimeUse } from "../../routing/rules/dayAsk.js";

// 2026-12-17 daybrief r2: 조언 질문에도 하루 전체를 늘어놓고, 먼저 할 것은 늘 겹침 조정이었다.
const today = "2026-12-17";
const base = { nowStamp: "2026-12-17 07:30", today, to: today };

describe("조언 답은 코드가 고른 2~3개를 하는 시각 차례로", () => {
  test("리마인더 시각·겹침 시작·마감 시각 가운데 이른 것부터 고르고 차례대로 번호를 매긴다", () => {
    const plan = dayPlan({
      ...base,
      reminders: [{ title: "출장 서류 내기", at: "2026-12-17 08:20", overdue: false }],
      clashes: [{ at: "2026-12-17 14:00", line: "14:00 학년 회의와 14:00 학부모 상담이 겹침" }],
      closing: [{ title: "수행평가 제출", board: "2학년 과학", closeDay: today, closeTime: "18:00", total: 20, missing: 4 }],
      todos: ["1. 채점 6건"],
      blocks: [{ from: "10:40", to: "11:20", minutes: 40 }, { from: "13:00", to: "13:50", minutes: 50 }],
    });
    expect(plan.steps).toHaveLength(PLAN_LIMIT);
    expect(plan.steps[0]).toMatch(/^1\. 오늘 08:20 리마인더: 출장 서류 내기|^1\. .*08:20.*출장 서류/);
    expect(plan.steps[1]).toMatch(/^2\. 빈 시간 10:40~11:20\(40분\)에 겹친 일정 정리/);
    expect(plan.steps[2]).toMatch(/^3\. 빈 시간 13:00~13:50\(50분\)에 마감 전 확인: 「수행평가 제출」/);
    expect(plan.more).toBe(1);
    // 고르지 못한 것은 수만 주지 않고 이름으로 준다(r4 db-first-step: 「2가지 더」라 하고 마감을 빼고 다른 줄로 채움).
    expect(plan.rest).toEqual(["채점 6건"]);
    // 먼저 할 한 가지와 까닭은 코드가 짓는다(r10·r12 db-first-step: 까닭이 빠지거나 그 줄이 없었다).
    expect(plan.firstLine).toEqual({ text: "먼저 출장 서류 내기부터 하세요. 오늘 08:20에 시각이 걸린 일이라 가장 먼저 다가옵니다.", name: "출장 서류 내기" });
  });

  test("시각이 지난 일은 빼되, 지난 리마인더는 지금 할 일로 남긴다", () => {
    const plan = dayPlan({
      ...base,
      nowStamp: "2026-12-17 15:00",
      reminders: [{ title: "학부모 전화", at: "2026-12-17 09:00", overdue: true }],
      clashes: [{ at: "2026-12-17 14:00", line: "이미 지난 겹침" }],
    });
    expect(plan.steps).toEqual(["1. 리마인더(시각 지남): 학부모 전화"]);
    expect(plan.more).toBe(0);
    expect(plan.firstLine.text).toBe("먼저 학부모 전화부터 하세요. 리마인더 시각이 이미 지났습니다.");
  });

  test("시험 기간이 여럿이면 다가오는 시험마다 첫 수업 확인을 넣는다(첫 시험만 보지 않음)", () => {
    const events = [
      { kind: "school", title: "1차 기말고사", start: "2026-12-21", end: "2026-12-22", allDay: true },
      { kind: "class", title: "2학년 과학", start: "2026-12-21 11:25", end: "2026-12-21 12:10" },
      { kind: "school", title: "2차 기말고사", start: "2026-12-28", end: "2026-12-29", allDay: true },
      { kind: "class", title: "3학년 과학", start: "2026-12-28 09:00", end: "2026-12-28 09:45" },
    ];
    const plan = dayPlan({ ...base, to: "2026-12-31", events });
    expect(plan.steps).toHaveLength(2);
    expect(plan.steps[0]).toMatch(/「2학년 과학」 전에: 「1차 기말고사」 기간/);
    expect(plan.steps[1]).toMatch(/「3학년 과학」 전에: 「2차 기말고사」 기간/);
  });

  test("「빈 시간에 뭘」은 빈 칸에 넣을 일만 고르고 시각이 정해진 일은 alsoDue로 돌린다(r8 db-free-time)", () => {
    const plan = dayPlan({
      ...base,
      freeOnly: true,
      reminders: [{ title: "과학실 시약 점검", at: "2026-12-17 08:20", overdue: false }],
      clashes: [{ at: "2026-12-17 14:00", line: "14:00 학년 회의와 14:00 학부모 상담이 겹침" }],
      closing: [{ title: "수행평가 제출", board: "2학년 과학", closeDay: today, closeTime: "18:00", total: 20, missing: 4 }],
      blocks: [{ from: "10:40", to: "11:20", minutes: 40 }, { from: "13:00", to: "13:50", minutes: 50 }],
    });
    expect(plan.steps).toHaveLength(2);
    expect(plan.steps[0]).toMatch(/^1\. 빈 시간 10:40~11:20\(40분\)에 겹친 일정 정리/);
    expect(plan.steps[1]).toMatch(/^2\. 빈 시간 13:00~13:50\(50분\)에 마감 전 확인/);
    expect(plan.rest[0]).toMatch(/08:20 리마인더: 과학실 시약 점검/);
    // 「넣었습니다」는 카드 전 완료 말투로 읽혀 결과 점검 모델이 답을 고쳐 썼다(r14 db-free-time).
    expect(plan.firstLine.text).toBe("먼저 겹친 일정 정리부터 하세요. 늦어도 오늘 14:00까지 끝내야 해서 그 전 첫 빈 시간(10:40~11:20)에 하면 됩니다.");
    expect(asksFreeTimeUse("12월 18일 빈 시간에 뭘 하면 좋을까?")).toBe(true);
    expect(asksFreeTimeUse("12월 18일에 출근하면 뭐부터 하면 돼?")).toBe(false);
  });

  test("고르지 못한 것은 이름·시각만 짧게 준다(r16 db-overwhelmed: 90자로 잘린 「…, 마감…」이 답에 옮겨짐)", () => {
    const plan = dayPlan({
      ...base,
      reminders: [{ title: "출장 서류 내기", at: "2026-12-17 08:20", overdue: false }],
      clashes: [{ at: "2026-12-17 09:00", line: "09:00 학년 회의와 09:00 학부모 상담이 겹침" }],
      closing: [
        { title: "수행평가 제출", board: "2학년 과학", closeDay: today, closeTime: "10:00", total: 20, missing: 4 },
        { title: "탐구 보고서", board: "2학년 과학", closeDay: "2026-12-20", closeTime: "23:59", total: 20, missing: 20 },
      ],
    });
    expect(plan.rest).toEqual(["「탐구 보고서」 12월 20일(일) 23:59 마감 전 확인"]);
  });

  test("물은 기간 안에 할 일이 없으면 기간 뒤의 일을 먼저 할 것으로 권하지 않는다(r11 db2-thursday)", () => {
    const events = [
      { kind: "school", title: "기말고사", start: "2026-12-21", end: "2026-12-22", allDay: true },
      { kind: "class", title: "과학 탐구", start: "2026-12-21 09:50", end: "2026-12-21 10:35", allDay: false },
    ];
    const plan = dayPlan({ ...base, nowStamp: "2026-12-17 07:30", today, to: today, events });
    expect(plan.steps[0]).toMatch(/12월 21일\(월\) 09:50 「과학 탐구」 전에/);
    expect(plan.firstLine).toBeUndefined();
    // 없다는 것도 코드가 한 줄로 말한다(#1943: 없으면 모델이 기간 밖 일을 「먼저」로 스스로 권함).
    expect(plan.noneLine).toBe("12월 17일(목)에는 먼저 챙길 일이 따로 없습니다.");
  });

  test("여러 날을 볼 때는 빈 시간에 넣지 않는다", () => {
    const plan = dayPlan({ ...base, to: "2026-12-20", todos: ["1. 채점 6건"], blocks: [] });
    expect(plan.steps).toEqual(["1. 채점 6건"]);
    expect(plan.firstLine.text).toMatch(/^먼저 채점 6건부터 하세요\. 12월 20일\(.\) 안에 끝낼 일 가운데 가장 앞입니다\.$/);
  });

  test("답에는 일정 전체 대신 plan과 첫 단계만 싣는다", () => {
    const plan = { steps: ["1. 오늘 08:20 리마인더: 출장 서류 내기", "2. 채점 6건"], more: 3, rest: ["마감 전 확인: 「탐구 보고서」 17:00"] };
    const answer = adviceAnswer({ head: "오늘 수업 2개", plan, freeTime: "10:40~11:20(40분)" });
    expect(answer.plan).toEqual(plan.steps);
    expect(answer.firstStep).toBe("오늘 08:20 리마인더: 출장 서류 내기");
    expect(answer.moreCount).toBe(3);
    expect(answer.summary).toMatch(/plan의 차례대로 2가지/);
    expect(answer.summary).toMatch(/3가지는 alsoDue/);
    expect(answer.alsoDue).toEqual(["마감 전 확인: 「탐구 보고서」 17:00"]);
    expect(answer).not.toHaveProperty("agenda");
    expect(answer).not.toHaveProperty("firstLine");
    const turnFacts = {};
    const withFirst = { ...plan, firstLine: { text: "먼저 A부터 하세요. 까닭.", name: "A" } };
    const withLine = keepAdvice(turnFacts, withFirst, adviceAnswer({ head: "h", plan: withFirst }));
    expect(withLine.firstLine).toBe("먼저 A부터 하세요. 까닭.");
    expect(withLine).not.toHaveProperty("firstName");
    expect(withLine.summary).toMatch(/firstLine을 그대로/);
    expect(turnFacts.dayAdvice).toEqual({ firstLine: "먼저 A부터 하세요. 까닭.", name: "A" });
  });
});

describe("조언 질문 알아보기", () => {
  test.each(["일이 너무 밀렸는데 뭐부터 하지?", "오늘 우선순위 정해 줘", "빈 시간에 뭐 하면 좋을까", "기말고사 전에 끝내야 할 거 알려 줘"])("%s", (text) => {
    expect(asksDayAdvice(text)).toBe(true);
  });
  test.each(["오늘 일정 알려 줘", "내일 수업 몇 개야"])("%s는 조언 질문이 아님", (text) => {
    expect(asksDayAdvice(text)).toBe(false);
  });
});

describe("시험 기간은 학교 일정만, 「시험 전에」는 다가오는 시험 앞(daybrief r3)", () => {
  const events = [
    { kind: "school", title: "2학기 기말고사", start: "2026-12-16", end: "2026-12-18", allDay: true },
    { kind: "class", title: "과학 탐구", start: "2026-12-18 09:05", end: "2026-12-18 09:50" },
    { kind: "personal", title: "학부모 상담(시험학생API 학부모)", start: "2026-12-18 13:10", end: "2026-12-18 13:55" },
    { kind: "school", title: "2학기 기말고사 주간", start: "2026-12-21", end: "2026-12-23", allDay: true },
  ];
  test("개인 일정 이름의 「시험」은 시험 기간으로 보지 않는다", () => {
    const plan = dayPlan({ ...base, to: "2026-12-23", events });
    expect(plan.steps.join("\n")).not.toMatch(/학부모 상담.*기간이라/);
    expect(plan.steps).toHaveLength(1);
  });
  test("진행 중인 시험이 아니라 아직 시작하지 않은 시험을 nextExam으로 준다", () => {
    const plan = dayPlan({ ...base, to: "2026-12-23", events });
    expect(plan.ahead).toBe("12월 21일(월)~12월 23일(수) 2학기 기말고사 주간");
    expect(adviceAnswer({ head: "h", plan }).nextExam).toBe(plan.ahead);
  });
});

describe("날짜·기간의 내 수업·일정을 묻는 말(하루 정리가 바탕)", () => {
  test.each(["12월 18일 내 수업 몇 개야?", "다음 주 12월 21일부터 25일까지 한눈에 정리해 줘", "내일 일정 뭐 있어?", "금요일 할 일 알려 줘", "12월 18일 마감인 거 뭐 있어?", "12월 18일 오후에 비는 시간 언제야?", "12월 18일 학부모 상담 전에 뭘 챙기면 돼?"])("%s", (text) => {
    expect(asksDayView(text)).toBe(true);
  });
  test.each(["내일 3시에 회의 일정 추가해 줘", "다음 주 화요일 회의 옮겨 줘", "수업 계획서 보여 줘", "기말고사 범위가 어디야?", "이번 주 학교 일정을 알려 줘", "모레 오전 9시에 성적 마감 확인하라고 알려 줘"])("%s는 아님", (text) => {
    expect(asksDayView(text)).toBe(false);
  });
});

describe("정리를 묻는 말(asksDaySummary)에만 다가오는 시험을 꼭 말할 사실로", () => {
  test.each(["12월 18일 내 수업 몇 개야?", "내일 일정 뭐 있어?", "12월 18일 오후에 비는 시간 언제야?", "12월 18일 마감인 거 뭐 있어?", "12월 18일 학부모 상담 전에 뭘 챙기면 돼?", "12월 18일 아침에 잊지 말아야 할 거 있어?", "내일 3시에 회의 일정 추가해 줘"])("%s → 정리 아님", (text) => {
    expect(asksDaySummary(text)).toBe(false);
  });
  test.each(["다음 주 12월 21일부터 25일까지 한눈에 정리해 줘", "12월 18일 하루 정리해 줘", "오늘 할 일 정리해 줘", "12월 22일 화요일 일정 정리해 줘"])("%s → 정리", (text) => {
    expect(asksDaySummary(text)).toBe(true);
  });
});

describe("말한 기간을 읽을 날로(saidSpanDays)", () => {
  test("달 없이 말한 끝날·해 넘김·7일 넘는 기간", () => {
    expect(saidSpanDays("다음 주 12월 21일부터 25일까지 한눈에 정리해 줘", "2026-12-17")).toEqual({ from: "2026-12-21", days: 5 });
    expect(saidSpanDays("12월 30일~1월 2일 일정 정리해 줘", "2026-12-17")).toEqual({ from: "2026-12-30", days: 4 });
    expect(saidSpanDays("12월 1일부터 12월 20일까지 정리해 줘", "2026-12-17")).toBeNull();
    expect(saidSpanDays("12월 18일 하루 정리해 줘", "2026-12-17")).toBeNull();
  });
});

test("앞의 날짜가 기간이 아니어도 뒤에 말한 기간을 읽는다 (#2627)", () => {
  expect(saidSpanDays("오늘(12월 23일)과 이번 주(12월 21일~27일) 내 일정을 모두 알려 줘.", "2026-12-23")).toEqual({ from: "2026-12-21", days: 7 });
});
