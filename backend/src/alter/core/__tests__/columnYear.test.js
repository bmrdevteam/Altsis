import { fixWrongWeekdays } from "../koDates.js";

test("머리글에 해가 적힌 칸은 그 해 달력으로 요일을 본다", () => {
  const table = (first, second) => `| 행사 | 2026년 (기존) | 2027년 |\n|---|---|---|\n| 총회 | 3월 18일(${first}) | 3월 18일(${second}) |`;
  expect(fixWrongWeekdays(table("수", "수"), new Date("2026-12-28T03:00:00Z")).text).toBe(table("수", "목"));
});
