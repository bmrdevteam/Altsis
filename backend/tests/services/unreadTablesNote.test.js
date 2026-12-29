import { unreadTablesNote } from "../../src/services/alterSearchPick.js";
import { ENROLLMENTS_TABLE, REGISTRATIONS_TABLE, SYLLABI_TABLE } from "../../src/services/alterSearchTables.js";

// #2646 92R: 「2학년 학생들이 듣는 수업」에 수업 표만 읽고 「어느 학년이 수강했는지 나오지 않는다」고 답했다.
const specs = [SYLLABI_TABLE, ENROLLMENTS_TABLE, REGISTRATIONS_TABLE];
const question = "2학년 학생들이 듣는 수업 목록과 총 학점을 알려 줘";

test("질문의 말이 칸에 있는 표를 읽지 않았으면 그 표를 알린다", () => {
  const [note] = unreadTablesNote(question, specs, ["syllabi"]);
  expect(note).toContain("이 검색은 syllabi 표만 읽었습니다");
  expect(note).toContain("「학년」 칸은 enrollments·registrations 표");
});

test("그 표를 읽었으면 알리지 않는다", () => {
  expect(unreadTablesNote(question, specs, ["syllabi", "enrollments"])).toEqual([]);
  expect(unreadTablesNote("수업 정원이 가장 큰 수업", specs, ["syllabi"])).toEqual([]);
});

test("결과에 없는 칸으로 거른 조건을 알린다(#2646 94R)", async () => {
  const { hiddenFilterNote } = await import("../../src/services/alterSearchPick.js");
  const sql = "SELECT s.class_title, s.point, COUNT(*) AS student_count FROM enrollments e JOIN syllabi s ON s.id = e.syllabus_id WHERE e.student_grade = '2학년' GROUP BY s.class_title";
  const [note] = hiddenFilterNote(sql, specs, ["class_title", "point", "student_count"]);
  expect(note).toContain("학년(student_grade) = 2학년 조건으로 거른 행입니다");
  expect(hiddenFilterNote(sql, specs, ["class_title", "student_grade"])).toEqual([]);
});

test("모든 행이 맞는 조건만 알린다: 부정·UNION·서브쿼리의 등호는 적지 않는다", async () => {
  const { hiddenFilterNote } = await import("../../src/services/alterSearchPick.js");
  const silent = [
    "SELECT user_name FROM registrations WHERE NOT grade = '1학년'",
    "SELECT user_name FROM registrations WHERE grade = '1학년' OR role = 'teacher'",
    "SELECT user_name FROM registrations WHERE grade = '1학년' UNION SELECT user_name FROM registrations WHERE role = 'teacher'",
    "SELECT class_title FROM syllabi WHERE id NOT IN (SELECT syllabus_id FROM enrollments WHERE student_grade = '1학년')",
  ];
  for (const sql of silent) expect(hiddenFilterNote(sql, specs, ["user_name", "class_title"])).toEqual([]);
  const [note] = hiddenFilterNote("SELECT user_name FROM registrations WHERE NOT grade = '1학년' AND role = 'student'", specs, ["user_name"]);
  expect(note).toContain("(role) = student");
  expect(note).not.toContain("1학년");
});

test("상한까지만 읽은 표가 있으면 전체 수가 아니라고 알린다", async () => {
  const { cutTablesNote } = await import("../../src/services/alterSearchPick.js");
  expect(cutTablesNote([{ name: "enrollments", truncated: false }])).toEqual([]);
  const [note] = cutTablesNote([{ name: "enrollments", truncated: true }, { name: "syllabi", truncated: false }]);
  expect(note).toContain("enrollments 표는 10000행까지만");
  expect(note).not.toContain("syllabi");
});
