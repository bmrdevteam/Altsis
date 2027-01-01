import { useEffect, useRef } from "react";

type TOpenPanel = { close: () => void };

/** 지금 열린 창. 상단바는 화면에 하나뿐이다. */
let openPanel: TOpenPanel | null = null;

/**
 * 상단바에서 여는 창(검색·알림·메시지·Alter)은 한 번에 하나만 연다.
 * 넷 다 화면 오른쪽 위 같은 자리에 뜨는 팝업이라, 함께 열면 층이 높은 쪽이 다른 쪽을 덮는다.
 * 어디서 열었든(단추·단축키·다른 화면의 링크) 창이 열리면 먼저 열려 있던 창을 닫는다.
 */
const useNavbarPanel = (isOpen: boolean, close: () => void) => {
  const closeRef = useRef(close);
  closeRef.current = close;

  useEffect(() => {
    if (!isOpen) return;
    const panel: TOpenPanel = { close: () => closeRef.current() };
    openPanel?.close();
    openPanel = panel;
    return () => {
      if (openPanel === panel) openPanel = null;
    };
  }, [isOpen]);
};

export default useNavbarPanel;
