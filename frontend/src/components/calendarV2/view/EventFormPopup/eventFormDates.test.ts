import { endAfterStartMove, endAfterStartTimeMove, endsBeforeStart, savedEndDate } from "./eventFormDates";

test("시작을 옮기면 종료가 같은 날수만큼 따라간다(#2533)", () => {
  expect(endAfterStartMove("2026-12-22", "2026-12-24", "2026-12-22")).toBe("2026-12-24");
  expect(endAfterStartMove("2026-12-30", "2027-01-02", "2026-12-31")).toBe("2027-01-03");
  expect(endAfterStartMove("2026-12-22", "2026-12-20", "2026-12-23")).toBe("2026-12-21");
});

test("종료가 시작보다 앞서는지 본다(#2533)", () => {
  const base = { startDate: "2026-12-24", startTime: "09:00", endDate: "2026-12-22", endTime: "10:00", isAllDay: false };
  expect(endsBeforeStart(base)).toBe(true);
  expect(endsBeforeStart({ ...base, endDate: "2026-12-24" })).toBe(false);
  expect(endsBeforeStart({ ...base, endDate: "2026-12-24", endTime: "08:00" })).toBe(true);
  expect(endsBeforeStart({ ...base, endDate: "2026-12-24", endTime: "08:00", isAllDay: true })).toBe(false);
});

test("매일·매주 반복은 시작 날짜에 끝나므로 시각만으로 앞뒤를 본다", () => {
  const form = { startDate: "2026-12-24", startTime: "09:00", endDate: "2026-12-25", endTime: "08:00", isAllDay: false };
  const invalid = (type: string, extra = {}) => {
    const v = { ...form, ...extra };
    return endsBeforeStart({ ...v, endDate: savedEndDate(type, v.startDate, v.endDate) });
  };
  expect(["daily", "weekly"].map((type) => invalid(type))).toEqual([true, true]);
  expect(["none", "monthly"].map((type) => invalid(type))).toEqual([false, false]);
  expect(invalid("monthly", { endDate: "2026-12-23" })).toBe(true);
  expect(invalid("weekly", { isAllDay: true })).toBe(false);
});

test("시작 시각을 옮기면 종료 시각이 따라간다(#2533)", () => {
  const v = { startDate: "2026-12-23", startTime: "09:00", endDate: "2026-12-23", endTime: "10:00" };
  expect(endAfterStartTimeMove(v, "14:30")).toEqual({ date: "2026-12-23", time: "15:30" });
  expect(endAfterStartTimeMove(v, "23:30")).toEqual({ date: "2026-12-24", time: "00:30" });
});
