import { endAfterStartMove, endsBeforeStart } from "./eventFormDates";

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
