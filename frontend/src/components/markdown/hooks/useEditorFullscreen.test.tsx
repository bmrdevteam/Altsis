import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import {
  FULLSCREEN_BODY_ATTR,
  FULLSCREEN_ROOT_ATTR,
  useEditorFullscreen,
} from "./useEditorFullscreen";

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

  test("펼친 동안 body에 표시를 붙이고, 끄면 뗀다", () => {
    act(() => api.toggleFullscreen());
    expect(document.body.hasAttribute(FULLSCREEN_BODY_ATTR)).toBe(true);
    act(() => api.toggleFullscreen());
    expect(document.body.hasAttribute(FULLSCREEN_BODY_ATTR)).toBe(false);
  });

  const pressOn = (target: Element) =>
    act(() => {
      target.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Escape", bubbles: true })
      );
    });

  test("편집기 위에 뜬 다른 창에서 누른 Esc로는 나가지 않는다", () => {
    const palette = document.createElement("input");
    document.body.appendChild(palette);
    act(() => api.toggleFullscreen());
    pressOn(palette);
    expect(api.fullscreen).toBe(true);
    palette.remove();
  });

  test("편집기 안에서 누른 Esc로는 나간다", () => {
    const editorRoot = document.createElement("div");
    editorRoot.setAttribute(FULLSCREEN_ROOT_ATTR, "");
    const inner = document.createElement("textarea");
    editorRoot.appendChild(inner);
    document.body.appendChild(editorRoot);
    act(() => api.toggleFullscreen());
    pressOn(inner);
    expect(api.fullscreen).toBe(false);
    editorRoot.remove();
  });
});
