import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import ConfirmCourseButton from "./ConfirmCourseButton";

const mockConfirm = jest.fn();
jest.mock("hooks/useAPIv2", () => ({
  __esModule: true,
  default: () => ({ SyllabusAPI: { UConfirmSyllabus: mockConfirm } }),
  ALERT_ERROR: jest.fn(),
}));

const show = (teachers: { _id: string; confirmed?: boolean }[], onConfirmed = jest.fn()) =>
  render(<ConfirmCourseButton syllabus={{ _id: "c1", teachers }} userId="me" onConfirmed={onConfirmed} />);

test("아직 승인하지 않은 담당 교사에게만 보인다", () => {
  show([{ _id: "me", confirmed: true }]);
  show([{ _id: "other" }]);
  expect(screen.queryByText("승인")).toBeNull();
});

test("한 번 누르면 승인하고 수업을 다시 읽는다", async () => {
  mockConfirm.mockResolvedValue({});
  const onConfirmed = jest.fn();
  show([{ _id: "me" }, { _id: "other" }], onConfirmed);
  fireEvent.click(screen.getByText("승인"));
  await waitFor(() => expect(onConfirmed).toHaveBeenCalledTimes(1));
  expect(mockConfirm).toHaveBeenCalledWith({ params: { _id: "c1" } });
});
