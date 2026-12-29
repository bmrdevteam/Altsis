/** 복구는 무엇이 바뀌는지 묻고 나서만 하고, 파일 이름에서 종류를 알아본다. */
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import BackupFilesPopup from "./BackupFilesPopup";
import { kindOfFileName } from "./backupKind";
import RestorePopup from "./RestorePopup";

const mockRestore = jest.fn();
jest.mock("hooks/useAPIv2", () => ({
  __esModule: true,
  ALERT_ERROR: jest.fn(),
  default: () => ({ AcademyAPI: { URestoreAcademy: mockRestore }, FileAPI: {} }),
}));
jest.mock("components/driveBackup/DriveBackup", () => ({ DriveBackupDetail: () => null }));

const SUCCESS = "성공";
let confirm: jest.SpyInstance;
let alert: jest.SpyInstance;
beforeEach(() => {
  Object.assign(globalThis, { SUCCESS_MESSAGE: SUCCESS });
  mockRestore.mockReset().mockResolvedValue({ withoutPassword: 0 });
  confirm = jest.spyOn(window, "confirm").mockReturnValue(true);
  alert = jest.spyOn(window, "alert").mockImplementation(() => undefined);
});
afterEach(() => jest.restoreAllMocks());

const upload = async (name: string, content: string) => {
  const file = new File([content], name, { type: "application/json" });
  Object.assign(file, { text: async () => content });
  await act(async () => void fireEvent.change(screen.getByLabelText("파일 선택"), { target: { files: [file] } }));
};

test("파일 이름에서 종류를 읽는다", () => {
  expect(["users.json", "users (1).json", "log.txt", "drive.json", "학생.json"].map(kindOfFileName)).toEqual(["users", "users", null, null, null]);
});

test("올린 파일의 종류로 맞추고, 몇 개로 바뀌는지 묻고, 그만두면 복구하지 않는다", async () => {
  const onClose = jest.fn();
  render(<RestorePopup academyId="samplehs" onClose={onClose} />);
  await upload("users.json", '[{"userId":"a"},{"userId":"b"}]');
  confirm.mockReturnValueOnce(false);
  const button = screen.getByRole("button", { name: "+ 복구" });
  await act(async () => void fireEvent.click(button));
  expect(confirm.mock.calls[0][0]).toContain("「사용자」 데이터를 모두 이 파일의 2개로");
  expect(mockRestore).not.toHaveBeenCalled();

  mockRestore.mockResolvedValue({ withoutPassword: 1 });
  await act(async () => void fireEvent.click(button));
  expect(mockRestore).toHaveBeenCalledWith({ params: { academyId: "samplehs" }, data: { model: "users", documents: [{ userId: "a" }, { userId: "b" }] } });
  await waitFor(() => expect(onClose).toHaveBeenCalled());
  expect(alert.mock.calls[0][0]).toContain("계정 1개는 비밀번호 없이");
});

test("백업 안의 파일은 서버의 것으로 바로 복구하고, 크기를 읽기 쉽게 보인다", async () => {
  const files = [
    { title: "users.json", key: "k1", size: 15 * 1024 * 1024 },
    { title: "log.txt", key: "k2", size: 900 },
  ];
  render(<BackupFilesPopup academyId="samplehs" title="2026-12-29_10:00:00.000" files={files} onClose={jest.fn()} onDriveStarted={jest.fn()} />);
  expect(screen.getByText("15MB")).toBeInTheDocument();
  const row = (name: string) => within(screen.getByText(name).closest("tr") as HTMLElement);
  expect(row("log.txt").queryByText("복구")).toBeNull();
  await act(async () => void fireEvent.click(row("users.json").getByText("복구")));
  expect(mockRestore).toHaveBeenCalledWith({ params: { academyId: "samplehs" }, data: { model: "users", title: "2026-12-29_10:00:00.000" } });
});
