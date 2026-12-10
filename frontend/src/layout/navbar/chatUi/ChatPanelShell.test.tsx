import { ReactElement, act } from "react";
import { createRoot, Root } from "react-dom/client";
import ChatPanelShell, { chatAssistantScopeClass } from "./ChatPanelShell";
import style from "./chatUi.module.scss";

// React 18 warns unless the test runtime opts into act().
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

let container: HTMLDivElement;
let root: Root;

const render = (ui: ReactElement) => {
  act(() => {
    root.render(ui);
  });
  // 오버레이를 끄면 패널 div가 유일한 자식이다
  return container.firstElementChild as HTMLElement;
};

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => {
    root.unmount();
  });
  container.remove();
});

describe("ChatPanelShell tone", () => {
  it("exports a non-empty assistant scope class", () => {
    expect(chatAssistantScopeClass).toBeTruthy();
  });

  it("does not add the assistant scope class by default (navbar chat)", () => {
    const panel = render(
      <ChatPanelShell showOverlay={false}>
        <span>body</span>
      </ChatPanelShell>
    );
    expect(panel.classList.contains(chatAssistantScopeClass)).toBe(false);
    expect(panel.textContent).toBe("body");
  });

  it("adds the assistant scope class for tone=assistant", () => {
    const panel = render(
      <ChatPanelShell showOverlay={false} tone="assistant">
        <span>body</span>
      </ChatPanelShell>
    );
    expect(panel.classList.contains(chatAssistantScopeClass)).toBe(true);
  });

  it("keeps the expanded class together with the assistant tone", () => {
    const panel = render(
      <ChatPanelShell showOverlay={false} variant="expanded" tone="assistant">
        <span>body</span>
      </ChatPanelShell>
    );
    expect(panel.classList.contains(style.panel)).toBe(true);
    expect(panel.classList.contains(style.panelExpanded)).toBe(true);
    expect(panel.classList.contains(chatAssistantScopeClass)).toBe(true);
  });

  it("keeps a caller-provided className", () => {
    const panel = render(
      <ChatPanelShell showOverlay={false} tone="assistant" className="extra">
        <span>body</span>
      </ChatPanelShell>
    );
    expect(panel.classList.contains("extra")).toBe(true);
    expect(panel.classList.contains(chatAssistantScopeClass)).toBe(true);
  });
});
