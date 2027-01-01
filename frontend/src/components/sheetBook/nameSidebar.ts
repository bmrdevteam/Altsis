import i18n from "i18n";

/** 엔진이 코드에 박아 둔 영어 이름(@univerjs/ui의 Sidebar). 엔진의 사전에는 없어 그려질 때마다 우리 이름으로 바꾼다. */
const NAMES: Record<string, () => string> = {
  "Sidebar panel": () => i18n.t("editor:sheet.sidePanel"),
  "Close sidebar": () => i18n.t("editor:sheet.sidePanelClose"),
};

/**
 * 시트 안 옆 창과 그 닫기 단추를 화면 읽기가 화면 언어로 읽게 한다.
 * @returns 시트를 닫을 때 부를 끝내기
 */
export const nameSidebar = (root: HTMLElement): (() => void) => {
  const rename = () => {
    for (const [english, name] of Object.entries(NAMES)) {
      root.querySelectorAll(`[aria-label="${english}"]`).forEach((el) => el.setAttribute("aria-label", name()));
    }
  };
  const observer = new MutationObserver(rename);
  observer.observe(root, { childList: true, subtree: true });
  rename();
  return () => observer.disconnect();
};
