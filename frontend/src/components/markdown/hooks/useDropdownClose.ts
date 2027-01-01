import { RefObject, useEffect, useRef } from "react";

/**
 * 글 도구의 펼친 목록을 바깥을 누르거나 Esc를 누르면 닫는다.
 * 목록을 펼쳐도 초점은 글에 남고, 글 편집기는 Esc를 먼저 받아 쓴 것으로 표시한다(useEscapeLayer까지 오지 않는다).
 * 그래서 먼저(capture) 받아 이 목록만 닫고, 전체 화면이나 뒤의 창은 그대로 둔다.
 */
export const useDropdownClose = (ref: RefObject<HTMLElement>, onClose: () => void) => {
  const latest = useRef(onClose);
  latest.current = onClose;

  useEffect(() => {
    const onPointer = (event: MouseEvent) => {
      if (ref.current && !ref.current.contains(event.target as Node)) latest.current();
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.isComposing) return;
      event.preventDefault();
      event.stopPropagation();
      latest.current();
    };
    document.addEventListener("mousedown", onPointer);
    document.addEventListener("keydown", onKey, true);
    return () => {
      document.removeEventListener("mousedown", onPointer);
      document.removeEventListener("keydown", onKey, true);
    };
  }, [ref]);
};
