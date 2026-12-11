import { leftLine } from "../defs/getCourseEvaluations.tool.js";

describe("평가 현황의 남은 입력 합계(2026-12-11 측정: 남은 수가 답에서 사라짐)", () => {
  test("교사 몫과 학생 몫을 나눠 센다", () => {
    const courses = [
      { items: [{ label: "성취도", filled: 20, left: 4 }, { label: "자기평가", by: "학생", filled: 18, left: 6 }] },
      { items: [{ label: "성취도", filled: 10, left: 0 }] },
    ];
    expect(leftLine(courses)).toBe("남은 입력: 교사 몫 4칸, 학생 몫 6칸(항목마다 left). ");
  });

  test("남은 것이 없으면 없다고 말한다", () => {
    expect(leftLine([{ items: [{ label: "성취도", filled: 3, left: 0 }] }])).toBe("남은 입력 없음. ");
    expect(leftLine([])).toBe("남은 입력 없음. ");
  });
});
