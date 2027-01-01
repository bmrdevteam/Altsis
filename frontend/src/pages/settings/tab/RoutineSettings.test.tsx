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
    currentSchool: {
      school: "school1",
      academyFeatures: {
        alterSchedulesEnabled: true,
        alterEventTriggersEnabled: true,
      },
    },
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

const eventRow = {
  _id: "r2",
  title: "제출 알림",
  prompt: "새 제출을 정리해 줘",
  schedule: {},
  enabled: true,
  trigger: "event",
  event: {
    types: ["form_submitted", "dm_received"],
    debounceMs: 15 * 60 * 1000,
    dmOptIn: true,
    filters: {
      boardIds: ["b1"],
      formIds: ["f1", "f-gone"],
      senderUserIds: ["u1"],
      calendarScope: "",
    },
  },
  runs: [
    {
      status: "ok",
      toolNames: ["get_my_todos"],
      toolLabels: ["내 할 일"],
      eventCount: 2,
    },
  ],
};

/** 주소마다 다른 응답을 주는 가짜 서버 */
const serve = (schedules: unknown[]) =>
  mockDb.R.mockImplementation(async ({ location }: { location: string }) => {
    if (location.startsWith("ai/alter/schedules")) return { schedules };
    if (location.startsWith("boards?")) {
      return {
        boards: [
          { _id: "b1", name: "교무실" },
          { _id: "b2", name: "3학년" },
        ],
      };
    }
    if (location.startsWith("alt-forms?board=b1")) {
      return {
        forms: [
          { _id: "f1", title: "출석부" },
          { _id: "f3", title: "상담 기록" },
        ],
      };
    }
    if (location.startsWith("alt-forms?board=b2")) {
      return { forms: [{ _id: "f4", title: "현장 체험" }] };
    }
    if (location.startsWith("chats/users")) {
      return { users: [{ _id: "u1", userId: "s1", userName: "김학생" }] };
    }
    throw new Error(`unexpected ${location}`);
  });

const locations = () =>
  mockDb.R.mock.calls.map(([arg]: [{ location: string }]) => arg.location);

const checkbox = (label: string) =>
  Array.from(container.querySelectorAll("label"))
    .find((el) => el.textContent?.trim() === label)
    ?.querySelector("input") as HTMLInputElement | undefined;

const check = async (label: string) => {
  await act(async () => {
    checkbox(label)!.click();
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
  jest.spyOn(window, "confirm").mockReturnValue(true);
  mockDb.R.mockReset();
  mockDb.R.mockResolvedValue({ schedules: [row] });
  mockDb.C.mockResolvedValue({ schedule: row });
  mockDb.U.mockResolvedValue({ schedule: row });
  mockDb.D.mockResolvedValue({ deleted: true });
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  jest.useRealTimers();
  jest.restoreAllMocks();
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

it("삭제는 어느 예약인지 묻고, 취소하면 지우지 않는다", async () => {
  (window.confirm as jest.Mock).mockReturnValue(false);
  await mount();
  await click("삭제");
  expect(window.confirm).toHaveBeenCalledWith(
    "'월요일 할 일' 예약을 지울까요?",
  );
  expect(mockDb.D).not.toHaveBeenCalled();
});

it("다른 동작이 실패하면 앞의 성공 문구를 지운다", async () => {
  await mount();
  await click("지금 실행");
  expect(container.textContent).toContain("지금 실행했습니다.");
  mockDb.U.mockRejectedValue({
    response: { data: { message: "학기 값이 올바르지 않습니다." } },
  });
  await click("끄기");
  expect(container.textContent).toContain("학기 값이 올바르지 않습니다.");
  expect(container.textContent).not.toContain("지금 실행했습니다.");
});

it("실행 기록은 도구 id 대신 도구 이름을, 조건은 한 줄로 보여 준다", async () => {
  serve([eventRow]);
  await mount();
  expect(container.textContent).toContain("내 할 일");
  expect(container.textContent).not.toContain("get_my_todos");
  expect(container.textContent).toContain(
    "조건: 보드 1개, 양식 2개, 보낸 사람 1명",
  );
});

it("이벤트 예약의 보드·양식 목록을 학교와 보드를 붙여 읽는다", async () => {
  jest.useFakeTimers();
  serve([eventRow]);
  await mount();
  await click("수정");
  await act(async () => {
    jest.advanceTimersByTime(400);
  });
  await flush();
  expect(locations()).toEqual(
    expect.arrayContaining([
      "boards?school=school1&season=season%201&",
      "alt-forms?board=b1&",
      "chats/users?q=&seasonId=season%201&",
    ]),
  );
  expect(checkbox("교무실")?.checked).toBe(true);
  expect(checkbox("3학년")?.checked).toBe(false);
  expect(checkbox("출석부")?.checked).toBe(true);
  expect(checkbox("상담 기록")?.checked).toBe(false);
  expect(checkbox("김학생")?.checked).toBe(true);
  // 목록에 없는 양식이 조건에 남아 있으면 알리고, 뺄 수 있다.
  expect(container.textContent).toContain(
    "목록에 보이지 않는 양식 1개가 조건에 남아 있습니다.",
  );
  await click("양식 조건에서 빼기");
  expect(container.textContent).not.toContain("목록에 보이지 않는 양식");

  await click("저장");
  expect(mockDb.U).toHaveBeenCalledWith({
    location: "ai/alter/schedules/r2",
    data: expect.objectContaining({
      trigger: "event",
      event: expect.objectContaining({
        filters: {
          boardIds: ["b1"],
          formIds: ["f1"],
          senderUserIds: ["u1"],
          calendarScope: "",
        },
      }),
    }),
  });
});

it("보드를 빼면 그 보드의 양식 선택도 함께 뺀다", async () => {
  serve([eventRow]);
  await mount();
  await click("수정");
  await click("양식 조건에서 빼기");
  await check("교무실");
  expect(checkbox("출석부")).toBeUndefined();
  await click("저장");
  expect(mockDb.U).toHaveBeenCalledWith({
    location: "ai/alter/schedules/r2",
    data: expect.objectContaining({
      event: expect.objectContaining({
        filters: expect.objectContaining({ boardIds: [], formIds: [] }),
      }),
    }),
  });
});

it("이름이나 지시가 비어 있으면 「저장」을 누를 수 없다", async () => {
  await mount();
  const save = () => Array.from(container.querySelectorAll("button")).find((el) => el.textContent?.trim() === "저장")!;
  expect(save().disabled).toBe(true);
  await click("수정");
  expect(save().disabled).toBe(false);
});
