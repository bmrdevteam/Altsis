import getMyDay, { DAY_SECTIONS, classPrepLines, dayLinks } from "../defs/getMyDay.tool.js";
import { agendaByDay } from "../lib/dayAgenda.js";
import { dayPlan } from "../lib/dayPlan.js";
import { urgentClosing } from "../lib/dayLinks.js";
import { busiestDay, dayLoads, findClashes, freeBlocks, freeLine, workdayFromRows } from "../lib/dayModel.js";
import { chatLines, closingLines, loadDayExtras, noticeLines, reminderLines } from "../lib/daySources.js";

// 2026-12-12 하루 정리 영역 점검: 아침 정리에 리마인더·받은 메시지·내 활동 마감·시간 겹침·빈 시간이 없었다.
const rows = [
  { label: "아침묵상", start: "07:00", end: "07:30" },
  { label: "1교시", start: "09:05", end: "09:50" },
  { label: "2교시", start: "09:50", end: "10:35" },
  { label: "점심식사", start: "12:10", end: "13:10" },
  { label: "7교시", start: "14:50", end: "15:35" },
  { label: "방과후 1교시", start: "16:00", end: "16:45" },
];
const monday = [
  { kind: "class", title: "2학년 과학", start: "2026-12-14 09:50", end: "2026-12-14 10:35" },
  { kind: "class", title: "창의융합", start: "2026-12-14 13:10", end: "2026-12-14 14:00" },
  { kind: "personal", title: "학부모 상담", start: "2026-12-14 16:20", end: "2026-12-14 17:00" },
  { kind: "school", title: "교직원 회의", start: "2026-12-14 16:30", end: "2026-12-14 17:30" },
];
const exam = { kind: "school", title: "기말고사", start: "2026-12-16", end: "2026-12-18", allDay: true };

describe("시간 셈(겹침·빈 시간·바쁜 날)", () => {
  test("겹친 일정을 날짜·시각·제목으로", () => {
    const [clash] = findClashes(monday, "2026-12-14", "2026-12-20");
    expect(clash.line).toBe("12월 14일(월) 16:20~17:00 학부모 상담과 16:30~17:30 교직원 회의 시간이 겹침");
    expect(findClashes([monday[0], monday[1]], "2026-12-14", "2026-12-14")).toEqual([]);
  });

  test("여러 날 시각 일정은 걸친 날마다 시간을 차지한다", () => {
    const camp = { kind: "personal", title: "수련회", start: "2026-12-14 09:00", end: "2026-12-15 15:00" };
    const science = { kind: "class", title: "과학", start: "2026-12-15 13:10", end: "2026-12-15 14:00" };
    expect(findClashes([camp, science], "2026-12-14", "2026-12-15")[0].line).toBe(
      "12월 15일(화) 00:00~15:00 수련회와 13:10~14:00 과학 시간이 겹침"
    );
  });

  test("시간표 양식의 교시로 근무 시간을 잡고 점심은 뺀다(방과후 교시는 넣지 않음)", () => {
    const workday = workdayFromRows(rows);
    expect(workday).toEqual({ start: 545, end: 935, blocked: [{ from: 730, to: 790, label: "점심식사" }], source: "시간표 양식" });
    expect(workdayFromRows([{ label: "점심", start: "12:00", end: "13:00" }])).toBeNull();
  });

  test("빈 시간: 수업·일정·점심을 빼고 30분 이상만, 지금 이후만", () => {
    const workday = workdayFromRows(rows);
    expect(freeLine(freeBlocks(monday, "2026-12-14", { workday }))).toBe("09:05~09:50(45분), 10:35~12:10(95분), 14:00~15:35(95분)");
    expect(freeLine(freeBlocks(monday, "2026-12-14", { workday, nowMinutes: 11 * 60 }))).toBe("11:00~12:10(70분), 14:00~15:35(95분)");
    // 종일 학교 행사 날도 빈 시간은 내고, 그 행사 이름을 달아 일정에 없는 감독 등은 못 뺐다고 밝히게 한다
    const examDay = freeBlocks([exam], "2026-12-16", { workday });
    expect(freeLine(examDay)).toBe("09:05~12:10(185분), 13:10~15:35(145분)");
    expect(examDay.schoolDay).toBe(exam.title);
    // 시간표 양식이 없으면 첫 일정과 마지막 일정 사이만
    expect(freeLine(freeBlocks(monday, "2026-12-14"))).toBe("10:35~13:10(155분), 14:00~16:20(140분)");
  });

  test("한 주에서 가장 바쁜 날, 같으면 고르지 않는다", () => {
    const items = [...monday, exam, { kind: "class", title: "2학년 과학", start: "2026-12-16 11:25", end: "2026-12-16 12:10" }];
    expect(busiestDay(dayLoads(agendaByDay(items, "2026-12-14", "2026-12-18"), items)).line).toBe(
      "가장 바쁜 날은 12월 14일(월): 수업 2개, 다른 일정 2건"
    );
    const even = [monday[0], { ...monday[0], start: "2026-12-15 09:50", end: "2026-12-15 10:35" }];
    expect(busiestDay(dayLoads(agendaByDay(even, "2026-12-14", "2026-12-15"), even))).toBeNull();
  });
});

