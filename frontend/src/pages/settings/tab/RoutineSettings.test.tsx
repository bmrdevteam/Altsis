import { act } from "react";
import { createRoot, Root } from "react-dom/client";
import RoutineSettings from "./RoutineSettings";

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

const mockDb = { R: jest.fn(), C: jest.fn(), U: jest.fn(), D: jest.fn() };

jest.mock("hooks/useDatabase", () => () => mockDb);
jest.mock("contexts/authContext", () => ({
  useAuth: () => ({
    currentSeason: { _id: "season 1" },
    currentRegistration: { role: "teacher" },
    currentSchool: { academyFeatures: { alterSchedulesEnabled: true } },
  }),
}));

let root: Root;
let container: HTMLDivElement;

const row = {
  _id: "r1",
  title: "월요일 할 일",
  prompt: "이번 주 할 일을 정리해 줘",
  schedule: { kind: "weekly", time: "08:00", weekdays: [1] },
  enabled: true,
  trigger: "time",
};

const flush = async () => {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
};

const mount = async () => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => {
    root.render(<RoutineSettings />);
  });
  await flush();
};

const click = async (name: string) => {
  const target = Array.from(container.querySelectorAll("button")).find(
    (el) => el.textContent?.trim() === name,
  )!;
  await act(async () => {
    target.click();
  });
  await flush();
};

beforeEach(() => {
  jest.clearAllMocks();
  mockDb.R.mockResolvedValue({ schedules: [row] });
  mockDb.C.mockResolvedValue({ schedule: row });
  mockDb.U.mockResolvedValue({ schedule: row });
  mockDb.D.mockResolvedValue({ deleted: true });
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

it("목록은 학기를 붙여 읽는다", async () => {
  await mount();
  expect(mockDb.R).toHaveBeenCalledWith({
    location: "ai/alter/schedules?season=season%201&",
  });
  expect(container.textContent).toContain("월요일 할 일");
});

it("끄기, 지금 실행, 삭제는 그 예약의 주소로 보낸다", async () => {
  await mount();
  await click("끄기");
  expect(mockDb.U).toHaveBeenCalledWith({
    location: "ai/alter/schedules/r1",
    data: { enabled: false },
  });
  await click("지금 실행");
  expect(mockDb.C).toHaveBeenCalledWith({
    location: "ai/alter/schedules/r1/run",
    data: { season: "season 1" },
  });
  await click("삭제");
  expect(mockDb.D).toHaveBeenCalledWith({ location: "ai/alter/schedules/r1" });
});

it("서버가 거절한 이유를 그대로 알려 준다", async () => {
  mockDb.C.mockRejectedValue({
    response: { data: { message: "예약 실행이 꺼져 있습니다." } },
  });
  await mount();
  await click("지금 실행");
  expect(container.textContent).toContain("예약 실행이 꺼져 있습니다.");
});
