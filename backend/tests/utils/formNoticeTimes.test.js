import { closesToday, deadlineNoticeAt, dueParts, followupAt, reminderMessageOf, wantsDeadlineNotice } from "../../src/utils/formNoticeTimes.js";

const SEOUL = "Asia/Seoul";
const seoul = (text) => new Date(`${text}+09:00`);
const iso = (date) => date?.toISOString() ?? null;

describe("마감 알림을 받을 활동", () => {
  const form = (settings, extra) => ({ isActive: true, isDraft: false, settings: { closeAt: new Date(), ...settings }, ...extra });
  test("필수·평가·퀴즈만", () => {
    for (const mode of ["requiredMode", "assessmentMode", "quizMode"]) expect(wantsDeadlineNotice(form({ [mode]: true }))).toBe(true);
    expect(wantsDeadlineNotice(form({}))).toBe(false);
  });
  test("마감이 없거나 비공개·지운 활동, 교사가 적는 활동, 요일마다 여는 활동은 뺀다", () => {
    expect(wantsDeadlineNotice(form({ requiredMode: true, closeAt: null }))).toBe(false);
    expect(wantsDeadlineNotice(form({ requiredMode: true }, { isDraft: true }))).toBe(false);
    expect(wantsDeadlineNotice(form({ requiredMode: true }, { isActive: false }))).toBe(false);
    expect(wantsDeadlineNotice(form({ requiredMode: true, directInputMode: true }))).toBe(false);
    expect(wantsDeadlineNotice(form({ requiredMode: true, weekdaySchedule: { enabled: true } }))).toBe(false);
  });
});

describe("마감 알림 시각", () => {
  const closeAt = seoul("2026-12-30T17:00:00");
  test("전날 9시, 지났으면 마감 날 9시, 그것도 지났으면 없다", () => {
    expect(iso(deadlineNoticeAt({ closeAt }, seoul("2026-12-20T10:00:00"), SEOUL))).toBe(iso(seoul("2026-12-29T09:00:00")));
    expect(iso(deadlineNoticeAt({ closeAt }, seoul("2026-12-29T10:00:00"), SEOUL))).toBe(iso(seoul("2026-12-30T09:00:00")));
    expect(deadlineNoticeAt({ closeAt }, seoul("2026-12-30T09:30:00"), SEOUL)).toBeNull();
  });
  test("아직 열리지 않은 때에는 울리지 않는다", () => {
    const openAt = seoul("2026-12-29T13:00:00");
    expect(iso(deadlineNoticeAt({ openAt, closeAt }, seoul("2026-12-20T10:00:00"), SEOUL))).toBe(iso(seoul("2026-12-30T09:00:00")));
  });
  test("아침 일찍 닫히면 전날에만 울린다", () => {
    const early = seoul("2026-12-30T08:00:00");
    expect(deadlineNoticeAt({ closeAt: early }, seoul("2026-12-29T10:00:00"), SEOUL)).toBeNull();
  });
  test("학교 시간대의 9시다", () => {
    expect(iso(deadlineNoticeAt({ closeAt: new Date("2026-12-30T23:00:00Z") }, new Date("2026-12-20T00:00:00Z"), "America/New_York"))).toBe("2026-12-29T14:00:00.000Z");
  });
  test("오늘·내일은 학교 날짜로 가른다", () => {
    expect(closesToday(closeAt, seoul("2026-12-30T09:00:00"), SEOUL)).toBe(true);
    expect(closesToday(closeAt, seoul("2026-12-29T09:00:00"), SEOUL)).toBe(false);
  });
});

describe("제출 요청 결과 시각", () => {
  test("5시간이 지난 뒤 처음 오는 9시나 16시", () => {
    expect(iso(followupAt(seoul("2026-12-29T09:10:00"), null, SEOUL))).toBe(iso(seoul("2026-12-29T16:00:00")));
    expect(iso(followupAt(seoul("2026-12-29T14:00:00"), null, SEOUL))).toBe(iso(seoul("2026-12-30T09:00:00")));
    expect(iso(followupAt(seoul("2026-12-29T23:30:00"), null, SEOUL))).toBe(iso(seoul("2026-12-30T09:00:00")));
  });
  test("마감 한 시간 전보다 늦으면 알리지 않는다", () => {
    expect(followupAt(seoul("2026-12-29T14:00:00"), seoul("2026-12-30T09:30:00"), SEOUL)).toBeNull();
    expect(followupAt(seoul("2026-12-29T14:00:00"), seoul("2026-12-30T10:00:00"), SEOUL)).not.toBeNull();
  });
});

describe("제출 요청 글", () => {
  test("남은 마감만 적는다", () => {
    expect(dueParts(seoul("2026-12-30T17:05:00"), seoul("2026-12-29T09:00:00"), SEOUL)).toEqual({ month: 12, day: 30, time: "17:05" });
    expect(dueParts(seoul("2026-12-28T17:00:00"), seoul("2026-12-29T09:00:00"), SEOUL)).toBeNull();
    expect(dueParts(undefined, new Date(), SEOUL)).toBeNull();
  });
  test("보내는 사람이 쓴 글은 200자까지, 글이 아니면 없는 것", () => {
    expect(reminderMessageOf("  내일까지 내 주세요  ")).toBe("내일까지 내 주세요");
    expect(reminderMessageOf("가".repeat(300))).toHaveLength(200);
    expect(reminderMessageOf({ $gt: "" })).toBe("");
  });
});
