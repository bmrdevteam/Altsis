/**
 * 여러 사실을 이어 붙인 읽기 결과 줄(core/sayingReadParts.js)의 계약: 한국어 줄과 결과 글은 그대로이고,
 * 화면에 가는 한 줄에만 조각 목록이 붙는다(다른 언어 화면이 조각마다 그 언어로 그린다).
 */
import { saidOf } from "../../core/say.js";
import { readParts, shownParts } from "../../core/sayLine.js";
import { stepText } from "../../core/stepText.js";
import { withSaid } from "../../core/thinkingSteps.js";
import getMyTodos, { todoSummary } from "../defs/getMyTodos.tool.js";
import { auditPieces, dayHeadPieces, evalCoursePieces, evalLeftPieces, postsNonePieces, recordPieces, schoolEvalPieces, todoPieces, userHeadPieces, weekdayKey } from "../lib/readParts.js";

const shown = (data, tool) => withSaid("tool", { name: tool.name, status: "done", label: tool.label, summary: stepText(data, tool) });
const keysOf = (said) => (said?.parts || (said ? [said] : [])).map((part) => part.key);

describe("내 할 일의 종류별 건수 줄", () => {
  const board = [{ kind: "grade", label: "채점", pending: 2 }, { kind: "grade", label: "채점", pending: 1 }, { kind: "approve", label: "결재" }, { kind: "outgoing", label: "진행 중 결재" }, { kind: "unsubmitted", label: "내가 아직 안 낸 활동" }];
  const course = [{ kind: "evaluation", label: "평가" }, { kind: "evaluation", label: "평가" }, { kind: "confirmPending", label: "다른 선생님 확인 대기" }, { kind: "approve", label: "수업 확인" }];

  test("조각은 한국어 줄(todoSummary)과 같은 차례·같은 수다", () => {
    expect(todoSummary(board, course)).toBe("채점 양식 2개(제출 3건) · 결재 1건 · 내가 아직 안 낸 활동 1건 · 수업 평가 2건 · 수업 수업 확인 1건. 다른 사람을 기다리는 것(선생님 차례 아님): 내가 올린 결재 진행 중 1건, 담당 선생님 확인을 기다리는 수업 1개");
    expect(todoPieces(board, course, { total: 3, upcoming: 2 }, 11)).toEqual([
      ["read.todo.gradeSubs", { n: 2, subs: 3 }],
      ["read.todo.approve", { n: 1 }],
      ["read.todo.unsubmitted", { n: 1 }],
      ["read.todo.courseEval", { n: 2 }],
      ["read.todo.courseApprove", { n: 1 }],
      ["read.todo.waitOutgoing", { n: 1 }],
      ["read.todo.waitConfirm", { n: 1 }],
      ["read.todo.reminders", { n: 3, upcoming: 2 }],
      ["read.todo.doneRemindersMore", { n: 10 }],
    ]);
    expect(todoPieces([], [])).toEqual([["read.todo.none"]]);
    expect(todoPieces([{ kind: "outgoing" }], [])).toEqual([["read.todo.noneMine"], ["read.todo.waitOutgoing", { n: 1 }]]);
    // 모르는 종류는 옮길 틀이 없다(null — 화면이 원문을 펼쳐 볼 수 있게 둔다)
    expect(todoPieces([{ kind: "review" }], [])).toEqual([null]);
  });

  test("도구 결과: 화면 줄(display)·결과 글은 전과 같고, 화면 줄에 조각 목록이 붙는다", async () => {
    const ctx = {
      academyId: "a", user: { _id: "u" }, school: { _id: "sc" }, seasonId: "s", now: "2026-12-15T00:00:00Z",
      deps: {
        getSchoolTodosForUser: async () => ({ items: [{ kind: "approve", boardTitle: "결재 보드", formTitle: "출장" }] }),
        getCourseTodosForUser: async () => ({ items: [] }),
        listOpenReminders: async () => [{ _id: "r1", title: "회의", reminderTime: new Date("2026-12-16T00:00:00Z") }],
        listDoneReminders: async () => [],
      },
    };
    const out = await getMyTodos.handler(ctx, {});
    expect(out.display).toBe("결재 1건. 내 리마인더 1건(끝내지 않은 것, 다가오는 것 1건)");
    expect(out.summary).toBe("결재 1건. 내 리마인더 1건(끝내지 않은 것, 다가오는 것 1건)");
    const event = shown(out, getMyTodos);
    expect(event.summary).toBe(out.display);
    expect(event.summaryI18n).toEqual({ parts: [{ key: "read.todo.approve", params: { n: 1 } }, { key: "read.todo.reminders", params: { n: 1, upcoming: 1 } }] });
  });

  test("화면이 자른 줄(120자)도 같은 조각으로 알아본다", () => {
    const long = `${"가".repeat(130)}`;
    shownParts(long, [["read.todo.none"]]);
    expect(keysOf(saidOf(long.slice(0, 120)))).toEqual(["read.todo.none"]);
  });
});

