import { asksDayView } from "../rules/dayAsk.js";

describe("수업이 있다고 알려 준 말은 하루 일정을 묻는 말이 아니다", () => {
  test("진도표를 부탁하며 적은 「수업이 있어.」", () => {
    expect(asksDayView("2027년 3월 8일부터 4월 16일까지 매주 월·수·금 수학 수업이 있어. 3월 19일은 학교 행사라 못 해. 진도표로 짜 줘.")).toBe(false);
    expect(asksDayView("내일 수업이 있어서 학습지가 필요해")).toBe(false);
  });
  test("묻는 말은 그대로", () => {
    for (const said of ["내일 수업 있어?", "내일 수업 있어", "12월 18일 내 수업 몇 개야?", "이번 주 내 할 일 뭐 있어?", "오늘 내 일정 알려줘"]) expect(asksDayView(said)).toBe(true);
  });
});