describe("수업 준비 차례", () => {
  test("수업 이름별로 묶어 가까운 수업부터, 지난 수업과 기간 밖은 뺀다", () => {
    const items = [
      { kind: "class", title: "2학년 과학", start: "2026-12-11 09:50", end: "2026-12-11 10:35" },
      ...monday,
      { kind: "class", title: "2학년 과학", start: "2026-12-16 11:25", end: "2026-12-16 12:10" },
      { kind: "class", title: "생태 탐구", start: "2026-12-22 11:25", end: "2026-12-22 12:10" },
    ];
    expect(classPrepLines(items, "2026-12-12", "2026-12-18")).toEqual({
      lines: ["2학년 과학: 12월 14일(월) 09:50부터 2번", "창의융합: 12월 14일(월) 13:10"],
      nearest: "12월 14일(월) 09:50 「2학년 과학」",
    });
    expect(classPrepLines([monday[2]], "2026-12-12", "2026-12-18")).toEqual({ lines: [], nearest: "" });
  });
});

describe("챙길 것 차례", () => {
  test("겹침 → 마감 전 → 리마인더 → 시험 → 메시지, 여섯 줄까지", () => {
    const links = dayLinks({
      events: [...monday, exam, { kind: "class", title: "2학년 과학", start: "2026-12-16 11:25", end: "2026-12-16 12:10" }],
      clashLines: ["겹침"],
      closingLines: ["마감"],
      overdueLines: ["리마인더"],
      directLines: ["메시지"],
      dueLines: ["결재"],
    });
    expect(links.map((l) => l.split(": ")[0])).toEqual([
      "시간 겹침",
      "마감 전 확인",
      "내가 아직 안 낸 활동, 곧 마감",
      "끝내지 않은 리마인더",
      "「기말고사」 기간에 잡힌 내 수업 1회(12월 16일(수) 11:25 2학년 과학)",
      "답을 기다릴 수 있는 메시지",
    ]);
  });

  test("빈 시간 줄은 가장 긴 빈 시간에 할 일 하나(번호 없이)", () => {
    const blocks = [
      { from: "09:05", to: "09:50", minutes: 45 },
      { from: "10:35", to: "12:10", minutes: 95 },
    ];
    expect(dayLinks({ events: [], free: { blocks, tasks: ["1. 채점 6건"] } })).toEqual(["빈 시간 10:35~12:10(95분)에 할 수 있는 일: 채점 6건"]);
  });

  // daybrief r12 db-block-time: 정리는 마감 확인을 첫 빈 칸에, 조언은 겹침 조정을 첫 빈 칸에 넣어 같은 날 다른 시각을 권했다.
  test("빈 칸은 조언과 같은 차례로: 먼저 정리할 겹침이 앞 빈 칸을 쓰고 마감 확인은 다음 빈 칸", () => {
    const blocks = [
      { from: "09:50", to: "10:40", minutes: 50 },
      { from: "11:25", to: "12:10", minutes: 45 },
    ];
    const closing = ["「탐구 보고서」(과학 탐구) 오늘 17:00 마감, 아직 비공개"];
    const links = dayLinks({
      clashLines: ["12월 18일(금) 13:10~13:55 상담과 13:30~14:30 협의회 시간이 겹침"],
      closingLines: closing,
      free: { blocks, tasks: [] },
      dues: { clash: "2026-12-18 13:10", closing: "2026-12-18 17:00" },
    });
    expect(links[1]).toBe(`빈 시간 11:25~12:10(45분)에 마감 전 확인: ${closing[0]}`);
    const plan = dayPlan({
      nowStamp: "2026-12-18 07:00",
      today: "2026-12-18",
      to: "2026-12-18",
      clashes: [{ at: "2026-12-18 13:10", line: "겹침" }],
      closing: [{ title: "탐구 보고서", board: "과학 탐구", closeDay: "2026-12-18", closeTime: "17:00", total: 0, missing: 0, published: false }],
      blocks,
    });
    expect(plan.steps.find((line) => line.includes("마감 전 확인"))).toMatch(/빈 시간 11:25~12:10/);
  });

  // #1906: 마감 줄 뒤에 「→ 빈 시간 …에」를 붙이면 문장이 「에」에서 끊기고, 마감 줄 안에 콜론이 겹쳤다.
  test("할 일이 없으면 마감 줄을 빈 시간 앞에 두는 한 문장으로(끝이 「에」로 끊기지 않고 콜론이 겹치지 않음)", () => {
    const blocks = [{ from: "09:05", to: "12:10", minutes: 185 }];
    const closing = closingLines([{ title: "광합성 퀴즈", board: "2학년 과학", closeDay: "2026-12-15", closeTime: "17:00", total: 16, missing: 5 }], "2026-12-15");
    const [line] = dayLinks({ closingLines: closing, free: { blocks, tasks: [] } });
    expect(line).toMatch(/^빈 시간 09:05~12:10\(185분\)에 마감 전 확인: 「광합성 퀴즈」/);
    expect(line).not.toMatch(/→|에$/);
    expect(line.replace(/\d:\d/g, "").match(/:/g)).toHaveLength(1); // 시각을 뺀 콜론은 「마감 전 확인:」 하나
  });

  test("결재 대기는 따로 한 줄, 빈 시간 줄은 이미 오른 일·결재를 되풀이하지 않음", () => {
    const blocks = [{ from: "11:35", to: "16:20", minutes: 285 }];
    const tasks = [
      "내가 아직 안 낸 활동: 「2학년 과학」 「관찰 보고서」 마감 12월 16일(수)",
      "결재: 「2학년 1반」 「교외 체험학습 신청」 12월 12일(토) 올라옴",
      "결재: 「교무 업무」 「물품 구입 기안」 12월 13일(일) 올라옴",
      "내가 아직 안 낸 활동: 「창의융합 프로젝트」 「모둠 계획서」 마감 12월 17일(목)",
    ];
    const links = dayLinks({
      events: [],
      dueLines: ["「관찰 보고서」 12월 16일(수)"],
      approvalLines: tasks.filter((line) => line.startsWith("결재:")),
      free: { blocks, tasks },
    });
    expect(links).toEqual([
      "내가 아직 안 낸 활동, 곧 마감: 「관찰 보고서」 12월 16일(수)",
      "결재 대기 2건: 「2학년 1반」 「교외 체험학습 신청」 12월 12일(토) 올라옴 외 1건",
      "빈 시간 11:35~16:20(285분)에 할 수 있는 일: 내가 아직 안 낸 활동: 「창의융합 프로젝트」 「모둠 계획서」 마감 12월 17일(목)",
    ]);
  });

  test("곧 마감은 오늘·내일 마감이면서 안 낸 사람이 있거나 아직 비공개·받을 사람 0명인 것만", () => {
    const rowsIn = [
      { closeDay: "2026-12-14", total: 5, missing: 3 },
      { closeDay: "2026-12-16", total: 5, missing: 3 },
      { closeDay: "2026-12-15", total: 5, missing: 0 },
      { closeDay: "2026-12-15", total: 0, missing: 0, draft: true },
    ];
    expect(urgentClosing(rowsIn, "2026-12-14")).toEqual([rowsIn[0], rowsIn[3]]);
  });
  test("앞날을 물으면 그날과 다음 날 마감을 고른다(db43: 이틀 뒤 우선순위에서 그날 마감이 빠짐)", () => {
    const rowsIn = ["2026-12-14", "2026-12-16", "2026-12-17", "2026-12-18"].map((closeDay) => ({ closeDay, total: 5, missing: 3 }));
    expect(urgentClosing(rowsIn, "2026-12-14", "2026-12-16")).toEqual([rowsIn[1], rowsIn[2]]);
    expect(urgentClosing(rowsIn, "2026-12-14", "2026-12-10")).toEqual([rowsIn[0]]);
  });
  test("지난 마감은 이미 마감됐다고 적고 마감 전 일을 권하지 않는다", () => {
    const row = { title: "탐구 보고서", board: "과학", closeDay: "2026-12-13", closeTime: "17:00", total: 0, missing: 0 };
    expect(closingLines([{ ...row, draft: true }, { ...row, total: 5, missing: 2 }], "2026-12-14")).toEqual([
      "「탐구 보고서」(과학) 12월 13일(일) 17:00 이미 마감됨, 비공개인 채로 지남",
      "「탐구 보고서」(과학) 12월 13일(일) 17:00 이미 마감됨, 5명 중 2명 아직 안 냄",
    ]);
  });
  test("비공개·0명 활동 마감 줄(2026-12-17 하루 정리 측정: 비공개 초안 마감이 안 보임)", () => {
    expect(
      closingLines(
        [
          { title: "탐구 보고서", board: "과학 탐구", closeDay: "2026-12-18", closeTime: "17:00", total: 0, missing: 0, draft: true },
          { title: "설문", board: "과학 탐구", closeDay: "2026-12-18", closeTime: "17:00", total: 0, missing: 0 },
        ],
        "2026-12-18"
      )
    ).toEqual([
      "「탐구 보고서」(과학 탐구) 오늘 17:00 마감, 아직 비공개(학생에게 안 보임), 마감 전에 공개할지 정하기",
      "「설문」(과학 탐구) 오늘 17:00 마감, 받을 사람 0명(명단 확인)",
    ]);
  });
});

