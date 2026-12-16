/**
 * 묶음 표의 빈 묶음 값은 맨 뒤로(2026-12-11 5·6차 측정: "학년 미기재" 행이 실행마다 표 맨 위·맨 아래로 바뀜).
 */
import { blankGroupsLast, searchAnswerFacts } from "../../src/services/alterSearch.js";
import { factLine } from "../../src/alter/core/counts.js";

// 사실은 모양 있는 값(core/counts.js)이다(4단계 수 대조 공통). 시험은 답 확인이 읽는 줄(factLine)로 본다.
const lines = (facts) => facts.map(factLine);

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

describe("검색 답이 꼭 전할 사실(2026-12-11 7차: 합계 159명과 기준 학기가 답에서 빠짐)", () => {
  const season = { year: "2026학년도", term: "4쿼터" };
  test("인원 열의 합계와 기준 학기", () => {
    const aggregates = [{ column: "학생 수", sum: 159, count: 4, skipped: 0 }];
    expect(lines(searchAnswerFacts({ aggregates, rowCount: 4, season, seasonScope: "current" }))).toEqual(["합계: 159명", "기준: 2026학년도 4쿼터"]);
  });
  test("점수 합, 한 행, 잘린 결과는 사실로 내지 않는다", () => {
    expect(searchAnswerFacts({ aggregates: [{ column: "점수", sum: 300, skipped: 0 }], rowCount: 4, season })).toEqual([]);
    expect(searchAnswerFacts({ aggregates: [{ column: "학생 수", sum: 9, skipped: 0 }], rowCount: 1, season })).toEqual([]);
    expect(
      searchAnswerFacts({ aggregates: [{ column: "학생 수", sum: 9, skipped: 0 }], rowCount: 4, truncated: true, season })
    ).toEqual([]);
  });
  test("무엇을 셌는지 모르는 열은 숫자만, 여러 학기 범위면 기준 학기를 붙이지 않는다(8차: count 열에 '건'을 붙여 답의 159명과 어긋남)", () => {
    const aggregates = [{ column: "count", sum: 12, skipped: 0 }];
    expect(lines(searchAnswerFacts({ aggregates, rowCount: 3, season, seasonScope: "activated" }))).toEqual(["합계: 12"]);
  });
  test("건수 열은 건으로", () => {
    const aggregates = [{ column: "제출 건수", sum: 12, skipped: 0 }];
    expect(lines(searchAnswerFacts({ aggregates, rowCount: 3, season, seasonScope: "activated" }))).toEqual(["합계: 12건"]);
  });
});
