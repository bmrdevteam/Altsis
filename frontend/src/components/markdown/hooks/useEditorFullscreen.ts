import { useCallback, useEffect, useState } from "react";

/**
 * 편집기를 화면 가득 펼친다. 편집기 DOM을 옮기지 않고 CSS(.editorFullscreen)로만 펼쳐
 * 커서·실행 취소 기록·열린 창이 그대로 남는다.
 * 펼친 동안 뒤 화면이 스크롤되지 않게 하고, 다른 곳이 쓰지 않은 Esc로 되돌린다.
 */
export const useEditorFullscreen = () => {
  const [fullscreen, setFullscreen] = useState(false);
  const toggleFullscreen = useCallback(() => setFullscreen((on) => !on), []);

  useEffect(() => {
    if (!fullscreen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (event: KeyboardEvent) => {
      // 찾기 창·개요·편집기 안 메뉴가 먼저 쓴 Esc는 preventDefault 되어 있다.
      if (event.key === "Escape" && !event.defaultPrevented) setFullscreen(false);
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [fullscreen]);

  return { fullscreen, toggleFullscreen };
};
