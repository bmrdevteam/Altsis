import { isBoardMember, isBoardMemberAsUser } from "../../src/services/boards.js";

const schoolBoard = (groups) => ({
  _id: "board-1",
  school: "school-oid",
  schoolId: "school1",
  scope: "school",
  members: { groups, users: [] },
});

const student = { _id: "u-student", userId: "student1", auth: "member", schools: [{ schoolId: "school1" }] };
const teacher = { _id: "u-teacher", userId: "teacher1", auth: "member", schools: [{ schoolId: "school1" }] };

describe("school board membership by season role", () => {
  const teachersOnly = schoolBoard({ manager: true, teacher: true, student: false });
  const studentsOnly = schoolBoard({ manager: true, teacher: false, student: true });

  test("a student is not a member of a school board open to teachers only", () => {
    expect(isBoardMemberAsUser(teachersOnly, student, "student")).toBe(false);
    expect(isBoardMember(teachersOnly, student, "student")).toBe(false);
  });

  test("a teacher is not a member of a school board open to students only", () => {
    expect(isBoardMemberAsUser(studentsOnly, teacher, "teacher")).toBe(false);
  });

  test("the matching role group still lets people in", () => {
    expect(isBoardMemberAsUser(teachersOnly, teacher, "teacher")).toBe(true);
    expect(isBoardMemberAsUser(studentsOnly, student, "student")).toBe(true);
  });

  test("someone of the school with no season role keeps the school affiliation access", () => {
    expect(isBoardMemberAsUser(teachersOnly, student, null)).toBe(true);
    const outsider = { ...student, schools: [{ schoolId: "school2" }] };
    expect(isBoardMemberAsUser(teachersOnly, outsider, null)).toBe(false);
  });
});
