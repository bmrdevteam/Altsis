import { useEffect } from "react";
import { alterDockLayout } from "utils/alterDockLayout";

/**
 * 옆 패널이 본문 옆에 붙어 있는 동안 body에 다는 이름. 본문과 팝업이 패널 자리(--alter-dock-width)를 비운다(global.scss, #965).
 * 붙을지와 패널 너비(--alter-panel-width)는 utils/alterDockLayout이 본문 너비로 정한다.
 */
export const ALTER_DOCKED_CLASS = "alter-docked";
export const ALTER_PANEL_WIDTH_VAR = "--alter-panel-width";
export const ALTER_DOCK_WIDTH_VAR = "--alter-dock-width";

/**
 * Alter 옆 패널이 열려 있는 동안(open) 본문 너비를 지켜보며 패널 너비와 본문이 비킬 너비를 body에 단다.
 * 본문이 최소 너비를 지킬 수 있을 때만 붙고, 패널 너비도 본문 너비에 맞춘다(alterDockLayout).
 * 본문 너비는 사이드바를 접고 펴거나 창 크기를 바꾸면 달라지므로 지켜본다.
 */
export function useAlterDock(open: boolean) {
  useEffect(() => {
    if (typeof document === "undefined" || typeof window === "undefined") return;
    const body = document.body;
    const clear = () => {
      body.classList.remove(ALTER_DOCKED_CLASS);
      body.style.removeProperty(ALTER_PANEL_WIDTH_VAR);
      body.style.removeProperty(ALTER_DOCK_WIDTH_VAR);
    };
    if (!open) {
      clear();
      return;
    }
    const apply = () => {
      // #content는 border-box라 본문이 비켜 앉아도(padding-right) 너비가 그대로다 → 되먹임이 없다.
      const content = document.getElementById("content");
      const layout = alterDockLayout(
        content ? content.offsetWidth : window.innerWidth,
        window.innerWidth
      );
      body.style.setProperty(ALTER_PANEL_WIDTH_VAR, `${layout.panelWidth}px`);
      if (layout.docked) {
        body.style.setProperty(ALTER_DOCK_WIDTH_VAR, `${layout.panelWidth}px`);
      } else {
        body.style.removeProperty(ALTER_DOCK_WIDTH_VAR);
      }
      body.classList.toggle(ALTER_DOCKED_CLASS, layout.docked);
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
      clear();
    };
  }, [open]);
}
