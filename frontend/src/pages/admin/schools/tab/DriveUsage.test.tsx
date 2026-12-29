import { act, fireEvent, render, screen } from "@testing-library/react";
import { DriveAPI } from "hooks/useDriveAPI";
import DriveUsage from "./DriveUsage";

jest.mock("hooks/useDriveAPI", () => ({ DriveAPI: { RUsage: jest.fn(), ULimits: jest.fn() } }));
const GB = 1024 ** 3;

it("바꾼 한도만 저장할 수 있고, 목록에 없는 한도도 그대로 보인다", async () => {
  window.alert = jest.fn();
  (DriveAPI.RUsage as jest.Mock).mockResolvedValue({ limits: { teacher: 3 * GB, student: GB }, totalBytes: 2048, people: [{ userId: "kim", userName: "김민준", bytes: 2048 }] });
  (DriveAPI.ULimits as jest.Mock).mockImplementation(async ({ teacher, student }) => ({ limits: { teacher, student } }));
  await act(async () => void render(<DriveUsage schoolId="s1" />));
  const save = screen.getByRole("button", { name: "저장" }) as HTMLButtonElement;
  expect(save.disabled).toBe(true);
  expect((screen.getByLabelText("교사") as HTMLSelectElement).selectedOptions[0].textContent).toBe("3GB");
  expect(screen.getByRole("cell", { name: "2KB" })).toBeTruthy();
  fireEvent.change(screen.getByLabelText("학생"), { target: { value: String(2 * GB) } });
  await act(async () => void fireEvent.click(save));
  expect(DriveAPI.ULimits).toHaveBeenCalledWith({ school: "s1", teacher: 3 * GB, student: 2 * GB });
  expect(save.disabled).toBe(true);
});
