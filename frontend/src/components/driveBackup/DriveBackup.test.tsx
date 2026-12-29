import { act, fireEvent, render, screen } from "@testing-library/react";
import { DriveBackupDetail, DriveBackupStatus } from "./DriveBackup";
import { TDriveBackupJob, useDriveBackupJob } from "./useDriveBackup";

const mockR = jest.fn();
const mockC = jest.fn();
jest.mock("hooks/useDatabase", () => ({ __esModule: true, default: () => ({ R: mockR, C: mockC }) }));
jest.mock("hooks/useAPIv2", () => ({ __esModule: true, ALERT_ERROR: jest.fn() }));

const TITLE = "2026-12-27_10:00:00.000";
const job = (over: Partial<TDriveBackupJob>): TDriveBackupJob => ({ kind: "backup", title: TITLE, state: "running", done: 0, total: 0, ...over });

const Screen = () => {
  const { job: now, refresh } = useDriveBackupJob("samplehs");
  return (
    <>
      <DriveBackupStatus job={now} />
      <button onClick={refresh}>새로</button>
    </>
  );
};

beforeEach(() => {
  mockR.mockReset();
  mockC.mockReset().mockResolvedValue({});
  jest.useFakeTimers();
});
afterEach(() => jest.useRealTimers());

const step = (ms = 0) => act(async () => void jest.advanceTimersByTime(ms));

test("도는 동안 진행을 다시 묻고, 끝나면 멈춘다. 한 번 끊겨도 이어 묻는다", async () => {
  mockR
    .mockResolvedValueOnce({ job: job({ done: 120, total: 340 }) })
    .mockRejectedValueOnce(new Error("offline"))
    .mockResolvedValueOnce({ job: job({ state: "done", result: { files: 340, bytes: 2048, missing: 2 } }) });
  render(<Screen />);
  await step();
  expect(screen.getByText("120 / 340")).toBeInTheDocument();
  await step(3000);
  await step(3000);
  expect(screen.getByRole("status")).toHaveTextContent("드라이브 파일 340개를 담았습니다. (2KB)");
  expect(screen.getByText("저장소에 내용이 없어 담지 못한 파일 2개")).toBeInTheDocument();
  await step(10000);
  expect(mockR).toHaveBeenCalledTimes(3);
});

test("한 적이 없으면 아무것도 그리지 않는다", () => {
  const { container } = render(<DriveBackupStatus job={null} />);
  expect(container).toBeEmptyDOMElement();
});

test("실패하면 까닭을, 서버가 끊겼으면 다시 하는 법을 알린다", () => {
  const { rerender } = render(<DriveBackupStatus job={job({ kind: "restore", state: "failed", code: "STORAGE_LIMIT" })} />);
  expect(screen.getByRole("status")).toHaveTextContent("SHIFT 한도에 도달했습니다.");
  rerender(<DriveBackupStatus job={job({ kind: "restore", state: "stopped" })} />);
  expect(screen.getByRole("status")).toHaveTextContent("다시 복구하면 남은 것만 이어서 합니다.");
});

test("자료가 든 백업에서만 복구 버튼을 보이고, 확인한 뒤에 시작한다", async () => {
  mockR.mockResolvedValue({ job: null, backup: { files: 3, bytes: 1024 } });
  const onStarted = jest.fn();
  const confirm = jest.spyOn(window, "confirm").mockReturnValueOnce(false).mockReturnValueOnce(true);
  render(<DriveBackupDetail academyId="samplehs" title={TITLE} onStarted={onStarted} />);
  await step();
  const button = screen.getByRole("button", { name: "사라진 파일 복구" });
  fireEvent.click(button);
  expect(mockC).not.toHaveBeenCalled();
  fireEvent.click(button);
  await step();
  expect(mockC).toHaveBeenCalledWith({ location: "academies/samplehs/backup/files/restore", data: { title: TITLE } });
  expect(onStarted).toHaveBeenCalled();
  confirm.mockRestore();
});

test("자료가 없는 백업이면 그리지 않는다", async () => {
  mockR.mockResolvedValue({ job: null, backup: null });
  const { container } = render(<DriveBackupDetail academyId="samplehs" title={TITLE} onStarted={jest.fn()} />);
  await step();
  expect(container).toBeEmptyDOMElement();
});
