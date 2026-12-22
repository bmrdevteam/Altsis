import { getUpcomingRecurringInstances } from "../../src/services/upcomingRecurrence.js";

const kst = (iso) => new Date(`${iso}+09:00`);

// #2535: 리마인더 창도 캘린더 화면과 같은 반복 규칙으로 센다(빼낸 회차, 매달 말일).
describe("getUpcomingRecurringInstances", () => {
  test("빼낸 회차는 리마인더 창에 넣지 않는다", () => {
    const event = {
      _id: "e1",
      title: "회의",
      start: kst("2026-12-20T18:00:00"),
      end: kst("2026-12-20T19:00:00"),
      recurrence: { type: "daily", exdates: ["2026-12-23"] },
    };
    const got = getUpcomingRecurringInstances(event, kst("2026-12-23T00:00:00"), kst("2026-12-24T00:00:00"));
    expect(got.map((i) => i.start.toISOString())).not.toContain(kst("2026-12-23T18:00:00").toISOString());
    expect(got.map((i) => i.start.toISOString())).toContain(kst("2026-12-24T18:00:00").toISOString());
    expect(got.every((i) => i.isRecurring && i.title === "회의")).toBe(true);
  });

  test("매달 31일 반복은 2월에 그달 마지막 날", () => {
    const event = { _id: "e2", title: "말일", start: kst("2026-12-31T10:00:00"), end: kst("2026-12-31T11:00:00"), recurrence: { type: "monthly" } };
    const got = getUpcomingRecurringInstances(event, kst("2027-02-28T00:00:00"), kst("2027-02-28T23:00:00"));
    expect(got.map((i) => i.start.toISOString())).toEqual([kst("2027-02-28T10:00:00").toISOString()]);
  });

  test("반복이 아니면 비어 있다", () => {
    expect(getUpcomingRecurringInstances({ start: new Date(), end: new Date(), recurrence: { type: "none" } }, new Date(), new Date())).toEqual([]);
  });
});