describe("하루 정리의 머리 줄", () => {
  test("날짜는 값으로, 수업·일정·할 일은 조각으로", () => {
    expect(dayHeadPieces({ from: "2026-12-24", to: "2026-12-24", days: 1, today: "2026-12-24", classes: 3, first: "09:00", events: 2, mine: 4, ahead: 1, clashes: 0 }).filter(Boolean)).toEqual([
      ["read.day.today", { day: "2026-12-24" }],
      ["read.day.classesFirst", { n: 3, time: "09:00" }],
      ["read.day.events", { n: 2 }],
      ["read.day.mine", { n: 4 }],
      ["read.day.ahead", { n: 1 }],
    ]);
    expect(dayHeadPieces({ from: "2026-12-21", to: "2026-12-27", days: 7, today: "2026-12-24", classes: 0, events: 0, mine: 0 })[0]).toEqual(["read.day.span", { day: "2026-12-21", dayTo: "2026-12-27" }]);
  });
});

describe("학교 사용자의 머리 줄", () => {
  const levelIds = { "아카데미 관리자": "admin", 구성원: "member" };
  test("범위가 역할 하나·등급 하나일 때만 범위를 옮기고, 이름 조건·학년은 옮기지 않는다", () => {
    expect(userHeadPieces({ n: 4, season: "2026학년도 1학기", seasonId: "s", levels: { "아카데미 관리자": 1, 구성원: 3 }, levelIds }).filter(Boolean)).toEqual([
      ["read.users.all", { n: 4 }],
      ["read.users.asOf", { season: "2026학년도 1학기" }],
      ["read.users.level.admin", { n: 1 }],
      ["read.users.level.member", { n: 3 }],
    ]);
    expect(userHeadPieces({ n: 2, role: "teacher", season: "1학기", seasonId: "s", partial: true }).slice(0, 2)).toEqual([["read.users.scopedIn", { season: "1학기", scopeSay: "read.users.scope.teacher", n: 2 }], ["read.users.orMore"]]);
    expect(userHeadPieces({ n: 2, level: "manager", seasonId: "s" }).slice(0, 3)).toEqual([["read.users.scoped", { scopeSay: "read.users.scope.manager", n: 2 }], "", ["read.users.asOfNow"]]);
    expect(userHeadPieces({ n: 2, named: true })[0]).toBeNull();
    expect(userHeadPieces({ n: 2, role: "student", grade: "2" })[0]).toBeNull();
    expect(userHeadPieces({ n: 2, role: "teacher", level: "member" })[0]).toBeNull();
  });

  test("결과 글의 첫 문장이 그 줄일 때만 조각이 붙는다(결과 글은 그대로)", () => {
    const line = "학교 사용자 4명(1학기 기준): 구성원 4명";
    const summary = `${line}. 학기 역할: 교사 4명.`;
    expect(readParts(summary, line, userHeadPieces({ n: 4, season: "1학기", seasonId: "s", levels: { 구성원: 4 }, levelIds }))).toBe(summary);
    expect(keysOf(shown({ summary }, { name: "search_school_users", readOnly: true }).summaryI18n)).toEqual(["read.users.all", "read.users.asOf", "read.users.level.member"]);
    const other = "교사 2명(1학기 기준): 구성원 2명";
    readParts(`다른 줄. ${other}.`, other, [["read.users.all", { n: 2 }]]);
    expect(saidOf(other)).toBeUndefined();
  });
});

