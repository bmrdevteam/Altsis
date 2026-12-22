import { fireEvent, render } from "@testing-library/react";
import ChatPanelShell from "./ChatPanelShell";
import style from "./chatUi.module.scss";

describe("ChatPanelShell 바깥 누름", () => {
  it("바깥을 누르면 닫기를 부른다", () => {
    const onClose = jest.fn();
    const { container } = render(
      <ChatPanelShell onOverlayClick={onClose}>
        <span>본문</span>
      </ChatPanelShell>
    );
    fireEvent.click(container.querySelector(`.${style.overlay}`)!);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("창 안을 눌러서는 닫히지 않는다", () => {
    const onClose = jest.fn();
    const { getByText } = render(
      <ChatPanelShell onOverlayClick={onClose}>
        <span>본문</span>
      </ChatPanelShell>
    );
    fireEvent.click(getByText("본문"));
    expect(onClose).not.toHaveBeenCalled();
  });

  it("바깥 누름 받이에 층을 올리는 클래스를 더할 수 있다(Alter)", () => {
    const { container } = render(
      <ChatPanelShell onOverlayClick={() => {}} overlayClassName="raised">
        <span>본문</span>
      </ChatPanelShell>
    );
    const overlay = container.querySelector(`.${style.overlay}`)!;
    expect(overlay.classList.contains("raised")).toBe(true);
  });
});
