import { mentionedDates, koDateLabel } from "../../core/koDates.js";
import { dateEventsLine, eventPhrase, firstWeekdayAfter, loadDateEventsNote, loadDayEventsByWeekday, loadWeekDays } from "../lib/dateEvents.js";

// 2026-12-11(금) 15:00 KST
const now = new Date("2026-12-11T06:00:00Z");
const day = (m, d) => Date.UTC(2026, m - 1, d);

describe("요청에 나온 날짜(2026-12-11 하루 평가 5번: 체험학습 날이 기말고사인데 일정을 안 봄)", () => {
  test("여러 모양과 상대 날짜를 날짜로 푼다", () => {
    expect(mentionedDates("12월 17일(목)에 가족 여행으로 체험학습", now)).toEqual([day(12, 17)]);
    expect(mentionedDates("2026-12-21이나 12/22(화)", now)).toEqual([day(12, 21), day(12, 22)]);
    expect(mentionedDates("내일 상담 잡아도 돼?", now)).toEqual([day(12, 12)]);
    expect(mentionedDates("다음 주 목요일 괜찮아?", now)).toEqual([day(12, 17)]);
    expect(mentionedDates("오늘 할 일", now)).toEqual([day(12, 11)]);
    expect(mentionedDates("수업 정리해 줘", now)).toEqual([]);
    expect(koDateLabel(day(12, 17))).toBe("12월 17일(목)");
  });

  test("행사 한 건을 한 줄로", () => {
    expect(
      eventPhrase({ title: "2학기 기말고사", isAllDay: true, start: new Date(Date.UTC(2026, 11, 16)), end: new Date(Date.UTC(2026, 11, 18)) })
    ).toBe("2학기 기말고사(12월 16일~12월 18일)");
    expect(eventPhrase({ title: "교직원 회의", start: new Date("2026-12-10T06:30:00Z"), end: new Date("2026-12-10T07:30:00Z") })).toBe(
      "교직원 회의(15:30)"
    );
  });

  test("여러 날 행사는 끝난 뒤 첫 평일을 주고, 하루짜리는 주지 않는다", () => {
    const exam = { title: "2학기 기말고사", isAllDay: true, start: new Date(Date.UTC(2026, 11, 16)), end: new Date(Date.UTC(2026, 11, 18)) };
    expect(firstWeekdayAfter(exam)).toBe(day(12, 21));
    expect(firstWeekdayAfter({ ...exam, end: new Date(Date.UTC(2026, 11, 17)) })).toBe(day(12, 18));
    expect(firstWeekdayAfter({ title: "교직원 회의", start: new Date("2026-12-10T06:30:00Z"), end: new Date("2026-12-10T07:30:00Z") })).toBe(null);
    expect(dateEventsLine([day(12, 10)], new Map([[day(12, 10), [{ title: "교직원 회의", start: new Date("2026-12-10T06:30:00Z"), end: new Date("2026-12-10T07:30:00Z") }]]]))).not.toContain("첫 평일");
  });

  test("행사가 없는 날은 일정을 물었을 때만 적는다(#2847 28묶음: 안내문 답에 「그날은 학교 행사가 없습니다」)", async () => {
    expect(dateEventsLine([day(12, 21)], new Map())).toBe("");
    const ctx = { academyId: "a1", school: { _id: "s1" }, listSchoolEvents: async () => [] };
    expect(await loadDateEventsNote(ctx, "시행일은 12월 21일로 넣어 줘", now)).toBe("");
    expect(await loadDateEventsNote(ctx, "12월 21일에 학교 행사 있어?", now)).toContain("12월 21일(월): 학교 일정에 등록된 행사 없음");
  });

  test("그날 학교 행사를 찾아 붙이고 되풀이 일과는 뺀다", async () => {
    const calls = [];
    const ctx = {
      academyId: "a1",
      school: { _id: "s1" },
      listSchoolEvents: async (_a, _s, start, end) => {
        calls.push([start.toISOString(), end.toISOString()]);
        return [
          { title: "2학기 기말고사", isAllDay: true, start: new Date(Date.UTC(2026, 11, 16)), end: new Date(Date.UTC(2026, 11, 18)) },
          { title: "아침 묵상", start: new Date("2026-12-16T23:30:00Z"), end: new Date("2026-12-17T00:00:00Z"), recurrence: { type: "daily" } },
        ];
      },
    };
    const note = await loadDateEventsNote(ctx, "12월 17일(목)에 체험학습 가도 돼?", now);
    expect(calls).toEqual([["2026-12-16T15:00:00.000Z", "2026-12-24T14:59:59.999Z"]]);
    expect(note).toContain("12월 17일(목): 2학기 기말고사(12월 16일~12월 18일) (이 기간이 끝난 뒤 첫 평일: 12월 21일(월))");
    expect(note).not.toContain("묵상");
  });

  test("그 뒤 일주일 안의 행사도 따로 적는다(2026-12-12 하루 평가 7번: 14일 제출 권하며 16일 기말고사 모름)", async () => {
    const ctx = {
      academyId: "a1",
      school: { _id: "s1" },
      listSchoolEvents: async () => [
        { title: "2학기 기말고사", isAllDay: true, start: new Date(Date.UTC(2026, 11, 16)), end: new Date(Date.UTC(2026, 11, 18)) },
      ],
    };
    const note = await loadDateEventsNote(ctx, "12월 14일까지 내도 될까요?", now);
    expect(note).toContain("12월 14일(월) (그 뒤 일주일 안: 2학기 기말고사(12월 16일~12월 18일))");
  });

  test("교시 요청의 요일마다 그날 학교 행사를 낸다(2026-12-12 하루 평가 8번: 기말고사 날 칸을 대안으로 권함)", async () => {
    const ctx = {
      academyId: "a1",
      school: { _id: "s1" },
      listSchoolEvents: async (_a, _s, start) =>
        start.toISOString().startsWith("2026-12-16T15")
          ? [{ title: "2학기 기말고사", isAllDay: true, start: new Date(Date.UTC(2026, 11, 16)), end: new Date(Date.UTC(2026, 11, 18)) }]
          : [],
    };
    const byDay = await loadDayEventsByWeekday(ctx, "다음 주 화요일 5교시랑 목요일 3교시 바꿔 줄래?", now);
    expect([...byDay.entries()]).toEqual([["목", "12월 17일(목) 2학기 기말고사(12월 16일~12월 18일)"]]);
  });

  test("요청 첫 날짜가 든 주의 월~금과 그날 행사(오늘 이후만)", async () => {
    const exam = { title: "2학기 기말고사", isAllDay: true, start: new Date(Date.UTC(2026, 11, 16)), end: new Date(Date.UTC(2026, 11, 18)) };
    const ctx = { academyId: "a1", school: { _id: "s1" }, listSchoolEvents: async () => [exam] };
    const week = await loadWeekDays(ctx, "다음 주 화요일 5교시랑 목요일 3교시 바꿔 줄래?", now);
    expect(week.map((d) => [d.label, d.events])).toEqual([
      ["12월 14일(월)", ""],
      ["12월 15일(화)", ""],
      ["12월 16일(수)", "2학기 기말고사(12월 16일~12월 18일)"],
      ["12월 17일(목)", "2학기 기말고사(12월 16일~12월 18일)"],
      ["12월 18일(금)", "2학기 기말고사(12월 16일~12월 18일)"],
    ]);
    expect(await loadWeekDays(ctx, "수업 정리해 줘", now)).toEqual([]);
  });

  test("날짜가 없거나 학교가 없으면 아무것도 붙이지 않는다", async () => {
    const ctx = { academyId: "a1", school: { _id: "s1" }, listSchoolEvents: async () => [] };
    expect(await loadDateEventsNote(ctx, "수업 정리해 줘", now)).toBe("");
    expect(await loadDateEventsNote({ academyId: "a1" }, "12월 17일", now)).toBe("");
  });
});
