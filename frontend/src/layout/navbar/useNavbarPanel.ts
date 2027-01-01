import { useEffect, useRef } from "react";

type TNavbarPanel = "search" | "notification" | "chat" | "alter";
type TOpenPanel = { yieldTo: (opener: TNavbarPanel) => void };

/** 지금 열린 창들. 상단바는 화면에 하나뿐이다. */
const openPanels = new Set<TOpenPanel>();

/**
 * 상단바에서 여는 창(검색·알림·메시지·Alter)은 한 번에 하나만 연다.
 * 넷 다 화면 오른쪽 위 같은 자리에 뜨는 팝업이라, 함께 열면 층이 높은 쪽이 다른 쪽을 덮는다.
 * 어디서 열었든(단추·단축키·다른 화면의 링크) 창이 열리면 먼저 열려 있던 창을 닫는다.
 * 비켜 줄 필요가 없는 창은 yieldTo에서 여는 쪽(opener)을 보고 남을 수 있다(크게 연 메시지 위의 Alter).
 */
const useNavbarPanel = (panel: TNavbarPanel, isOpen: boolean, yieldTo: (opener: TNavbarPanel) => void) => {
  const yieldRef = useRef(yieldTo);
  yieldRef.current = yieldTo;

  useEffect(() => {
    if (!isOpen) return;
    const self: TOpenPanel = { yieldTo: (opener) => yieldRef.current(opener) };
    openPanels.forEach((open) => open.yieldTo(panel));
    openPanels.add(self);
    return () => {
      openPanels.delete(self);
    };
  }, [isOpen, panel]);
};

export default useNavbarPanel;
