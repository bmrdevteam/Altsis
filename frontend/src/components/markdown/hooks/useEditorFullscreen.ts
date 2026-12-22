import { useCallback, useEffect, useState } from "react";

/** 펼친 동안 body에 붙는 표시. 편집기 밖 화면(옆 메뉴 단추 등)이 이것을 보고 비킨다. */
export const FULLSCREEN_BODY_ATTR = "data-editor-fullscreen";
/** 편집기 뿌리 요소 표시. Esc를 편집기 안에서 눌렀는지 가린다. */
export const FULLSCREEN_ROOT_ATTR = "data-editor-root";

/** 편집기 위에 뜬 다른 창(전체 검색, 대화 상자)에서 누른 Esc는 그 창의 것이다. */
const pressedInsideEditor = (target: EventTarget | null): boolean => {
  if (!(target instanceof Element) || target === document.body) return true;
  return !!target.closest(`[${FULLSCREEN_ROOT_ATTR}]`);
};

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
    document.body.setAttribute(FULLSCREEN_BODY_ATTR, "");
    const onKeyDown = (event: KeyboardEvent) => {
      // 찾기 창·개요·편집기 안 메뉴가 먼저 쓴 Esc는 preventDefault 되어 있다.
      if (event.key !== "Escape" || event.defaultPrevented) return;
      if (pressedInsideEditor(event.target)) setFullscreen(false);
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.body.removeAttribute(FULLSCREEN_BODY_ATTR);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [fullscreen]);

  return { fullscreen, toggleFullscreen };
};
