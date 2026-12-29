import { inComingYear } from "../lib/comingYear.js";

const now = new Date("2026-12-29T03:00:00Z");
const fix = (data, ctx) => inComingYear(data, ctx, now);

test("「내년 6월」이라고 한 일정이 지난 올해 날짜로 오면 다음 해로 옮긴다(2026-12-29 rg-calendar-six)", () => {
  expect(fix({ date: "2026-06-07", endDate: "2026-06-09" }, { message: "내년 6월 행사 넣어 줘. 6월 7일 작가와의 만남" })).toEqual({ date: "2027-06-07", endDate: "2027-06-09" });
  expect(fix({ date: "2026-06-25" }, { userHeard: "2027학년도 6월 행사", message: "헌책 나눔은 빼 줘" }).date).toBe("2027-06-25");
  expect(fix({ date: "2026-03-02", repeat: { until: "2026-07-20" } }, { message: "내년 1학기 매주" }).repeat.until).toBe("2027-07-20");
});

test("해를 말하지 않았거나, 올해·지난 일을 말했거나, 앞날이면 그대로 둔다", () => {
  for (const [date, message] of [
    ["2026-06-07", "6월 7일 상담한 것 기록해 줘"],
    ["2026-06-07", "2026년 6월 7일, 2027년 6월 7일"],
    ["2026-12-30", "내년 준비 회의 12월 30일"],
    ["2025-06-07", "내년 6월 7일"],
  ]) {
    const data = { date };
    expect(fix(data, { message })).toBe(data);
  }
});
