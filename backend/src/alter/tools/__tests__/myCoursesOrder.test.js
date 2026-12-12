import { blockMoveFacts, capacityFacts, askedSlots, clashFacts, confirmStatus, courseWhen, myCoursesResult, orderCourses, teachesCourse } from "../defs/getMyCourses.tool.js";
import { blockDay, blockPeriod } from "../lib/timeBlock.js";

describe("내 수업 차례와 시간 한 줄(2026-12-11 측정: 요일 순 아님, 영어 답은 이름만)", () => {
  const courses = [
    { classTitle: "진로역량", time: [{ label: "7교시", day: "화", start: "14:50", end: "15:35" }, { label: "8교시", day: "화", start: "15:40", end: "16:25" }] },
    { classTitle: "시간 없음" },
    { classTitle: "우주정거장", time: [{ label: "5교시", day: "월", start: "13:00", end: "13:45" }] },
    { classTitle: "기숙사임원", time: [{ label: "3교시", day: "월", start: "10:50", end: "11:35" }] },
  ];

  test("요일·시작 시각 차례, 시간 없는 수업은 맨 뒤", () => {
    expect(orderCourses(courses).map((c) => c.classTitle)).toEqual(["기숙사임원", "우주정거장", "진로역량", "시간 없음"]);
  });

  test("시간 한 줄", () => {
    expect(courseWhen(courses[0].time)).toBe("화 7·8교시(2교시 연속) 14:50–16:25");
    expect(courseWhen([{ day: "목", label: "3교시", start: "10:40", end: "11:25" }])).toBe("목 3교시 10:40–11:25");
    expect(courseWhen([{ day: "월", label: "1교시" }, { day: "월", label: "3교시" }])).toBe("월 1·3교시");
    expect(courseWhen([])).toBeUndefined();
  });
});

describe("가르치는 수업과 개설만 한 수업(2026-12-11 하루 평가 2차 8번: 남의 수업을 내 시간표로 읽음)", () => {
  const me = "u-me";
  test("teachers에 내가 있어야 가르치는 수업, teachers가 비면 개설자", () => {
    expect(teachesCourse({ user: me, teachers: [{ _id: "u-lee" }] }, me)).toBe(false);
    expect(teachesCourse({ user: "u-admin", teachers: [{ _id: me }] }, me)).toBe(true);
    expect(teachesCourse({ user: me, teachers: [] }, me)).toBe(true);
    expect(teachesCourse({ user: me }, "")).toBe(false);
  });

  test("개설만 한 수업은 openedOnly로 나누고 선생님 이름을 붙인다", () => {
    const result = myCoursesResult([
      { classTitle: "1학년 국어", teaches: false, teachers: ["선생님01"], when: "목 3교시 10:50–11:35" },
      { classTitle: "창의융합 프로젝트", teaches: true, when: "화 5·6교시(2교시 연속)", room: "2-1 교실", enrolled: 16 },
    ]);
    expect(result.courses.map((c) => c.classTitle)).toEqual(["창의융합 프로젝트"]);
    expect(result.courses[0].teaches).toBeUndefined();
    expect(result.openedOnly).toEqual([{ classTitle: "1학년 국어", teachers: ["선생님01"], when: "목 3교시 10:50–11:35" }]);
    expect(result.count).toBe(1);
    expect(result.summary).toContain("courses만");
    expect(result.display).toBe("내가 가르치는 수업 1개 · 개설만 한 수업 1개(다른 선생님 수업)");
    // 답의 표가 courses만 보여도 진행 줄의 숫자와 어긋나지 않게 빠진 까닭을 말하게 한다(#748).
    expect(result.summary).toContain("개설만 한 1개는 다른 선생님이 가르쳐 넣지 않았다고");
  });

  test("개설만 한 수업이 없으면 예전 모양 그대로", () => {
    const result = myCoursesResult([{ classTitle: "과학", teaches: true }]);
    expect(result.openedOnly).toBeUndefined();
    expect(result.display).toBe("수업 1개");
    expect(myCoursesResult([]).courses).toEqual([]);
  });
});

