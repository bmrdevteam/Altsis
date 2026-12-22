import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { useEditorFullscreen } from "./useEditorFullscreen";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

let api: ReturnType<typeof useEditorFullscreen>;

const Probe = () => {
  api = useEditorFullscreen();
  return null;
};

describe("useEditorFullscreen", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
    act(() => root.render(<Probe />));
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    document.body.style.overflow = "";
  });

  const press = (key: string, prevented = false) =>
    act(() => {
      const event = new KeyboardEvent("keydown", { key, cancelable: true });
      if (prevented) event.preventDefault();
      document.dispatchEvent(event);
    });

  test("켜면 뒤 화면 스크롤을 막고, 끄면 되돌린다", () => {
    document.body.style.overflow = "scroll";
    act(() => api.toggleFullscreen());
    expect(api.fullscreen).toBe(true);
    expect(document.body.style.overflow).toBe("hidden");
    act(() => api.toggleFullscreen());
    expect(api.fullscreen).toBe(false);
    expect(document.body.style.overflow).toBe("scroll");
  });

  test("Esc로 나간다", () => {
    act(() => api.toggleFullscreen());
    press("Escape");
    expect(api.fullscreen).toBe(false);
  });

  test("다른 곳이 먼저 쓴 Esc로는 나가지 않는다", () => {
    act(() => api.toggleFullscreen());
    press("Escape", true);
    expect(api.fullscreen).toBe(true);
  });

  test("펼친 채 사라져도 스크롤 막기를 남기지 않는다", () => {
    act(() => api.toggleFullscreen());
    act(() => root.unmount());
    expect(document.body.style.overflow).toBe("");
    root = createRoot(container);
    act(() => root.render(<Probe />));
  });
});
