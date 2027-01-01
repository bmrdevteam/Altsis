/** 내 출석: 읽지 못했으면 합계를 0으로 보이지 않고 까닭을 적는다. */
import { render, screen } from "@testing-library/react";
import MyAttendance from "./MyAttendance";

const mockRead = jest.fn();
jest.mock("hooks/useAttendanceAPI", () => ({ __esModule: true, default: () => ({ RAttendanceBook: mockRead }) }));

test("읽은 출석은 상태마다 세어 보인다", async () => {
  mockRead.mockResolvedValue({ records: [{ date: "2026-12-01", status: "late" }] });
  render(<MyAttendance syllabusId="c1" />);
  expect(await screen.findAllByText("지각")).toHaveLength(2);
  expect(screen.queryByRole("alert")).toBeNull();
});

test("읽지 못하면 까닭만 보인다", async () => {
  mockRead.mockRejectedValue({ response: { status: 403, data: { message: "PERMISSION_DENIED" } } });
  render(<MyAttendance syllabusId="c1" />);
  expect((await screen.findByRole("alert")).textContent).toMatch(/권한/);
  expect(screen.queryByText("지각")).toBeNull();
  expect(screen.queryByText("0")).toBeNull();
});
