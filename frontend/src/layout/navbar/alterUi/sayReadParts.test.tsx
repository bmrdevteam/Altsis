import i18n from "i18n";
import { sayText } from "./say";
import { stepLineParts, stepLineText, toolStepView } from "./stepView";

/**
 * 여러 사실을 이어 붙인 읽기 결과 줄(서버 core/sayingReadParts.js — 내 할 일의 건수, 하루 정리·학교 사용자의 머리 줄)을
 * 영어 화면이 조각마다 영어로 그린다. 한국어 화면은 서버 글 그대로다. 옮길 틀이 없는 조각이 있으면 원문을 접어 둔다.
 */
const HANGUL = /\p{Script=Hangul}/u;
const todos = "결재 1건 · 수업 평가 2건. 내 리마인더 3건(끝내지 않은 것, 다가오는 것 2건)";
const todoParts = { parts: [{ key: "read.todo.approve", params: { n: 1 } }, { key: "read.todo.courseEval", params: { n: 2 } }, { key: "read.todo.reminders", params: { n: 3, upcoming: 2 } }] };
const view = (summary: string, summaryI18n: object, name = "get_my_todos") => toolStepView({ name, label: "내 할 일", status: "done", summary, summaryI18n });

describe("여러 사실을 이은 결과 줄", () => {
  afterEach(async () => {
    await i18n.changeLanguage("ko");
  });

  test("한국어 화면은 조각이 붙어도 서버 글 그대로다", () => {
    expect(stepLineParts(`내 할 일: ${todos}`, view(todos, todoParts))).toEqual({ text: `내 할 일: ${todos}` });
  });

  test("영어 화면: 내 할 일의 건수가 조각마다 영어로 보인다", async () => {
    await i18n.changeLanguage("en");
    const parts = stepLineParts(`내 할 일: ${todos}`, view(todos, todoParts));
    expect(parts.text).toMatch(/Approvals: 1\. Course evaluations: 2\. My open reminders: 3 \(upcoming: 2\)\.$/);
    expect(HANGUL.test(parts.text)).toBe(false);
    expect(parts.original).toBeUndefined();
  });

  test("영어 화면: 옮기지 못한 조각이 있으면(more) 옮긴 글 옆에 원문을 접어 둔다", async () => {
    await i18n.changeLanguage("en");
    const parts = stepLineParts(`내 할 일: ${todos}`, view(todos, { ...todoParts, more: true }));
    expect(parts.text).toMatch(/Approvals: 1\./);
    expect(parts.original).toBe(todos);
  });

  test("영어 화면: 하루 정리의 머리 줄 — 날짜는 그 언어로, 수는 단수·복수로", async () => {
    await i18n.changeLanguage("en");
    const head = { parts: [{ key: "read.day.today", params: { day: "2026-12-24" } }, { key: "read.day.classesFirst", params: { n: 1, time: "09:00" } }, { key: "read.day.events", params: { n: 2 } }, { key: "read.day.mine", params: { n: 4 } }, { key: "read.day.clashes", params: { n: 1 } }] };
    const said = sayText(head);
    expect(said).toBe("Today, Thu, Dec 24, 2026: 1 class (at 09:00), 2 other events. To-dos: 4. Time conflicts: 1.");
    expect(sayText({ parts: [{ key: "read.day.nextWeek", params: {} }, { key: "read.day.span", params: { day: "2026-12-28", dayTo: "2027-01-01" } }] })).toBe("Looking at next week's prep. Mon, Dec 28, 2026 – Fri, Jan 1, 2027:");
  });

  test("영어 화면: 학교 사용자의 머리 줄 — 범위 낱말은 그 언어로, 학기 이름은 그대로", async () => {
    await i18n.changeLanguage("en");
    const line = "2026학년도 1학기 교사 2명(2026학년도 1학기 기준): 학교 관리자 1명, 구성원 1명";
    const said = stepLineText(`학교 사용자: ${line}`, view(line, { parts: [{ key: "read.users.scopedIn", params: { season: "2026학년도 1학기", scopeSay: "read.users.scope.teacher", n: 2 } }, { key: "read.users.asOf", params: { season: "2026학년도 1학기" } }, { key: "read.users.level.manager", params: { n: 1 } }, { key: "read.users.level.member", params: { n: 1 } }] }, "search_school_users"));
    expect(said).toMatch(/Teachers in 2026학년도 1학기: 2 \(as of 2026학년도 1학기\)\. School admins: 1\. Members: 1\.$/);
  });

  test("영어 화면: 강의실 사용(요일 낱말)·감사 로그·응답 정리·보드 글 없음", async () => {
    await i18n.changeLanguage("en");
    expect(sayText({ key: "read.roomsBusy", params: { daySay: "read.weekday.mon", period: 1, n: 1, list: "문학탐구실(문학탐구)" } })).toBe("Mon, period 1: 1 classroom in use: 문학탐구실(문학탐구)");
    expect(sayText({ parts: [{ key: "read.auditsMine", params: { day: "2026-12-14", n: 13 } }, { key: "read.audit.execute", params: { n: 13 } }, { key: "read.auditsAsOf", params: { time: "18:57" } }, { key: "read.auditsUsers", params: { n: 1 } }] })).toBe("My Alter audit records on Mon, Dec 14, 2026: 13. Executed: 13. (as of 18:57) Users in recent records: 1.");
    expect(sayText({ parts: [{ key: "read.responses", params: { board: "2학년 과학", form: "광합성 퀴즈", n: 3 } }, { key: "read.draftMark", params: {} }] })).toBe("Responses to “광합성 퀴즈” on the “2학년 과학” board: 3 people (private)");
    const none = "「과학」 보드에 「김」이 쓴 글이 없습니다(볼 수 있는 글 전체에서 셈)";
    const parts = stepLineParts(`보드 글: ${none}`, view(none, { parts: [{ key: "read.postsCondNone", params: { board: "과학" } }], more: true }, "read_board_posts"));
    expect(parts.text).toMatch(/No posts on the “과학” board match the conditions$/);
    expect(parts.original).toBe(none);
  });
});
