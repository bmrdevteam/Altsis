import { blockWeekday, parseWeekday } from "../../src/utils/weekday.js";
import { classWeekdays } from "../../src/services/attendanceRules.js";
import { blockDay, blockPeriod } from "../../src/alter/tools/lib/timeBlock.js";

test.each([
  ["월", 1], ["월요일", 1], ["(월)", 1], [" 월 (1일)", 1], ["월3", 1], ["일요일", 0], ["토", 6],
  ["Mon", 1], ["MONDAY", 1], ["Tues.", 2], ["Wednesday", 3], ["Thu 3", 4], ["Fri", 5], ["Sat", 6], ["sun", 0],
])("「%s」을 요일로 읽는다", (text, day) => {
  expect(parseWeekday(text)).toBe(day);
});

test.each(["", "교시", "일정", "수업", "토론", "Month", "1교시", "점심", null, undefined, 3])("「%s」은 요일이 아니다", (text) => {
  expect(parseWeekday(text)).toBeNull();
});

test("출석부와 Alter가 다르게 쓴 요일도 같은 요일로 본다", () => {
  expect(classWeekdays([{ day: "수요일" }, { day: "Mon" }, { day: "", label: "금2" }, { day: "특강" }])).toEqual([1, 3, 5]);
  expect(blockWeekday({ day: "A", label: "화1" })).toBe(2);
  expect([blockDay({ day: "Mon" }), blockDay({ label: "수요일 3교시" }), blockDay({ label: "점심" })]).toEqual(["월", "수", ""]);
  expect(blockPeriod({ label: "Mon 3" })).toBe(3);
});
