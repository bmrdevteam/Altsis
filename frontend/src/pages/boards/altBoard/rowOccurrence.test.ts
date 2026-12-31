import { isBlankAddedRow, matchesOccurrence, occurrenceLabelOf } from "./rowOccurrence";

jest.mock("i18n/schoolTime", () => ({ ...jest.requireActual("i18n/schoolTime"), schoolTimeZone: () => "Asia/Seoul" }));

const form = (over = {}): any => ({
  settings: {
    openAt: "2026-12-06T15:00:00.000Z", // 12월 7일(월) 0시
    closeAt: "2026-12-09T14:59:00.000Z", // 12월 9일(수) 23:59
    requiredMode: true,
    allowMultipleResponses: true,
    weekdaySchedule: { enabled: true, daysOfWeek: [1, 2, 3], startTime: "09:00", endTime: "18:00", endDayOffset: 0 },
    ...over,
  },
});
const row = (over = {}): any => ({ _id: "r", data: {}, _submittedAt: null, ...over });

test("응답에 적힌 회차를 보이고, 지금은 없는 회차는 날짜만 보인다(#2632)", () => {
  const labelOf = occurrenceLabelOf(form())!;
  expect(labelOf(row({ _weekdayOccurrenceKey: "2026-12-08" }))).toBe("2회차 · 12/8");
  expect(labelOf(row({ _submittedAt: "2026-12-07T01:00:00.000Z" }))).toBe("1회차 · 12/7");
  expect(labelOf(row({ _weekdayOccurrenceKey: "2026-11-30" }))).toBe("11/30");
  expect(labelOf(row())).toBe("-");
});

test("요일마다 여는 활동이 아니면 회차 열을 두지 않는다", () => {
  expect(occurrenceLabelOf(form({ weekdaySchedule: undefined }))).toBeNull();
  expect(occurrenceLabelOf(undefined)).toBeNull();
});

test("회차 필터: 「1회차」에 11회차가 걸리지 않는다", () => {
  expect(matchesOccurrence("1회차 · 12/7", "1회차")).toBe(true);
  expect(matchesOccurrence("11회차 · 12/17", "1회차")).toBe(false);
  expect(matchesOccurrence("2회차 · 12/8", "12/8")).toBe(true);
  expect(matchesOccurrence("2회차 · 12/8", " ")).toBe(true);
});

test("값을 넣지 않은 「행 추가」만 빈 줄이다(#2615)", () => {
  expect(isBlankAddedRow(row())).toBe(true);
  expect(isBlankAddedRow(row({ data: { q1: "", _assessment: { byField: {} } } }))).toBe(true);
  expect(isBlankAddedRow(row({ data: { q1: 0 } }))).toBe(false);
  expect(isBlankAddedRow(row({ _submittedAt: undefined }))).toBe(false); // 제출 시각을 적지 않던 옛 응답
  expect(isBlankAddedRow(row({ _submittedAt: "2026-12-07T01:00:00.000Z" }))).toBe(false);
});
