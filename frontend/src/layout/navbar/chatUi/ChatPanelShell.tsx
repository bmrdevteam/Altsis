import { ReactNode } from "react";
import style from "./chatUi.module.scss";

/**
 * Alter 전용 스코프 클래스. 새 디자인 스타일(베타)에서 Alter에만 거는
 * 규칙(헤더·입력창·목록 행 등)이 이 클래스 아래에 있다.
 * 전체 화면처럼 ChatPanelShell을 거치지 않는 Alter 루트에도 붙인다.
 */
export const chatAssistantScopeClass = style.panelAssistant;

type Props = {
  children: ReactNode;
  onOverlayClick?: () => void;
  showOverlay?: boolean;
  variant?: "default" | "expanded" | "fullscreen";
  /** "assistant": Alter 패널. 상단 채팅은 기본값을 쓴다. */
  tone?: "default" | "assistant";
  className?: string;
  /** 바깥 누름 받이에 더할 클래스(층을 올릴 때) */
  overlayClassName?: string;
};

const ChatPanelShell = ({
  children,
  onOverlayClick,
  showOverlay = true,
  variant = "default",
  tone = "default",
  className,
  overlayClassName,
}: Props) => {
  const fullscreen = variant === "fullscreen";
  const expanded = variant === "expanded" || fullscreen;
  const panelClass = [
    style.panel,
    expanded ? style.panelExpanded : "",
    fullscreen ? style.panelFullscreen : "",
    tone === "assistant" ? chatAssistantScopeClass : style.panelMessages,
    className || "",
  ]
    .filter(Boolean)
    .join(" ");
  return (
    <>
      {showOverlay && (
        <div
          className={[
            style.overlay,
            expanded ? style.overlayExpanded : "",
            overlayClassName || "",
          ]
            .filter(Boolean)
            .join(" ")}
          onClick={onOverlayClick}
          aria-hidden
        />
      )}
      <div className={panelClass}>{children}</div>
    </>
  );
};

export default ChatPanelShell;
