import { act } from "react";
import { createRoot, Root } from "react-dom/client";
import AlterSettings from "./AlterSettings";

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root;
let container: HTMLDivElement;
const onSelect = jest.fn();

const mount = async (active: "memory" | "mcp") => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => {
    root.render(
      <AlterSettings active={active} onSelect={onSelect}>
        <p>칸 내용</p>
      </AlterSettings>,
    );
  });
};

const tabs = () =>
  Array.from(container.querySelectorAll<HTMLButtonElement>('[role="tab"]'));

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  jest.clearAllMocks();
});

it("다섯 칸을 정해진 순서로 보여 주고 고른 칸만 선택 상태다", async () => {
  await mount("memory");
  expect(tabs().map((tab) => tab.textContent)).toEqual([
    "기억",
    "스킬",
    "예약 실행",
    "구글 연결",
    "AI 앱 연결",
  ]);
  expect(
    tabs().filter((tab) => tab.getAttribute("aria-selected") === "true"),
  ).toHaveLength(1);
  expect(tabs()[0].tabIndex).toBe(0);
  expect(tabs()[1].tabIndex).toBe(-1);
  expect(container.querySelector('[role="tabpanel"]')?.textContent).toBe(
    "칸 내용",
  );
});

it("칸을 누르면 그 칸을 고른다", async () => {
  await mount("memory");
  await act(async () => {
    tabs()[2].click();
  });
  expect(onSelect).toHaveBeenCalledWith("routine");
});

it("화살표 키로 칸을 옮기고 끝에서 처음으로 돌아간다", async () => {
  await mount("mcp");
  const list = container.querySelector('[role="tablist"]')!;
  await act(async () => {
    list.dispatchEvent(
      new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }),
    );
  });
  expect(onSelect).toHaveBeenLastCalledWith("memory");
  await act(async () => {
    list.dispatchEvent(
      new KeyboardEvent("keydown", { key: "ArrowLeft", bubbles: true }),
    );
  });
  expect(onSelect).toHaveBeenLastCalledWith("connections");
});
