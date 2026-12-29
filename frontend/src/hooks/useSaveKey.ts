import { useEffect, useRef } from "react";

/** Ctrl+S(맥은 ⌘S)인가. 한글 자판이어도 듣도록 글자가 아니라 키의 자리도 본다. */
export const isSaveKey = (event: KeyboardEvent): boolean =>
  (event.ctrlKey || event.metaKey) && !event.altKey && !event.shiftKey && (event.code === "KeyS" || event.key.toLowerCase() === "s");

/**
 * Ctrl+S로 저장한다. 브라우저의 「페이지 저장」 창은 뜨지 않는다. onSave가 없으면 브라우저에 맡긴다.
 * 시트 엔진은 키를 제 안에서 멈추므로 먼저 듣는다. 홈페이지처럼 iframe 안에서 누른 것은 그 편집기가 넘겨준다.
 */
const useSaveKey = (onSave?: () => void) => {
  const latest = useRef(onSave);
  latest.current = onSave;
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (!latest.current || !isSaveKey(event)) return;
      event.preventDefault();
      event.stopPropagation();
      if (!event.repeat) latest.current();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, []);
};

export default useSaveKey;
