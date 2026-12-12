import { rosterLine } from "../defs/getCourseEvaluations.tool.js";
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
});
