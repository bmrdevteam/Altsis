import { act } from "react";
import { createRoot, Root } from "react-dom/client";
import AlterStarIcon from "./AlterStarIcon";
import style from "./Alter.module.scss";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

let container: HTMLDivElement;
let root: Root;
const originalMatchMedia = window.matchMedia;

const mockReducedMotion = (reduce: boolean) => {
  window.matchMedia = jest.fn().mockImplementation((query: string) => ({
    matches: reduce && query.includes("prefers-reduced-motion"),
    media: query,
    addEventListener: jest.fn(),
    removeEventListener: jest.fn(),
  })) as unknown as typeof window.matchMedia;
};

const mountSvg = (ui: JSX.Element) => {
  // eslint-disable-next-line testing-library/no-unnecessary-act -- react-dom/client root.render (Testing Library 아님)
  act(() => root.render(ui));
  return container.querySelector("svg") as SVGSVGElement;
};

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  mockReducedMotion(false);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  window.matchMedia = originalMatchMedia;
});

describe("AlterStarIcon", () => {
  it("working → iconStarWorking", () => {
    const svg = mountSvg(<AlterStarIcon state="working" />);
    expect(svg.classList.contains(style.iconStarWorking)).toBe(true);
    expect(svg.getAttribute("aria-hidden")).toBe("true");
  });

  it("answer → iconStarAnswer", () => {
    const svg = mountSvg(<AlterStarIcon state="answer" />);
    expect(svg.classList.contains(style.iconStarAnswer)).toBe(true);
    expect(svg.classList.contains(style.iconStarWorking)).toBe(false);
  });

  it("idle 에는 상태 클래스가 없다", () => {
    const svg = mountSvg(<AlterStarIcon state="idle" />);
    expect(svg.classList.contains(style.iconStarWorking)).toBe(false);
    expect(svg.classList.contains(style.iconStarAnswer)).toBe(false);
  });

  it("호환용 working prop", () => {
    const svg = mountSvg(<AlterStarIcon working />);
    expect(svg.classList.contains(style.iconStarWorking)).toBe(true);
  });

  it("평소에는 그라데이션 <animate>가 있다", () => {
    const svg = mountSvg(<AlterStarIcon />);
    expect(svg.querySelectorAll("animate").length).toBeGreaterThan(0);
  });

  it("동작 줄이기면 <animate>가 없다", () => {
    mockReducedMotion(true);
    const svg = mountSvg(<AlterStarIcon state="working" />);
    expect(svg.querySelectorAll("animate")).toHaveLength(0);
  });

  it("matchMedia가 없는 환경에서도 렌더된다", () => {
    (window as { matchMedia?: unknown }).matchMedia = undefined;
    const svg = mountSvg(<AlterStarIcon />);
    expect(svg).not.toBeNull();
  });
});