describe("요청에 나온 교시를 코드로 맞춤(2026-12-11 하루 평가 2차 8번)", () => {
  const block = (day, n) => ({ day, label: `${n}교시` });
  const courses = [
    { classTitle: "창의융합 프로젝트", teaches: true, time: [block("화", 5), block("화", 6)] },
    { classTitle: "1학년 과학", teaches: true, time: [block("목", 1)] },
    { classTitle: "1학년 국어", teaches: false, teachers: ["선생님01"], time: [block("목", 3)] },
  ];

  test("요청 속 요일·교시를 뽑는다", () => {
    expect(askedSlots("다음 주 화요일 5교시랑 목요일 3교시 수업 바꿔 주실 수 있을까요? 화 5교시")).toEqual([
      { day: "화", period: 5 },
      { day: "목", period: 3 },
    ]);
    expect(askedSlots("오늘 할 일")).toEqual([]);
  });

  test("오늘·내일은 한국 시각 요일로 풀고, 낱말 끝 글자는 요일로 읽지 않는다", () => {
    // 2026-12-14(월) 08:30 KST. "내일 5교시"의 "일"을 일요일로 읽었다(2026-12-12 하루 평가).
    const monday = new Date("2026-12-14T08:30:00+09:00");
    expect(askedSlots("내일 5교시랑 목요일 3교시 수업 바꿔 주실 수 있을까요?", monday)).toEqual([
      { day: "화", period: 5 },
      { day: "목", period: 3 },
    ]);
    // 토요일 밤 11시 KST는 UTC로 토요일 14시지만, 내일은 일요일이다.
    expect(askedSlots("내일 1교시", new Date("2026-12-12T23:00:00+09:00"))).toEqual([{ day: "일", period: 1 }]);
    expect(askedSlots("매일 3교시 자습")).toEqual([]);
    expect(askedSlots("오늘 2교시", monday)).toEqual([{ day: "월", period: 2 }]);
  });

  test("내일 교시도 내 연강으로 맞춘다", () => {
    const result = myCoursesResult(courses, {
      userMessage: "내일 5교시랑 목요일 3교시 바꿔 줄 수 있어?",
      now: new Date("2026-12-14T08:30:00+09:00"),
    });
    expect(result.summary).toContain("화 5교시: 내 수업 「창의융합 프로젝트」. 5·6교시가 이어진 수업이라");
  });

  test("연강과 빈 시간, 남의 수업을 한 줄씩", () => {
    const result = myCoursesResult(courses, { userMessage: "화요일 5교시랑 목요일 3교시 바꿔 줄 수 있어?" });
    expect(result.summary).toContain("화 5교시: 내 수업 「창의융합 프로젝트」. 5·6교시가 이어진 수업이라");
    expect(result.summary).toContain("목 3교시: 내 수업 없음, 나는 비어 있습니다. 이 시간의 「1학년 국어」는 선생님01 수업이고 내 시간과 겹치지 않습니다. 그날 내 수업: 1교시.");
  });

  test("요청한 선생님 본인 수업 칸은 교체를 막는 이유가 아니라고 적는다(2026-12-12 하루 평가 8번)", () => {
    const named = myCoursesResult(courses, { userMessage: "선생님01 선생님이 화요일 5교시랑 목요일 3교시 바꿔 달래" });
    expect(named.summary).toContain("선생님01 수업이고 내 시간과 겹치지 않습니다. 요청한 선생님 본인의 수업 칸이라, 서로 바꾸는 일에서 원래 오가는 자리일 뿐 교체를 막는 이유가 아닙니다.");
    const other = myCoursesResult(courses, { userMessage: "선생님02 선생님이 화요일 5교시랑 목요일 3교시 바꿔 달래" });
    expect(other.summary).not.toContain("요청한 선생님 본인의 수업 칸");
  });

  test("교시가 없는 요청엔 붙이지 않는다", () => {
    expect(myCoursesResult(courses, { userMessage: "내 수업 알려 줘" }).summary).not.toContain("요청에 나온 교시");
  });

  test("연강을 통째로 옮길 이어진 빈 칸을 다른 요청 요일에서 찾는다(2026-12-12 하루 평가 8번: 대안이 막연함)", () => {
    const result = myCoursesResult(courses, { userMessage: "화요일 5교시랑 목요일 3교시 바꿔 줄 수 있어?" });
    expect(result.summary).toContain(
      "「창의융합 프로젝트」 화 5·6교시를 통째로 옮긴다면 목요일에 내가 비어 있는 이어진 2교시: 2·3교시, 3·4교시, 4·5교시(요청한 선생님과 학생 시간은 코드가 모름)."
    );
    expect(blockMoveFacts([{ day: "목", period: 3 }], courses.filter((c) => c.teaches))).toEqual([]);
    const exam = new Map([["목", "12월 17일(목) 2학기 기말고사(12월 16일~12월 18일)"]]);
    expect(
      myCoursesResult(courses, { userMessage: "화요일 5교시랑 목요일 3교시 바꿔 줄 수 있어?", dayEvents: exam }).summary
    ).toContain("그날 학교 일정: 12월 17일(목) 2학기 기말고사(12월 16일~12월 18일). 이 칸을 권하기 전에");
  });

  test("요청한 날이 시험 날이면 같은 주 일정 없는 날의 빈 칸을 찾는다", () => {
    const exam = new Map([["목", "12월 17일(목) 2학기 기말고사(12월 16일~12월 18일)"]]);
    const weekDays = [
      { day: "월", label: "12월 14일(월)", events: "" },
      { day: "화", label: "12월 15일(화)", events: "" },
      { day: "수", label: "12월 16일(수)", events: "2학기 기말고사(12월 16일~12월 18일)" },
      { day: "목", label: "12월 17일(목)", events: "2학기 기말고사(12월 16일~12월 18일)" },
      { day: "금", label: "12월 18일(금)", events: "2학기 기말고사(12월 16일~12월 18일)" },
    ];
    const summary = myCoursesResult(courses, { userMessage: "화요일 5교시랑 목요일 3교시 바꿔 줄 수 있어?", dayEvents: exam, weekDays }).summary;
    expect(summary).toMatch(/같은 주에서 학교 일정이 없는 날에 내가 비어 있는 이어진 2교시: 12월 14일\(월\) [0-9·, 교시]+\(요청한/);
    expect(summary).not.toMatch(/같은 주에서[^.]*12월 1[5-8]일/);
    // 행사가 없으면 붙이지 않는다.
    expect(myCoursesResult(courses, { userMessage: "화요일 5교시랑 목요일 3교시 바꿔 줄 수 있어?", weekDays }).summary).not.toContain("같은 주에서");
  });
});

describe("Altsis가 실제로 저장하는 label 모양 \"화5\"(2026-12-11 하루 평가 2차-e 8번: 화5를 빈 시간이라 함)", () => {
  const block = (day, n) => ({ day, label: `${day}${n}` });
  const courses = [
    { classTitle: "창의융합 프로젝트", teaches: true, time: [block("화", 6), block("화", 5)] },
    { classTitle: "1학년 과학", teaches: true, time: [block("목", 1)] },
    { classTitle: "1학년 국어", teaches: false, teachers: ["선생님01"], time: [block("목", 3)] },
  ];

  test("교시 번호를 세 모양 모두 읽는다", () => {
    expect(blockPeriod({ label: "화5" })).toBe(5);
    expect(blockPeriod({ label: "5교시" })).toBe(5);
    expect(blockPeriod({ label: "12" })).toBe(12);
    expect(blockPeriod({ label: "점심" })).toBeNull();
    expect(blockDay({ label: "목3" })).toBe("목");
    expect(blockDay({ day: "화요일", label: "화5" })).toBe("화");
  });

  test("시간 한 줄에 요일이 겹치지 않고 연강을 적는다", () => {
    expect(courseWhen(courses[0].time)).toBe("화 5·6교시(2교시 연속)");
    expect(courseWhen([{ day: "월", label: "점심" }])).toBe("월 점심");
  });

  test("요청 교시를 내 수업과 남의 수업으로 맞춘다", () => {
    const result = myCoursesResult(courses, { userMessage: "화요일 5교시랑 목요일 3교시 바꿔 줄 수 있어?" });
    expect(result.summary).toContain("화 5교시: 내 수업 「창의융합 프로젝트」. 5·6교시가 이어진 수업이라");
    expect(result.summary).toContain("목 3교시: 내 수업 없음, 나는 비어 있습니다. 이 시간의 「1학년 국어」는 선생님01 수업이고 내 시간과 겹치지 않습니다. 그날 내 수업: 1교시.");
  });
});

describe("#775 개설 수업: 승인 상태, 전체 표, 겹침·정원을 코드로", () => {
  const t = (day, n) => ({ label: `${day}${n}`, day });
  const all = [
    { classTitle: "1학년 과학", teaches: true, time: [t("목", 1)], room: "과학실", enrolled: 14, limit: 20, status: "승인됨" },
    { classTitle: "2학년 과학", teaches: true, time: [t("월", 3), t("수", 2)], room: "과학실", enrolled: 16, limit: 20, status: "승인됨" },
    { classTitle: "1학년 국어", teaches: false, teachers: ["선생님01"], time: [t("월", 2), t("목", 3)], room: "1-1 교실", enrolled: 0, limit: 20, status: "미승인" },
    { classTitle: "2학년 체육", teaches: false, teachers: ["선생님03"], time: [t("월", 3)], room: "과학실", enrolled: 0, limit: 20, status: "미승인" },
  ];

  test("담당 교사 확인 수로 상태", () => {
    expect(confirmStatus([{ confirmed: true }, { confirmed: true }])).toBe("승인됨");
    expect(confirmStatus([{ confirmed: false }])).toBe("미승인");
    expect(confirmStatus([{ confirmed: true }, {}])).toBe("일부 승인(1/2)");
    expect(confirmStatus([])).toBeUndefined();
  });

  test("같은 칸 겹침과 같은 강의실", () => {
    const lines = clashFacts(all);
    expect(lines).toHaveLength(1);
    expect(lines[0]).toContain("월3교시");
    expect(lines[0]).toContain("같은 강의실(과학실");
  });

  test("개설 수업을 물으면 전체를 표로, 승인 완료 이름과 정원을 코드로", () => {
    const result = myCoursesResult(all, { userMessage: "개설 수업 승인 상태와 정원 50% 미만 수업, 겹침 점검해줘" });
    expect(result.summary).toContain("합친 4개를 모두 넣으세요");
    expect(result.summary).toContain("승인 완료 2/4 「2학년 과학」, 「1학년 과학」");
    expect(result.summary).toContain("「1학년 국어」(미승인)");
    expect(result.summary).toMatch(/충원율 50% 미만 2개\(전체 4개 중\)/);
    expect(result.summary).toContain("「1학년 국어」 0/20 0%");
    expect(result.summary).toContain("「2학년 체육」 0/20 0%");
    expect(result.summary).toContain("나머지 2개");
    expect(result.summary).toContain('"전체 4개 중 2개"처럼');
    expect(result.summary).toContain("월3교시");
    expect(result.openedOnly[0]).toMatchObject({ room: "1-1 교실", enrolled: 0, limit: 20, status: "미승인" });
  });

  test("개설을 묻지 않으면 예전처럼 가르치는 수업만 표로", () => {
    const result = myCoursesResult(all, { userMessage: "내 수업 알려줘" });
    expect(result.summary).toContain("courses 2개만 넣고");
    expect(result.summary).not.toContain("승인 완료");
  });
});

describe("정원 기준을 요청 말에서 읽고 전체 수와 나눠 적는다(#809)", () => {
  const rows = [
    { classTitle: "가", enrolled: 14, limit: 20 },
    { classTitle: "나", enrolled: 5, limit: 20 },
    { classTitle: "다", enrolled: 3 },
  ];
  test("70% 이상", () => {
    const line = capacityFacts(rows, "충원율 70% 이상인 수업만");
    expect(line).toContain("정원 없는 1개 제외");
    expect(line).toContain("충원율 70% 이상 1개(전체 3개 중) 「가」 14/20 70%");
    expect(line).toContain("나머지 1개 「나」 5/20 25%");
  });
});

