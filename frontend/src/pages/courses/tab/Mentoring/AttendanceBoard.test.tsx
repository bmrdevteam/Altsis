/** 출석부: 남은 학생을 한꺼번에 채우는 단추는 명단 위에 있고, 모두 적으면 사라진다 */
import { render, screen } from "@testing-library/react";
import AttendanceBoard from "./AttendanceBoard";

const mockBook = { canEdit: true, sessions: ["2026-03-02"], period: null, records: [] as object[] };
jest.mock("hooks/useAPIv2", () => ({ __esModule: true, ALERT_ERROR: jest.fn(), default: () => ({}) }));
jest.mock("hooks/useAttendanceAPI", () => ({
  __esModule: true,
  default: () => ({ RAttendanceBook: () => Promise.resolve(mockBook), UAttendance: jest.fn(), CMarkAllPresent: jest.fn() }),
}));

const students: any[] = ["하늘", "바다"].map((studentName, i) => ({ student: `s${i}`, studentName, studentId: `id${i}`, studentGrade: "1" }));

test("명단보다 먼저 나온다", async () => {
  mockBook.records = [];
  render(<AttendanceBoard syllabusId="c1" students={students} />);
  const button = await screen.findByRole("button", { name: "남은 2명 출석으로" });
  expect(button.compareDocumentPosition(screen.getByText("하늘")) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
});

test("남은 학생이 없으면 단추가 없다", async () => {
  mockBook.records = students.map(({ student }) => ({ student, date: "2026-03-02", status: "present" }));
  render(<AttendanceBoard syllabusId="c1" students={students} />);
  await screen.findByText("하늘");
  expect(screen.queryByRole("button", { name: /출석으로/ })).toBeNull();
});
