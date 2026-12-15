import { ReactNode } from "react";
import style from "./chatUi.module.scss";

type Props = {
  children: ReactNode;
  onOverlayClick?: () => void;
  showOverlay?: boolean;
  variant?: "default" | "expanded" | "fullscreen";
  className?: string;
};

const ChatPanelShell = ({
  children,
  onOverlayClick,
  showOverlay = true,
  variant = "default",
  className,
}: Props) => {
  const fullscreen = variant === "fullscreen";
  const expanded = variant === "expanded" || fullscreen;
  return (
    <>
      {showOverlay && (
        <div
          className={`${style.overlay} ${expanded ? style.overlayExpanded : ""}`}
          onClick={onOverlayClick}
          aria-hidden
        />
      )}
      <div
        className={`${style.panel} ${expanded ? style.panelExpanded : ""} ${
          fullscreen ? style.panelFullscreen : ""
        } ${className || ""}`}
      >
        {children}
      </div>
    </>
  );
};

export default ChatPanelShell;
