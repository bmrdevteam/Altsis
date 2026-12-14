import { ReactElement, act } from "react";
import { createRoot, Root } from "react-dom/client";
import StepTimelineCard from "./StepTimelineCard";
import style from "../Alter.module.scss";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

let container: HTMLDivElement;
let root: Root;

const mount = (ui: ReactElement) => {
  // eslint-disable-next-line testing-library/no-unnecessary-act -- react-dom/client root.render (Testing Library 아님)
  act(() => {
    root.render(ui);
  });
};

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

describe("StepTimelineCard", () => {
  it("빈 배열이면 렌더하지 않는다", () => {
    mount(<StepTimelineCard steps={[]} />);
    expect(container.innerHTML).toBe("");
  });

  it("마지막 단계만 active, aria-live=polite, 머리에 단계 수", () => {
    mount(<StepTimelineCard steps={["불러오기", "분석", "작성"]} />);
    const card = container.querySelector("section")!;
    expect(card.dataset.tone).toBe("progress");
    expect(card.textContent).toContain("작업 중이에요 · 3단계");
    const list = card.querySelector("ol")!;
    expect(list.getAttribute("aria-live")).toBe("polite");
    const items = Array.from(list.querySelectorAll("li"));
    expect(items.map((li) => li.classList.contains(style.stepActive))).toEqual([
      false,
      false,
      true,
    ]);
    expect(items.map((li) => li.classList.contains(style.stepDone))).toEqual([
      true,
      true,
      false,
    ]);
  });
});
