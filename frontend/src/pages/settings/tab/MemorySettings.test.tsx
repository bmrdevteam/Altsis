import { act } from "react";
import { createRoot, Root } from "react-dom/client";
import MemorySettings from "./MemorySettings";
import { notifyAlterRefresh } from "layout/navbar/alterUi/alterRefresh";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const mockDb = { R: jest.fn(), C: jest.fn(), U: jest.fn(), D: jest.fn() };

jest.mock("hooks/useDatabase", () => () => mockDb);
jest.mock("contexts/authContext", () => ({
  useAuth: () => ({ currentRegistration: { role: "teacher" } }),
}));

let root: Root;
let container: HTMLDivElement;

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
    root.render(<MemorySettings />);
  });
  await flush();
};

const button = (name: string) =>
  Array.from(container.querySelectorAll("button")).find((el) => el.textContent === name)!;

const typeContent = async (value: string) => {
  const area = container.querySelector("textarea")!;
  const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!;
  await act(async () => {
    setter.call(area, value);
    area.dispatchEvent(new Event("input", { bubbles: true }));
  });
};

const click = async (name: string) => {
  await act(async () => {
    button(name).click();
  });
  await flush();
};

beforeEach(() => {
  mockDb.R.mockResolvedValue({
    memories: [{ _id: "m1", kind: "preference", content: "답은 표로", source: "confirmed" }],
    limits: { perUser: 50 },
  });
  mockDb.C.mockResolvedValue({});
  mockDb.D.mockResolvedValue({});
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

it("저장된 기억을 보여 주고, 새 기억은 내용과 종류만 보낸다", async () => {
  await mount();
  expect(container.textContent).toContain("답은 표로");
  const item = container.querySelector('[aria-label="저장된 기억"] li');
  expect(item?.textContent).toContain("선호");
  expect(item?.textContent).toContain("대화에서 확인");
  // 예시 글은 고른 종류의 것이다(처음은 맥락)
  expect(container.querySelector("textarea")?.placeholder).toBe("2학년 국어를 맡고 있어");
  await typeContent("2학년 국어 담당");
  await click("저장");
  expect(mockDb.C).toHaveBeenCalledWith({
    location: "ai/alter/memories",
    data: { content: "2학년 국어 담당", kind: "context" },
  });
});

it("서버가 거절한 이유를 그대로 알려 준다", async () => {
  mockDb.C.mockRejectedValue({
    response: { data: { message: "학생 이름이 든 내용은 기억으로 저장하지 않습니다." } },
  });
  await mount();
  await typeContent("학생 메모");
  await click("저장");
  expect(container.querySelector("[role=alert]")?.textContent).toContain("학생 이름이 든 내용");
});

it("저장은 됐는데 목록을 못 읽으면 저장 실패라고 하지 않는다", async () => {
  await mount();
  mockDb.R.mockRejectedValueOnce(new Error("network"));
  await typeContent("2학년 국어 담당");
  await click("저장");
  expect(mockDb.C).toHaveBeenCalledTimes(1);
  expect(container.querySelector("[role=status]")?.textContent).toBe("기억을 저장했습니다.");
  expect(container.querySelector("[role=alert]")?.textContent).toContain("목록을 새로 불러오지 못했습니다");
});

it("모두 지우기는 확인한 뒤에만 보낸다", async () => {
  const confirm = jest.spyOn(window, "confirm");
  await mount();
  confirm.mockReturnValueOnce(false);
  await click("모두 지우기");
  expect(mockDb.D).not.toHaveBeenCalled();
  confirm.mockReturnValueOnce(true);
  await click("모두 지우기");
  expect(mockDb.D).toHaveBeenCalledWith({ location: "ai/alter/memories" });
  confirm.mockRestore();
});

it("Alter 확인 카드로 기억을 저장하면 열린 목록을 다시 읽는다(#878)", async () => {
  await mount();
  const before = mockDb.R.mock.calls.length;
  mockDb.R.mockResolvedValue({
    memories: [
      { _id: "m1", kind: "preference", content: "답은 표로", source: "confirmed" },
      { _id: "m2", kind: "context", content: "2학년 담임", source: "confirmed" },
    ],
    limits: { perUser: 50 },
  });
  await act(async () => {
    notifyAlterRefresh("memory");
  });
  await flush();
  expect(mockDb.R.mock.calls.length).toBeGreaterThan(before);
  expect(container.textContent).toContain("2학년 담임");
});

it("목록을 읽지 못하면 0개라고 하지 않고, 다시 시도로 불러온다(#2636)", async () => {
  mockDb.R.mockRejectedValueOnce(new Error("down"));
  await mount();
  expect(container.querySelector('[role="alert"]')).toBeTruthy();
  expect(container.textContent).toContain("-/50");
  expect(container.textContent).not.toMatch(/0\/50(?!0)/);
  await click("다시 시도");
  expect(container.textContent).toContain("1/50");
  expect(container.querySelector('[role="alert"]')).toBeNull();
});
