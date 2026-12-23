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