describe("수업 평가 훑어보기·학생 기록 줄", () => {
  test("남은 입력은 교사 몫·학생 몫으로 갈리고, 학교 수업 줄은 머리 조각만 바뀐다", () => {
    expect(evalLeftPieces(3, { teacher: 4, student: 2 })).toEqual([["read.eval.mine", { n: 3 }], ["read.eval.leftBoth", { teacher: 4, student: 2 }]]);
    expect(evalLeftPieces(3, { teacher: 0, student: 2 })[1]).toEqual(["read.eval.leftStudent", { n: 2 }]);
    const line = shownParts("내 수업 3개 · 남은 입력: 교사 입력 4개", evalLeftPieces(3, { teacher: 4 }));
    expect(schoolEvalPieces(saidOf(line).parts)).toEqual([["read.eval.school", { n: 3 }], ["read.eval.leftTeacher", { n: 4 }]]);
  });

  test("학생 기록: 이름 조건·일부만은 덧붙는 조각이다", () => {
    expect(recordPieces({ who: "김하늘", n: 2 }).filter(Boolean)).toEqual([["read.records", { who: "김하늘", n: 2 }]]);
    expect(recordPieces({ who: "김하늘", n: 2, total: 5, query: "독서", partial: true })).toEqual([["read.recordsOf", { who: "김하늘", n: 2, total: 5 }], ["read.recordsNamed", { query: "독서" }], ["read.recordsPartial"]]);
  });
});

describe("조사가 갈리거나 드문 읽기 줄의 조각", () => {
  test("수업 하나의 평가 현황: 이름 조건·학생 몫·목록 한도는 덧붙는 조각이다", () => {
    expect(evalCoursePieces({ course: "국어 A", n: 2, missing: 1 }).filter(Boolean)).toEqual([["read.evalCourse", { course: "국어 A", n: 2, missing: 1 }]]);
    expect(evalCoursePieces({ course: "영어", n: 80, missing: 40, matched: 3, studentMissing: 40, listed: 60 })).toEqual([["read.evalCourseNamed", { course: "영어", n: 80, matched: 3, missing: 40 }], ["read.evalStudentEmpty", { n: 40 }], ["read.evalListed", { n: 60 }]]);
  });

  test("감사 로그: 판정별 수는 판정 id로, 모르는 판정은 옮기지 않는다", () => {
    expect(auditPieces({ day: "2026-12-24", mine: true, n: 3, counts: { execute: 2, odd: 1 }, time: "18:57", users: 1 })).toEqual([["read.auditsMine", { day: "2026-12-24", n: 3 }], ["read.audit.execute", { n: 2 }], null, ["read.auditsAsOf", { time: "18:57" }], ["read.auditsUsers", { n: 1 }]]);
    expect(auditPieces({ day: "2026-12-20", days: 7, n: 3, time: "18:57", users: 1 })[0]).toEqual(["read.auditsSpan", { day: "2026-12-20", days: 7, n: 3 }]);
  });

  test("보드 글 없음: 조건이 붙은 줄은 일부만 옮긴다(null)", () => {
    expect(postsNonePieces({ board: "과학" })).toEqual([["read.postsNone", { board: "과학" }]]);
    expect(postsNonePieces({ boards: 3, query: "기말" })).toEqual([["read.postsQueryNoneAll", { n: 3, query: "기말" }]]);
    expect(postsNonePieces({ board: "과학", cond: true })).toEqual([["read.postsCondNone", { board: "과학" }], null]);
  });

  test("요일 한 글자 → 요일 낱말 열쇠", () => {
    expect([weekdayKey("월"), weekdayKey("일요일"), weekdayKey(""), weekdayKey("x")]).toEqual(["read.weekday.mon", "read.weekday.sun", "", ""]);
  });
});
