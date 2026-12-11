/**
 * 묶음 표의 빈 묶음 값은 맨 뒤로(2026-12-11 5·6차 측정: "학년 미기재" 행이 실행마다 표 맨 위·맨 아래로 바뀜).
 */
import { blankGroupsLast } from "../../src/services/alterSearch.js";

test("첫 열이 빈 행만 맨 뒤로 보내고 나머지 차례는 그대로 둔다", () => {
  const result = {
    columns: ["grade", "count"],
    rows: [
      { grade: null, count: 1 },
      { grade: "10", count: 55 },
      { grade: "11", count: 50 },
      { grade: "", count: 2 },
      { grade: "12", count: 53 },
    ],
    rowCount: 5,
  };
  expect(blankGroupsLast(result).rows.map((row) => row.grade)).toEqual(["10", "11", "12", null, ""]);
});

test("한 열짜리 결과·빈 값이 없는 결과·모두 빈 결과는 그대로", () => {
  const one = { columns: ["count"], rows: [{ count: null }, { count: 3 }] };
  expect(blankGroupsLast(one)).toBe(one);
  const full = { columns: ["grade", "count"], rows: [{ grade: "10", count: 1 }, { grade: "11", count: 2 }] };
  expect(blankGroupsLast(full)).toBe(full);
  const empty = { columns: ["grade", "count"], rows: [{ grade: null, count: 1 }, { grade: null, count: 2 }] };
  expect(blankGroupsLast(empty)).toBe(empty);
});