describe("원천 줄(본문 없이 누가·몇 건·언제)", () => {
  test("리마인더·메시지·알림·마감", () => {
    expect(reminderLines([{ title: "성적표 출력", at: "2026-12-14 08:30", overdue: true }], "2026-12-14")).toEqual([
      "오늘 08:30 성적표 출력(시각 지남, 아직 안 끝냄)",
    ]);
    expect(chatLines([{ from: "김민수", kind: "direct", count: 2, lastAt: "2026-12-14 07:50" }], "2026-12-14")).toEqual([
      "김민수 안 읽은 메시지 2건(마지막 오늘 07:50)",
    ]);
    expect(noticeLines([{ label: "새 글", count: 3, latest: "학년 회의 안내" }])).toEqual(["확인 안 한 새 글 3건(최근: 「학년 회의 안내」)"]);
    expect(
      closingLines([{ title: "광합성 퀴즈", board: "2학년 과학", closeDay: "2026-12-15", closeTime: "17:00", total: 16, missing: 5 }], "2026-12-14")
    ).toEqual(["「광합성 퀴즈」(2학년 과학) 12월 15일(화) 17:00 마감, 16명 중 5명 아직 안 냄"]);
  });

  test("한 원천이 실패해도 나머지는 쓰고 읽지 못한 이름을 남긴다", async () => {
    const out = await loadDayExtras(
      {
        deps: {
          loadReminders: async () => [{ title: "a" }],
          loadUnreadChats: async () => {
            throw new Error("down");
          },
          loadUncheckedNotices: async () => [],
          loadClosingActivities: async () => [],
        },
      },
      { rangeStart: new Date(), rangeEnd: new Date(), closingEnd: new Date(), now: new Date() }
    );
    expect(out.reminders).toEqual([{ title: "a" }]);
    expect(out.chats).toEqual([]);
    expect(out.unread).toEqual(["chats"]);
  });
});

