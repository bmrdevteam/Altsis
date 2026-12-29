/**
 * 확인 카드의 값 가운데 시스템이 만든 글(반복·알림·리마인더 구분)의 계약: 글은 그대로이고, 값의 종류가 곁에 실린다(#2728).
 */
import { saidField, saidOf } from "../../core/say.js";
import { eventAlertWords, alertChoiceWords } from "../lib/eventAlerts.js";
import { repeatLabel } from "../lib/eventRepeat.js";
import { eventLabelWithRepeat } from "../lib/personalEventPlan.js";

describe("일정 카드의 반복·알림 값", () => {
  const start = new Date("2099-04-01T01:00:00Z");
  const weekly = { type: "weekly", days: [1, 3], endDate: new Date("2099-06-30T14:59:59Z") };

  test("반복 글은 전과 같고 요일은 낱말 열쇠, 끝 날짜는 값으로 실린다", () => {
    const text = repeatLabel(weekly, start);
    expect(text).toBe("매주 월·수, 2099년 6월 30일 (화)까지");
    expect(saidOf(text)).toEqual({ key: "say.value.repeatWeekly", params: { daysSays: "read.weekday.mon,read.weekday.wed", dayTo: "2099-06-30" } });
    expect(saidOf(repeatLabel({ type: "daily" }, start))).toEqual({ key: "say.value.repeatDailyOpen", params: {} });
    expect(repeatLabel({ type: "monthly" }, start)).toBe("매달 1일, 끝 날짜 없음");
    expect(saidOf(repeatLabel({ type: "monthly" }, start))).toEqual({ key: "say.value.repeatMonthlyOpen", params: { date: 1 } });
    expect(saidOf(repeatLabel({ type: "weekly" }, null))).toEqual({ key: "say.value.repeatWeeklyAnyOpen", params: {} });
  });

  test("일시 + 반복 값은 조각 목록으로 실린다(다 옮긴 목록만 값의 종류가 된다)", () => {
    const text = eventLabelWithRepeat({ start, end: new Date("2099-04-01T02:00:00Z"), isAllDay: false, recurrence: weekly });
    expect(text).toBe("2099년 4월 1일 (수) 10:00 ~ 11:00, 매주 월·수, 2099년 6월 30일 (화)까지");
    const field = saidField({ label: "일시", value: text });
    expect(field.i18n.value.parts.map((part) => part.key)).toEqual(["say.value.timeRange", "say.value.repeatWeekly"]);
    expect(field.i18n.value.more).toBeUndefined();
  });

  test("알림 값은 화면 선택지 글자로 알아본다", () => {
    expect(saidOf(alertChoiceWords(30))).toEqual({ key: "say.value.remind30", params: {} });
    expect(saidOf(alertChoiceWords(1440))).toEqual({ key: "say.value.remind1440", params: {} });
    const both = eventAlertWords({ scheduleStart: { enabled: true }, reminder: { enabled: true, useDefault: false, minutesBefore: 60 } });
    expect(both).toBe("일정 시작 알림(시작 시각), 리마인더 1시간 전");
    expect(saidField({ label: "알림", value: both }).i18n.value.parts.map((part) => part.key)).toEqual(["say.value.alertStart", "say.value.remind60"]);
    expect(saidOf(eventAlertWords({}))).toEqual({ key: "say.value.alertNone", params: {} });
  });
});
