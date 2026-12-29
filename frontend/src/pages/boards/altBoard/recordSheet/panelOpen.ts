const KEY = "altSheetPanelOpen";

/** 시트 옆 응답 칸을 펼쳐 두었는지. 처음에는 펼친다. */
export const readPanelOpen = (): boolean => {
  try {
    return localStorage.getItem(KEY) !== "0";
  } catch {
    return true;
  }
};

export const writePanelOpen = (open: boolean) => {
  try {
    localStorage.setItem(KEY, open ? "1" : "0");
  } catch {
    /* 저장소를 못 쓰는 브라우저: 이번에만 바뀐 채로 둔다 */
  }
};
