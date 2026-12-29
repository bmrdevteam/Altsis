import { otherGradesFact, rosterLine } from "../defs/getCourseEvaluations.tool.js";
import { missingFacts } from "../../core/answerFacts.js";
import { factLine } from "../../core/counts.js";
import { otherGradeStudents } from "../lib/courseEvaluations.js";

describe("평가 표 학생은 수강 명부(#811)", () => {
  test("학년이 다른 수강생을 코드가 알린다", () => {
    const rows = [
      ...Array.from({ length: 16 }, (_, i) => ({ name: `홍길동${String(i + 1).padStart(2, "0")}`, grade: "2학년" })),
      { name: "홍길동17", grade: "1학년" },
    ];
    const other = otherGradeStudents(rows);
    expect(other).toEqual({ main: "2학년", students: [{ name: "홍길동17", grade: "1학년" }], count: 1 });
    const line = rosterLine(other);
    expect(line).toContain("모두 수강생");
    expect(line).toContain("홍길동17(1학년)");
  });
  test("한 학년이면 명부 안내만", () => {
    expect(otherGradeStudents([{ name: "가", grade: "2학년" }, { name: "나", grade: "2학년" }])).toBeUndefined();
    expect(rosterLine(undefined)).toContain("수강 명부");
  });
  test("수강 명단을 물으면 학년이 다른 수강생을 답이 꼭 말할 사실로 낸다(#811 재검증)", () => {
    const other = { main: "2학년", students: [{ name: "홍길동17", grade: "1학년" }], count: 1 };
    const ask = "2학년 과학에서 평가 기록이 비어 있는 학생과, 그 학생이 지금 수강생 명단에 들어 있는지 한 표로 정리해 줘.";
    const fact = factLine(otherGradesFact(other, ask));
    expect(fact).toBe("학년이 다른 수강생: 홍길동17(1학년)");
    // 표에 「홍길동17 | 예」만 있으면 빠진 것으로 보고, 학년을 적었으면 붙이지 않는다.
    expect(missingFacts("| 홍길동17 | 예 |", [fact])).toEqual([fact]);
    expect(missingFacts("| 홍길동17(1학년) | 예 |", [fact])).toEqual([]);
    expect(factLine(otherGradesFact(other, "2학년 과학 빈 평가 알려 줘"))).toBe("");
    expect(factLine(otherGradesFact(undefined, ask))).toBe("");
  });
});