describe("get_my_day: 월요일 아침 정리", () => {
  const at = (stamp) => new Date(`${stamp}+09:00`);
  const ctx = {
    academyId: "a1",
    user: { _id: "u1", auth: "member" },
    registration: { role: "teacher" },
    school: { _id: "s1" },
    seasonId: "season1",
    now: "2026-12-14T00:30:00Z", // 09:30
    listPersonalEvents: async () => [
      { title: "2학년 과학", sourceType: "syllabus", start: at("2026-12-14T09:50:00"), end: at("2026-12-14T10:35:00") },
      { title: "창의융합", sourceType: "syllabus", start: at("2026-12-14T13:10:00"), end: at("2026-12-14T14:00:00") },
      { title: "학부모 상담", start: at("2026-12-14T16:20:00"), end: at("2026-12-14T17:00:00") },
    ],
    listSchoolEvents: async () => [{ title: "교직원 회의", start: at("2026-12-14T16:30:00"), end: at("2026-12-14T17:30:00") }],
    deps: {
      getSchoolTodosForUser: async () => ({ items: [] }),
      getCourseTodosForUser: async () => ({ items: [{ kind: "evaluation", syllabusTitle: "2학년 과학", evalStatus: "평가중", missingEvalLabels: ["세특"] }] }),
      loadReminders: async () => [{ title: "성적표 출력", at: "2026-12-14 08:30", day: "2026-12-14", overdue: true }],
      loadUnreadChats: async () => [{ from: "김민수", kind: "direct", count: 2, lastAt: "2026-12-14 07:50" }],
      loadUncheckedNotices: async () => [{ kind: "newPost", label: "새 글", count: 3, latest: "학년 회의 안내" }],
      loadClosingActivities: async () => [
        { title: "광합성 퀴즈", board: "2학년 과학", closeDay: "2026-12-15", closeTime: "17:00", total: 16, missing: 5 },
      ],
      loadWorkday: async () => workdayFromRows(rows),
    },
    loadCourseEvaluations: async () => ({ courses: [] }),
  };

  test("겹침이 먼저, 마감 전 확인·리마인더·메시지·빈 시간까지 코드가 고른다", async () => {
    const out = await getMyDay.handler(ctx, {});
    expect(out.error).toBeUndefined();
    expect(out.display).toMatch(/^오늘 12월 14일\(월\): 수업 2개\(첫 수업 09:50\), 일정 2건\. .*시간 겹침 1건$/);
    expect(out.clashes).toEqual(["12월 14일(월) 16:20~17:00 학부모 상담과 16:30~17:30 교직원 회의 시간이 겹침"]);
    // 챙길 것은 중요도 차례(겹침 먼저), 먼저 할 한 가지는 조언과 같은 dayPlan 차례(시각이 지난 리마인더는 지금)와 까닭.
    expect(out.links[0]).toBe(`시간 겹침: ${out.clashes[0]}`);
    expect(out.firstStep).toBe("먼저 성적표 출력부터 하세요. 리마인더 시각이 이미 지났습니다.");
    expect(out.summary).toMatch(/firstStep을 그대로/);
    const facts = {};
    await getMyDay.handler({ ...ctx, turnFacts: facts }, {});
    expect(facts.dayClosing).toBe(out.firstStep); // 정리 답 끝 줄을 후처리가 이 줄로 맞춘다(agent/dayBriefFill.js)
    expect(out.links).toEqual(
      expect.arrayContaining([
        "마감 전 확인: 「광합성 퀴즈」(2학년 과학) 12월 15일(화) 17:00 마감, 16명 중 5명 아직 안 냄",
        "끝내지 않은 리마인더: 오늘 08:30 성적표 출력(시각 지남, 아직 안 끝냄)",
        "답을 기다릴 수 있는 메시지: 김민수 안 읽은 메시지 2건(마지막 오늘 07:50)",
      ])
    );
    expect(out.reminders).toEqual(["오늘 08:30 성적표 출력(시각 지남, 아직 안 끝냄)"]);
    expect(out.inbox).toEqual(["김민수 안 읽은 메시지 2건(마지막 오늘 07:50)", "확인 안 한 새 글 3건(최근: 「학년 회의 안내」)"]);
    // 09:30 지금 이후, 09:30~09:50은 30분이 안 되어 빠짐
    expect(out.freeTime).toBe("10:35~12:10(95분), 14:00~15:35(95분) (기준: 시간표 양식)");
    expect(out.notRead).toBeUndefined();
    expect(out.summary).not.toMatch(/읽지 못했으니/);
  });

  test("한 주를 볼 때는 받은 것(채팅·알림)을 읽지 않고 가장 바쁜 날을 준다", async () => {
    const asked = [];
    const out = await getMyDay.handler(
      { ...ctx, deps: { ...ctx.deps, loadUnreadChats: async () => (asked.push("chats"), []) } },
      { date: "2026-12-14", days: 5 }
    );
    expect(asked).toEqual([]);
    expect(out.inbox).toBeUndefined();
    expect(out.freeTime).toBeUndefined();
    expect(out.busiest).toBe("가장 바쁜 날은 12월 14일(월): 수업 2개, 다른 일정 2건");
  });

  test("읽지 못한 원천은 없다고 말하지 않게 알린다", async () => {
    const out = await getMyDay.handler(
      {
        ...ctx,
        deps: {
          ...ctx.deps,
          loadReminders: async () => {
            throw new Error("down");
          },
        },
      },
      {}
    );
    expect(out.notRead).toHaveLength(1);
    expect(out.summary).toMatch(/읽지 못했으니 없다고 말하지 마세요/);
  });

  test("하루 정리 부분 목록은 실제 출력 키와 맞는다", async () => {
    const out = await getMyDay.handler(ctx, {});
    const produced = Object.keys(out).filter((key) => DAY_SECTIONS.includes(key));
    expect(produced).toEqual(
      expect.arrayContaining(["schedule", "mine", "reminders", "inbox", "closing", "clashes", "freeTime", "links", "firstStep", "classPrep"])
    );
  });

  // daybrief2 r12 db2-monday-exam: 「시험 주간인데」를 물으니 다가오는 줄의 「[Muse 시험] … 마감」(내 일정)을 꼭 말할 시험으로 골라 되돌림이 한 번 더 돌았다.
  test("꼭 말할 다가오는 시험은 학교 시험 일정에서만 고른다", async () => {
    const ahead = {
      ...ctx,
      userMessage: "시험 주간인데 어떻게 하면 돼?",
      listPersonalEvents: async () => [{ title: "[Muse 시험] 양식 마감", start: at("2026-12-15T02:28:00"), end: at("2026-12-15T02:28:00") }],
      listSchoolEvents: async () => [{ title: "2학기 기말고사", isAllDay: true, start: at("2026-12-16T00:00:00"), end: at("2026-12-18T00:00:00") }],
    };
    const out = await getMyDay.handler(ahead, {});
    expect(out.mustSay?.map((fact) => fact.value)).toEqual([expect.stringMatching(/2학기 기말고사\(학교\)$/)]);
    const none = await getMyDay.handler({ ...ahead, listSchoolEvents: async () => [] }, {});
    expect(none.mustSay).toBeUndefined();
    // daybrief2 r13: 물은 날이 이미 시험 기간이면 뒤 시험을 꼭 말할 사실로 붙이지 않는다.
    const during = { title: "2학기 수행 평가 주간", isAllDay: true, start: at("2026-12-14T00:00:00"), end: at("2026-12-15T00:00:00") };
    const inExam = await getMyDay.handler({ ...ahead, listSchoolEvents: async () => [during, ...(await ahead.listSchoolEvents())] }, {});
    expect(inExam.mustSay).toBeUndefined();
  });

  // #1943: 할 일이 없는 날을 정리하면 모델이 다가오는 일(기간 밖)을 「먼저」로 권했다. 없다는 줄과 기간 뒤 일 이름을 남긴다.
  test("챙길 것도 할 일도 없는 날은 「먼저 챙길 일이 없다」가 끝 줄이다", async () => {
    const quiet = {
      ...ctx,
      listPersonalEvents: async () => [{ title: "양식 마감", start: at("2026-12-16T02:28:00"), end: at("2026-12-16T02:28:00") }],
      listSchoolEvents: async () => [],
      deps: {
        ...ctx.deps,
        getCourseTodosForUser: async () => ({ items: [] }),
        loadReminders: async () => [],
        loadUnreadChats: async () => [],
        loadUncheckedNotices: async () => [],
        loadClosingActivities: async () => [],
      },
    };
    const facts = {};
    const out = await getMyDay.handler({ ...quiet, turnFacts: facts }, {});
    expect(out.links).toBeUndefined();
    expect(out.firstStep).toBe("12월 14일(월)에는 먼저 챙길 일이 따로 없습니다.");
    expect(out.summary).toMatch(/firstStep을 그대로/);
    expect(facts.dayClosing).toBe(out.firstStep);
    expect(facts.dayLater).toEqual(["양식 마감"]);
  });

  // 2026-12-12 햇살중 측정 advice: "요즘 수업 준비가 너무 밀려"에 평가 입력만 권했다.
  test("수업 준비를 말하면 가장 가까운 수업의 다음 차시 자료가 먼저 할 일이다", async () => {
    const plain = await getMyDay.handler(ctx, {});
    expect(plain.classPrep).toEqual(["2학년 과학: 12월 14일(월) 09:50", "창의융합: 12월 14일(월) 13:10"]);
    expect(plain.firstStep).not.toMatch(/^수업 준비/);
    const out = await getMyDay.handler({ ...ctx, userMessage: "요즘 수업 준비가 너무 밀려" }, {});
    expect(out.firstStep).toBe(
      "수업 준비: 12월 14일(월) 09:50 「2학년 과학」 다음 차시 자료(지도안·학습지)부터 준비하기. 수업계획서의 다음 차시로 지도안 초안을 바로 써 드릴 수 있음"
    );
    // 수업 준비를 말한 턴이면 본문이 다가오는 수업부터, 챙길 것 첫 줄이 그 준비다(lib/dayBrief.js).
    expect(out.brief.startsWith("**다가오는 수업**\n- 2학년 과학: 12월 14일(월) 09:50")).toBe(true);
    expect(out.brief).toContain(`**챙길 것**\n- ${out.firstStep}`);
    expect(out.summary).toMatch(/지도안을 써 드릴지/);
  });
});
