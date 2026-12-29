import { act, useRef } from "react";
import { createRoot, type Root } from "react-dom/client";
import { useNearViewport } from "./useNearViewport";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

type Callback = (entries: Array<{ isIntersecting: boolean }>) => void;

const observers: Array<{ callback: Callback; options?: IntersectionObserverInit; disconnected: boolean }> =
  [];

class FakeObserver {
  record: (typeof observers)[number];

  constructor(callback: Callback, options?: IntersectionObserverInit) {
    this.record = { callback, options, disconnected: false };
    observers.push(this.record);
  }

  observe() {}

  disconnect() {
    this.record.disconnected = true;
  }
}

const Probe = () => {
  const ref = useRef<HTMLDivElement>(null);
  const near = useNearViewport(ref);
  return <div ref={ref} data-near={String(near)} />;
};

let root: Root;
let container: HTMLDivElement;

const render = () => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  // root.render는 React의 것이라 Testing Library 규칙(no-unnecessary-act)이 잘못 잡는다.
  // eslint-disable-next-line testing-library/no-unnecessary-act
  act(() => {
    root.render(<Probe />);
  });
};

const near = () => container.querySelector("div")!.getAttribute("data-near");

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  observers.length = 0;
  delete (window as { IntersectionObserver?: unknown }).IntersectionObserver;
});

describe("useNearViewport", () => {
  test("화면 근처에 들어오기 전에는 false, 들어오면 true가 되고 관찰을 멈춘다", () => {
    (window as { IntersectionObserver?: unknown }).IntersectionObserver = FakeObserver;
    render();
    expect(near()).toBe("false");
    expect(observers[0].options?.rootMargin).toBe("300px 0px");

    act(() => observers[0].callback([{ isIntersecting: false }]));
    expect(near()).toBe("false");

    act(() => observers[0].callback([{ isIntersecting: true }]));
    expect(near()).toBe("true");
    expect(observers[0].disconnected).toBe(true);
  });

  test("IntersectionObserver가 없으면 바로 true다", () => {
    render();
    expect(near()).toBe("true");
  });
});
