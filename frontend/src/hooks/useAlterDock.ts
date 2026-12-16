import { useEffect } from "react";
import { alterPanelWidth } from "utils/alterDockLayout";

/** Alter 옆 패널 너비를 body에 다는 CSS 변수 이름(chatUi.module.scss .panelAlterSide) */
export const ALTER_PANEL_WIDTH_VAR = "--alter-panel-width";

/**
 * Alter 옆 패널이 열려 있는 동안(open) 본문 너비를 지켜보며 패널 너비를 body에 단다(utils/alterDockLayout).
 * 패널은 본문 위에 떠서 본문·상단바를 밀거나 좁히지 않는다.
 * 본문 너비는 사이드바를 접고 펴거나 창 크기를 바꾸면 달라지므로 지켜본다.
 */
export function useAlterDock(open: boolean) {
  useEffect(() => {
    if (typeof document === "undefined" || typeof window === "undefined")
      return;
    const body = document.body;
    if (!open) {
      body.style.removeProperty(ALTER_PANEL_WIDTH_VAR);
      return;
    }
    const apply = () => {
      const content = document.getElementById("content");
      const width = alterPanelWidth(
        content ? content.offsetWidth : window.innerWidth,
        window.innerWidth,
      );
      body.style.setProperty(ALTER_PANEL_WIDTH_VAR, `${width}px`);
    };
    apply();
    window.addEventListener("resize", apply);
    const content = document.getElementById("content");
    const observer =
      content && typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(() => apply())
        : null;
    if (content) observer?.observe(content, { box: "border-box" });
    return () => {
      window.removeEventListener("resize", apply);
      observer?.disconnect();
      body.style.removeProperty(ALTER_PANEL_WIDTH_VAR);
    };
  }, [open]);
}
