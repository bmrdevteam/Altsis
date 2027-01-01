/** 주로 손가락으로 쓰는 기기(휴대폰·태블릿)인가 */
export const isTouchDevice = (): boolean =>
  typeof window !== "undefined" &&
  typeof window.matchMedia === "function" &&
  window.matchMedia("(pointer: coarse)").matches;

/** 지금 글을 쓰는 칸에 커서가 있는가 */
export const isTyping = (): boolean => {
  const at = document.activeElement as HTMLElement | null;
  return !!at && (at.isContentEditable || at.matches("input, textarea, select"));
};

/**
 * 입력칸에 저절로 커서를 둘지 정한다.
 * 휴대폰·태블릿처럼 손가락으로 쓰는 기기에서는 커서가 들어가는 순간 화면 키보드가 올라와
 * 대화가 절반으로 줄어든다. 그런 기기에서는 사람이 입력칸을 누를 때만 키보드가 뜨게 한다.
 */
export const canAutoFocusInput = (): boolean => !isTouchDevice();
