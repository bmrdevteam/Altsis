import { act } from "react";
import { createRoot } from "react-dom/client";
import ModeChip from "./ModeChip";

const LABEL: Record<string, string> = { chat: "챗봇", agent: "에이전트" };

const mount = (props: Partial<Parameters<typeof ModeChip>[0]> = {}) => {
  const host = document.createElement("div");
  document.body.appendChild(host);
  const picked: string[] = [];
  // eslint-disable-next-line testing-library/no-unnecessary-act -- react-dom/client root.render (Testing Library 아님)
  act(() => {
    createRoot(host).render(
      <ModeChip modes={["chat", "agent"]} mode="chat" pressed label={(m) => LABEL[m]} chipClass={() => "chip"} onPick={(m) => picked.push(m)} {...props} />
    );
  });
  return { host, picked };
};

const buttons = (host: HTMLElement) => Array.from(host.querySelectorAll("button"));

describe("대화 모드 칩 하나(시안 「챗봇 ▾」)", () => {
  it("모드는 칩 하나로 보이고, 누르면 챗봇·에이전트 목록이 열린다", () => {
    const { host, picked } = mount();
    expect(buttons(host).map((b) => b.textContent)).toEqual(["챗봇 ▾"]);
    act(() => buttons(host)[0].click());
    expect(buttons(host).map((b) => b.textContent)).toEqual(["챗봇 ▾", "챗봇", "에이전트"]);
    act(() => buttons(host)[2].click());
    expect(picked).toEqual(["agent"]);
    expect(buttons(host)).toHaveLength(1);
  });

  it("화면 스킬 칩이 켜지면 눌리지 않은 꼴, 학생은 에이전트 하나", () => {
    expect(mount({ pressed: false, mode: "form-response-draft" as never }).host.querySelector("button")!.getAttribute("aria-pressed")).toBe("false");
    const student = mount({ modes: ["agent"], mode: "agent" });
    expect(buttons(student.host).map((b) => b.textContent)).toEqual(["에이전트"]);
  });

  it("열린 목록은 Esc나 바깥 누르기로 닫힌다(#2378)", () => {
    const { host } = mount();
    act(() => buttons(host)[0].click());
    expect(buttons(host)).toHaveLength(3);
    act(() => {
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    });
    expect(buttons(host)).toHaveLength(1);
    expect(document.activeElement).toBe(buttons(host)[0]);
    act(() => buttons(host)[0].click());
    act(() => {
      document.body.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
    });
    expect(buttons(host)).toHaveLength(1);
    act(() => buttons(host)[0].click());
    act(() => {
      buttons(host)[1].dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
    });
    expect(buttons(host)).toHaveLength(3);
  });
});
