import { ReactElement, act } from "react";
import { createRoot, Root } from "react-dom/client";
import { MemoryRouter } from "react-router-dom";
import StylePreview from "./StylePreview";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

const mount = (ui: ReactElement) => {
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root: Root = createRoot(container);
  act(() => {
    root.render(ui);
  });
  return {
    container,
    unmount() {
      act(() => {
        root.unmount();
      });
      container.remove();
    },
  };
};

const renderPage = () =>
  mount(
    <MemoryRouter initialEntries={["/style"]}>
      <StylePreview />
    </MemoryRouter>
  );

const click = (element: Element) => {
  act(() => {
    element.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  });
};

describe("StylePreview", () => {
  let view: ReturnType<typeof mount>;

  afterEach(() => {
    view?.unmount();
  });

  test("활동 장면에 할 일과 끝난 활동을 함께 보여 준다", () => {
    view = renderPage();
    expect(view.container.textContent).toContain("할 일");
    expect(view.container.textContent).toContain("현장학습 동의서");
    expect(view.container.textContent).toContain("독서 기록 · 제출 완료");
  });

  test("동의서를 열면 양식 장면으로 바뀐다", () => {
    view = renderPage();
    const openForm = Array.from(view.container.querySelectorAll("button")).find(
      (button) => button.textContent?.includes("현장학습 동의서")
    );
    expect(openForm).toBeTruthy();
    click(openForm as HTMLButtonElement);
    expect(view.container.querySelector("#guardian-phone")).toBeTruthy();
  });

  test("참여 여부를 고르면 그 선택만 눌린 상태가 된다", () => {
    view = renderPage();
    click(
      Array.from(view.container.querySelectorAll("button")).find((button) =>
        button.textContent?.includes("양식")
      ) as HTMLButtonElement
    );
    const attend = Array.from(view.container.querySelectorAll("button")).find(
      (button) => button.textContent === "참석"
    ) as HTMLButtonElement;
    const skip = Array.from(view.container.querySelectorAll("button")).find(
      (button) => button.textContent === "불참"
    ) as HTMLButtonElement;
    click(attend);
    expect(attend.getAttribute("aria-pressed")).toBe("true");
    expect(skip.getAttribute("aria-pressed")).toBe("false");
  });
});
