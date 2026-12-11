/**
 * 한 수업 상세의 항목별 빈 학생 이름(2026-12-11 하루 평가: 수행평가 빈칸 3명을 묻는데 수만 답함).
 */
import { gapsByItem, nextStepLine } from "../defs/getCourseEvaluations.tool.js";

describe("항목별 빈 학생", () => {
  const students = [
    { name: "홍길동03", missing: ["수행평가", "세특"] },
    { name: "홍길동06", missing: ["수행평가", "세특"] },
    { name: "홍길동08", missing: ["수행평가", "세특"], studentMissing: ["자기평가"] },
  ];

  test("항목마다 이름을 묶고 전원이면 표시", () => {
    expect(gapsByItem(students, { enrolled: 3 })).toEqual([
      "수행평가 3명(전원): 홍길동03, 홍길동06, 홍길동08",
      "세특 3명(전원): 홍길동03, 홍길동06, 홍길동08",
      "자기평가(학생 입력) 1명: 홍길동08",
    ]);
  });

  test("수강생이 더 많으면 전원 아님, 목록이 잘렸어도 전원 아님", () => {
    expect(gapsByItem(students, { enrolled: 12 })[0]).toBe("수행평가 3명: 홍길동03, 홍길동06, 홍길동08");
    expect(gapsByItem(students, { enrolled: 3, complete: false })[0]).toBe("수행평가 3명: 홍길동03, 홍길동06, 홍길동08");
  });

  test("10명 넘으면 나머지는 수로", () => {
    const many = Array.from({ length: 13 }, (_, i) => ({ name: `학생${i + 1}`, missing: ["세특"] }));
    expect(gapsByItem(many, { enrolled: 20 })[0]).toMatch(/^세특 13명: 학생1, .*학생10 외 3명$/);
  });
});

describe("빈칸 뒤 다음 걸음(2026-12-11 하루 평가 2차 4번)", () => {
  test("빈 평가가 있으면 초안을 물으라고 적는다", () => {
    expect(nextStepLine({ missingCount: 16 })).toContain("빈 칸 평가 초안을 만들어 드릴지");
  });
  test("빈칸이 없거나 학생 한 명을 물으면 붙이지 않는다", () => {
    expect(nextStepLine({ missingCount: 0 })).toBe("");
    expect(nextStepLine({ missingCount: 2, studentQuery: "홍길동03" })).toBe("");
  });
});
