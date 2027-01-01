import { occurrencePayload, wholeEventPayload } from "./eventPayload";
import { EventFormData } from "./view/EventFormPopup/Index";

const form: EventFormData = {
  title: "상담",
  description: "",
  startDate: "2026-12-30",
  startTime: "10:00",
  endDate: "2026-12-30",
  endTime: "11:00",
  isAllDay: false,
  scope: "personal",
  recurrenceType: "none",
  recurrenceEndDate: "",
  color: "#4285f4",
};

test("학교인지 개인인지와 기본 캘린더를 늘 적어 보낸다(빼면 옮겨지지 않는다)", () => {
  expect(wholeEventPayload(form)).toMatchObject({ scope: "personal", calendarId: null });
  expect(JSON.parse(JSON.stringify(wholeEventPayload(form)))).toHaveProperty("calendarId", null);
  expect(wholeEventPayload({ ...form, scope: "school", calendarId: "c1" })).toMatchObject({ scope: "school", calendarId: "c1" });
});

test("종일 일정은 고른 날짜를 그대로 담는다", () => {
  const { start, end } = wholeEventPayload({ ...form, isAllDay: true, endDate: "2026-12-31" });
  expect([start, end]).toEqual(["2026-12-30T00:00:00.000Z", "2026-12-31T00:00:00.000Z"]);
});

test("요일은 매주 반복에만, 종료일은 반복에만 보낸다", () => {
  const weekly = wholeEventPayload({ ...form, recurrenceType: "weekly", recurrenceEndDate: "2027-02-26", daysOfWeek: [3] });
  expect(weekly.recurrence).toEqual({ type: "weekly", endDate: "2027-02-26T00:00:00.000Z", days: [3] });
  const none = wholeEventPayload({ ...form, recurrenceEndDate: "2027-02-26", daysOfWeek: [3] });
  expect(none.recurrence).toEqual({ type: "none", endDate: undefined, days: undefined });
});

test("한 회차만 고칠 때는 반복을 보내지 않는다", () => {
  const payload = occurrencePayload(form, "2026-12-30T01:00:00.000Z");
  expect(payload).toMatchObject({ applyTo: "this", occurrence: "2026-12-30T01:00:00.000Z", scope: "personal" });
  expect(payload).not.toHaveProperty("recurrence");
});

test("한 회차와 반복 전체 모두 시작 알림과 학교 전체 알림을 보낸다", () => {
  const on = { ...form, scope: "school" as const, scheduleStart: { enabled: true }, notifySchool: true };
  const alerts = { scheduleStart: { enabled: true }, notifySchool: true };
  expect(wholeEventPayload(on)).toMatchObject(alerts);
  expect(occurrencePayload(on, "2026-12-30T01:00:00.000Z")).toMatchObject(alerts);
});
