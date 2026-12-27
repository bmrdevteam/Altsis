import { wrongWeekdayColumn } from "../weekdayColumn.js";

const now = new Date("2026-12-28T03:00:00Z");
const table = (...rows) => ["| 요일 | 날짜 | 일정 |", "|---|---|---|", ...rows.map(([a, b]) => `| ${a} | ${b} | 없음 |`)].join("\n");
const wrong = (content) => wrongWeekdayColumn(content, now, "Asia/Seoul");

test("하루씩 밀린 주간 계획표를 찾는다(of-week-plan-real)", () => {
  const found = wrong(table(["일", "1/4"], ["월", "1/5"], ["화", "1/6"]));
  expect(found).toHaveLength(3);
  expect(found[0]).toBe("표의 1/4: 일요일로 적혔는데 2027년 달력으로 월요일");
});

test("맞는 표는 두고, 날짜 꼴과 칸 차례가 달라도 본다", () => {
  expect(wrong(table(["월", "1/4"], ["화", "1/5"], ["**수요일**", "1월 6일"]))).toEqual([]);
  expect(wrong(table(["12/31(목)", "목"], ["1/1", "금"], ["1/2", "토"]))).toEqual([]);
  expect(wrong(table(["2027. 1. 4.", "일"], ["2027. 1. 5.", "월"]))).toHaveLength(2);
});

test("몇 가운데 몇인 칸, 한 줄뿐인 표, 요일 칸이 여럿인 표는 보지 않는다", () => {
  expect(wrong(table(["월", "3/4"], ["화", "4/4"], ["수", "2/4"]))).toEqual([]);
  expect(wrong(table(["일", "1/4"]))).toEqual([]);
  expect(wrong("| 월 | 화 | 1/4 |\n| 수 | 목 | 1/5 |")).toEqual([]);
});
