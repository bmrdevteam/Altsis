import i18n from "i18n";
import { formatLongDate, weekdayLabel } from "i18n/format";
import { DateItem } from "./calendarData";
import { agendaTimeLabel, todayLabel } from "./calendarAgenda";

afterEach(async () => {
  await i18n.changeLanguage("ko");
});

const DAY = new Date(2026, 11, 23, 13, 0);

describe("달력 문구 (한국어는 전과 같은 글자)", () => {
  test("날짜 글", () => {
    const item = new DateItem({ date: DAY });
    expect([1, 2, 3, 4].map((n) => item.formatText(n as 1))).toEqual([
      "2026년",
      "2026년 12월",
      "2026년 12월 23일",
      "2026년 12월 23일 수요일",
    ]);
    expect(todayLabel(DAY)).toBe("12월 23일 수요일");
    expect(i18n.t("common:cal.weekTitle", { ym: formatLongDate(DAY, "ym"), n: 4 })).toBe("2026년 12월 4주차");
    expect([0, 1, 2, 3, 4, 5, 6].map(weekdayLabel)).toEqual(["일", "월", "화", "수", "목", "금", "토"]);
    // 수업 시간을 찾는 키는 언어와 무관하게 한국어 요일이다
    expect(item.getDayString()).toBe("수");
  });

  test("끼워 넣는 문장", () => {
    expect(i18n.t("common:cal.course.classroom", { v: i18n.t("common:cal.course.none") })).toBe("강의실: 없음");
    expect(i18n.t("common:cal.course.status", { v: i18n.t("common:cal.course.confirming") })).toBe("상태: 승인중");
    expect(i18n.t("common:cal.form.defaultReminder", { n: 10 })).toBe("기본 설정 (10분 전)");
    expect(i18n.t("common:cal.form.schoolCal", { name: "행사" })).toBe("[학교] 행사");
    expect(i18n.t("common:cal.rem.before", { n: 30 })).toBe("일정 30분 전");
    expect(i18n.t("common:cal.rem.startsAt", { time: "오후 1:00" }) + i18n.t("common:cal.rem.recurring")).toBe(
      "오후 1:00 시작 · 반복"
    );
    expect(i18n.t("common:cal.pop.scopeDelete")).toBe("반복 일정입니다. 어디에 삭제를 적용할까요?");
    expect(i18n.t("common:cal.agenda.today", { date: todayLabel(DAY) })).toBe("오늘 · 12월 23일 수요일");
  });

  test("영어", async () => {
    await i18n.changeLanguage("en");
    const item = new DateItem({ date: DAY });
    expect(item.formatText(4)).toBe("Wednesday, December 23, 2026");
    expect(item.getDayString()).toBe("수");
    const base = { key: "k", title: "t", isAllDay: false, start: DAY };
    expect(agendaTimeLabel({ ...base, end: new Date(2026, 11, 23, 15, 0) } as never)).toBe("1:00 – 3:00 PM");
    expect(agendaTimeLabel({ ...base, start: new Date(2026, 11, 23, 11, 0), end: DAY } as never)).toBe(
      "11:00 AM – 1:00 PM"
    );
  });
});
