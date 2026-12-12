/**
 * 다시 묻기 전에 코드가 따지는 검사(2026-12-12 검색 토큰 줄이기).
 */
import {
  extractLiteralConditions,
  findMissingLiterals,
  formatRowsTable,
  parseNeededTables,
  unseenTables,
} from "../../src/services/alterSearchCheck.js";

const loaded = [
  {
    name: "enrollments",
    columns: ["student_grade", "class_title"],
    rows: [
      { student_grade: "3", class_title: "공통 수학" },
      { student_grade: "1", class_title: "국어" },
    ],
  },
];

test("문자열 비교(=, IN, LIKE)만 뽑고 NOT은 뺀다", () => {
  const conds = extractLiteralConditions(
    `SELECT * FROM enrollments e WHERE e.student_grade = '3' AND class_title LIKE '%수학%' AND "성취도" IN ('A','B') AND grade NOT LIKE 'x' AND point > 2`
  );
  expect(conds).toEqual([
    { column: "student_grade", op: "=", values: ["3"] },
    { column: "class_title", op: "LIKE", values: ["%수학%"] },
    { column: "성취도", op: "IN", values: ["A", "B"] },
  ]);
});

test("저장값에 없는 값만 찾고 가까운 실제 값을 붙인다", () => {
  const missing = findMissingLiterals(
    `SELECT * FROM enrollments WHERE student_grade = '3학년' AND class_title LIKE '%수학%'`,
    loaded
  );
  expect(missing).toHaveLength(1);
  expect(missing[0]).toMatchObject({ column: "student_grade", value: "3학년" });
  expect(missing[0].nearest).toContain("3");
});

test("값이 모두 있으면 진짜 0건이다", () => {
  expect(findMissingLiterals(`SELECT * FROM enrollments WHERE student_grade = '3' AND class_title = '국어'`, loaded)).toEqual([]);
});

test("모르는 열이나 빈 표는 판단하지 않는다", () => {
  expect(findMissingLiterals(`SELECT * FROM enrollments WHERE subject = '수학'`, loaded)).toEqual([]);
  expect(findMissingLiterals(`SELECT * FROM x WHERE student_grade = '9'`, [{ name: "x", columns: ["student_grade"], rows: [] }])).toEqual([]);
});

test("보지 못한 표와 NEED 요청", () => {
  expect(unseenTables(["enrollments", "form_a"], ["enrollments"])).toEqual(["form_a"]);
  expect(parseNeededTables("NEED: form_a, form_없는표", ["form_a"])).toEqual(["form_a"]);
  expect(parseNeededTables("```sql\nSELECT 1\n```", ["form_a"])).toEqual([]);
});

test("결과를 탭 표로, 글자 한도 안에서", () => {
  const t = formatRowsTable(["a", "b"], [{ a: 1, b: "x\ty" }, { a: 2, b: null }]);
  expect(t.text).toBe("a\tb\n1\tx y\n2\t");
  const many = formatRowsTable(["a"], Array.from({ length: 100 }, (_, i) => ({ a: "가".repeat(50) + i })), { maxRows: 100, maxChars: 500 });
  expect(many.shown).toBeLessThan(10);
});
