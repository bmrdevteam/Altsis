import { act } from "react";
import { createRoot, Root } from "react-dom/client";
import SkillSettings from "./SkillSettings";

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

const mockDb = { R: jest.fn(), C: jest.fn(), U: jest.fn(), D: jest.fn() };

jest.mock("hooks/useDatabase", () => () => mockDb);
jest.mock("contexts/authContext", () => ({
  useAuth: () => ({
    currentUser: { auth: "member" },
    currentSeason: { _id: "season1" },
    currentRegistration: { role: "teacher" },
  }),
}));

let root: Root;
let container: HTMLDivElement;

const skill = {
  _id: "k1",
  visibility: "personal",
  name: "주간 점검",
  when: "금요일",
  prompt: "1. 할 일을 본다.",
  tools: ["get_my_todos"],
  ownerName: "교사",
  mine: true,
  canEdit: true,
  canPromote: false,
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
    root.render(<SkillSettings />);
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
  mockDb.R.mockResolvedValue({
    skills: [skill],
    tools: [{ name: "get_my_todos", label: "내 할 일" }],
    isStaff: false,
  });
  mockDb.D.mockResolvedValue({});
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  jest.restoreAllMocks();
});

it("지운 뒤 빈 칸으로 저장하면 앞의 성공 안내는 지우고 오류만 보인다", async () => {
  await mount();
  await click("지우기");
  expect(mockDb.D).toHaveBeenCalledWith({
    location: "ai/alter/skills/k1?season=season1",
  });
  expect(container.textContent).toContain("스킬을 지웠습니다.");
  await click("저장");
  expect(mockDb.C).not.toHaveBeenCalled();
  expect(container.querySelector('[role="alert"]')?.textContent).toBeTruthy();
  expect(container.textContent).not.toContain("스킬을 지웠습니다.");
});

it("서버가 거절한 이유(같은 이름 등)를 그대로 보인다", async () => {
  mockDb.D.mockRejectedValue({
    response: { data: { message: "스킬을 찾을 수 없습니다." } },
  });
  await mount();
  await click("지우기");
  expect(container.textContent).toContain("스킬을 찾을 수 없습니다.");
});
