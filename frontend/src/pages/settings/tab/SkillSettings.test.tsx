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

const button = (name: string) => Array.from(container.querySelectorAll("button")).find((el) => el.textContent?.trim() === name)!;
const write = (selector: string, text: string) =>
  act(() => {
    const box = container.querySelector(selector) as HTMLInputElement | HTMLTextAreaElement;
    Object.getOwnPropertyDescriptor(Object.getPrototypeOf(box), "value")!.set!.call(box, text);
    box.dispatchEvent(new Event("input", { bubbles: true }));
  });

it("이름이나 절차가 비어 있으면 「저장」을 누를 수 없다", async () => {
  await mount();
  expect(button("저장").disabled).toBe(true);
  write("input:not([type])", "주간 점검");
  expect(button("저장").disabled).toBe(true);
  write("textarea", "1. 할 일을 본다.");
  expect(button("저장").disabled).toBe(false);
});

it("지운 뒤 도구 없이 저장하면 앞의 성공 안내는 지우고 오류만 보인다", async () => {
  await mount();
  await click("지우기");
  expect(mockDb.D).toHaveBeenCalledWith({
    location: "ai/alter/skills/k1?season=season1",
  });
  expect(container.textContent).toContain("스킬을 지웠습니다.");
  write("input:not([type])", "주간 점검");
  write("textarea", "1. 할 일을 본다.");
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

it("숨은 지시 경고와 이전 판을 보이고, 판을 골라 되돌린다", async () => {
  mockDb.R.mockResolvedValue({
    skills: [
      {
        ...skill,
        warnings: [{ code: "hide", label: "사용자에게 숨기라는 말", excerpt: "알리지 마세요" }],
        versions: [
          {
            _id: "v1",
            name: "주간 점검",
            when: "",
            prompt: "1. 할 일을 본다.\n2. 옛 줄",
            tools: ["get_my_todos"],
            savedAt: null,
            savedByName: "가교사",
          },
        ],
      },
    ],
    tools: [{ name: "get_my_todos", label: "내 할 일" }],
    isStaff: false,
  });
  mockDb.C.mockResolvedValue({ skill });
  await mount();
  expect(container.textContent).toContain("사용자에게 숨기라는 말: 「알리지 마세요」");
  expect(container.textContent).toContain("이전 판 1개");
  expect(container.textContent).toContain("절차: 이 판에만 1줄, 지금만 0줄");
  await click("이 판으로 되돌리기");
  expect(window.confirm).toHaveBeenCalled();
  expect(mockDb.C).toHaveBeenCalledWith({
    location: "ai/alter/skills/k1/revert",
    data: { season: "season1", version: "v1" },
  });
  expect(container.textContent).toContain("이전 판으로 되돌렸습니다.");
});

it("저장한 스킬에 경고가 붙으면 저장 안내에 함께 알린다", async () => {
  mockDb.U.mockResolvedValue({
    skill: { ...skill, warnings: [{ code: "hide", label: "사용자에게 숨기라는 말", excerpt: "몰래" }] },
  });
  await mount();
  await click("고치기");
  await click("저장");
  expect(mockDb.U).toHaveBeenCalled();
  expect(container.textContent).toContain("스킬을 고쳤습니다. 숨은 지시로 보이는 말이 있어");
});

test("아래에서 「고치기」를 누르면 위의 고치는 칸으로 데려간다", async () => {
  const seen = jest.fn();
  Element.prototype.scrollIntoView = seen;
  await mount();
  await click("고치기");
  expect(seen).toHaveBeenCalled();
});
