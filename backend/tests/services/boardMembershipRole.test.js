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

describe("current season registration", () => {
  let pickCurrentRegistration;
  beforeAll(async () => {
    ({ pickCurrentRegistration } = await import("../../src/services/boards.js"));
  });
  const now = new Date("2026-12-08T09:00:00Z");
  const last = { _id: "b", role: "student", period: { start: "2025-03-01", end: "2026-02-28" } };
  const current = { _id: "a", role: "teacher", period: { start: "2026-03-01", end: "2027-02-28" } };

  test("the registration whose season covers today wins over an older one", () => {
    expect(pickCurrentRegistration([last, current], now).role).toBe("teacher");
    expect(pickCurrentRegistration([current, last], now).role).toBe("teacher");
  });

  test("without a season covering today the latest season is used", () => {
    const later = new Date("2028-01-01T00:00:00Z");
    expect(pickCurrentRegistration([last, current], later).role).toBe("teacher");
    expect(pickCurrentRegistration([], now)).toBeNull();
  });
});
