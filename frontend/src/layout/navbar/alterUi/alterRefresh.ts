/**
 * Alter가 확인 카드로 설정을 바꾼 뒤, 열려 있는 화면이 새 값을 다시 읽게 하는 알림.
 * 범위 예: "calendarSettings"(주간 표시 요일), "boards"(활동 공개 설정), "season"(학기 권한).
 */
export const ALTER_REFRESH_EVENT = "altsis:alter-refresh";

export const notifyAlterRefresh = (scope: string) => {
  if (typeof window === "undefined" || !scope) return;
  // 카드 하나에 여러 변경을 담으면 서버가 범위를 쉼표로 이어 보낸다.
  for (const one of Array.from(new Set(scope.split(",").map((part) => part.trim()).filter(Boolean)))) {
    window.dispatchEvent(new CustomEvent(ALTER_REFRESH_EVENT, { detail: { scope: one } }));
  }
};

/** scope가 같을 때만 부르는 듣기. 해제 함수를 돌려준다. */
export const onAlterRefresh = (scope: string, handler: () => void) => {
  if (typeof window === "undefined") return () => {};
  const listener = (event: Event) => {
    if ((event as CustomEvent<{ scope?: string }>).detail?.scope === scope) handler();
  };
  window.addEventListener(ALTER_REFRESH_EVENT, listener);
  return () => window.removeEventListener(ALTER_REFRESH_EVENT, listener);
};
