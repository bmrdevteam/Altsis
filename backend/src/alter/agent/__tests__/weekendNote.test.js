import { weekendNote } from "../outputCheck.js";
import { weekendDates } from "../../core/koDates.js";

// 2026-12-11(금) 한국 시간 낮
const now = new Date("2026-12-11T03:00:00Z");

describe("주말 날짜 짚기(2026-12-11 5차 측정)", () => {
  test("글 속 앞으로의 토·일요일만 적힌 차례대로 찾는다", () => {
    const text = "상담 기간: 12월 15일(화)~12월 19일(토)\n신청 기한: 12월 12일(토)까지\n지난 12월 6일(일) 회의";
    expect(weekendDates(text, now).map((d) => d.label)).toEqual(["12월 19일(토)", "12월 12일(토)"]);
    expect(weekendDates("2026년 12월 13일 (일) 08:00", now).map((d) => d.label)).toEqual(["12월 13일(일)"]);
    expect(weekendDates("12/14(월)", now)).toEqual([]);
  });

  test("초안의 주말 날짜를 답 끝 한 줄로 짚는다", () => {
    const draft = { kind: "document", content: "신청 기한: 12월 12일(토)까지\n상담: 12월 15일(화)~12월 19일(토)" };
    expect(weekendNote({ message: "상담 주간 안내 써 줘. 12월 15일부터 19일까지", answer: "초안을 만들었어요.", draft, now })).toBe(
      "주말에 잡힌 날짜가 있어요: 12월 12일(토), 12월 19일(토). 의도한 날짜인지 확인해 주세요."
    );
  });

  test("확인 카드의 날짜도 본다", () => {
    const confirmation = { summary: "개인 일정 「학부모 상담」 (2026년 12월 12일 (토) 15:00 ~ 16:00)을 추가합니다." };
    expect(weekendNote({ message: "내일 오후 3시에 학부모 상담 일정 넣어 줘", confirmation, now })).toMatch(/12월 12일\(토\)/);
  });

  test("주말을 말했거나 이미 짚었으면, 평일만 있으면 붙이지 않는다", () => {
    const confirmation = { summary: "2026년 12월 12일 (토) 15:00" };
    expect(weekendNote({ message: "토요일 오후 3시에 넣어 줘", confirmation, now })).toBe("");
    expect(weekendNote({ message: "내일 3시", answer: "내일은 토요일이에요.", confirmation, now })).toBe("");
    expect(weekendNote({ message: "주간 계획표", draft: { kind: "document", content: "주말 학습 계획 12/19(토)" }, now })).toBe("");
    expect(weekendNote({ message: "x", confirmation: { summary: "2026년 12월 14일 (월) 09:00" }, now })).toBe("");
  });

  test("요청이 가리킨 오늘이 주말이면 묻지 않는다(내일은 짚는다)", () => {
    const sat = new Date("2026-12-11T18:26:00Z"); // KST 12월 12일(토) 03:26
    const draft = { kind: "document", content: "# 협의회 회의록\n- **일시:** 2026년 12월 12일(토)\n- 다음 회의: 12월 18일(금)" };
    expect(weekendNote({ message: "오늘 2학년 협의회 메모야. 회의록으로 정리해 줘", draft, now: sat })).toBe("");
    const confirmation = { summary: "2026년 12월 13일 (일) 15:00" };
    expect(weekendNote({ message: "내일 오후 3시에 상담 넣어 줘", confirmation, now: sat })).toMatch(/12월 13일\(일\)/);
  });
});

describe("저장할 회차로 주말 짚기(2026-12-12 반복 일정 측정)", () => {
  const { weekendDaysOf } = require("../../tools/lib/eventRepeat.js");
  const { cardWeekendOf } = require("../runAlterAgent.js");

  test("매주 월요일 반복은 끝나는 날이 일요일이어도 주말 회차가 없다", () => {
    const recurrence = { type: "weekly", days: [1], endDate: new Date("2027-01-31T00:00:00Z") };
    expect(weekendDaysOf({ start: new Date("2026-12-14T07:00:00Z"), recurrence })).toEqual([]);
  });

  test("매일 반복은 주말 회차를 앞에서부터 짚고, 하루 일정은 그날을 짚는다", () => {
    const daily = weekendDaysOf({
      start: new Date("2026-12-14T07:00:00Z"),
      recurrence: { type: "daily", endDate: new Date("2026-12-21T00:00:00Z") },
    });
    expect(daily.map((d) => d.label)).toEqual(["12월 19일(토)", "12월 20일(일)"]);
    expect(weekendDaysOf({ start: new Date("2026-12-19T06:00:00Z"), end: new Date("2026-12-19T07:00:00Z") }).map((d) => d.label)).toEqual([
      "12월 19일(토)",
    ]);
    expect(weekendDaysOf({})).toEqual([]);
  });

  test("카드가 회차를 알려 주면 카드 글을 훑지 않는다", () => {
    const confirmation = { summary: "개인 일정 「과학실 정리」 (2026년 12월 14일 (월) 16:00 ~ 16:30, 매주 월, 2027년 1월 31일 (일)까지)" };
    expect(weekendNote({ message: "매주 월요일에 넣어 줘", confirmation, now })).toMatch(/1월 31일\(일\)/);
    expect(weekendNote({ message: "매주 월요일에 넣어 줘", confirmation, cardWeekend: [], now })).toBe("");
    const sat = [{ t: Date.UTC(2026, 11, 19), label: "12월 19일(토)" }];
    expect(weekendNote({ message: "넣어 줘", confirmation, cardWeekend: sat, now })).toMatch(/12월 19일\(토\)/);
  });

  test("모든 쓰기 항목이 회차를 알려 줄 때만 카드 회차를 쓴다", () => {
    const confirmation = { summary: "x" };
    expect(cardWeekendOf({ items: [{ weekendDays: [] }, { weekendDays: [{ t: 1, label: "a" }] }] }, confirmation)).toEqual({
      cardWeekend: [{ t: 1, label: "a" }],
    });
    expect(cardWeekendOf({ items: [{ weekendDays: [] }, {}] }, confirmation)).toEqual({});
    expect(cardWeekendOf({ items: [] }, confirmation)).toEqual({});
    expect(cardWeekendOf({ items: [{ weekendDays: [] }] }, null)).toEqual({});
  });
});

describe("오늘은 짚지 않는다(#728)", () => {
  test("토요일에 쓴 안내문의 발행일(오늘)은 주말 확인 줄을 붙이지 않는다", () => {
    const now = new Date("2026-12-12T03:00:00Z");
    const draft = { kind: "document", content: "발행일: 2026년 12월 12일(토)\n기말고사 안내입니다." };
    expect(weekendNote({ message: "기말고사 안내문 써 줘", answer: "초안을 만들었어요.", draft, now })).toBe("");
    const later = { kind: "document", content: "발행일: 2026년 12월 12일(토)\n12월 13일(일)에 모입니다." };
    expect(weekendNote({ message: "안내문 써 줘", answer: "초안을 만들었어요.", draft: later, now })).toMatch(/12월 13일\(일\)/);
  });
});
