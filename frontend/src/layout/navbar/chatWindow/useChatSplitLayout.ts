import { useEffect, useState } from "react";

const COLLAPSED_KEY = "altsis:chatSplitListCollapsed";
/** 이보다 좁으면(휴대폰) 목록과 대화를 나란히 두지 않고 한 칸씩 보여 준다 */
export const NARROW_QUERY = "(max-width: 719px)";

const readCollapsed = () => {
  try {
    return window.localStorage.getItem(COLLAPSED_KEY) === "1";
  } catch {
    return false;
  }
};

/**
 * 넓은 메시지 창(2단)의 왼쪽 목록 접기 상태와 좁은 화면 여부.
 * 접기는 기기마다 기억한다.
 */
export function useChatSplitLayout() {
  const [listCollapsed, setListCollapsed] = useState(readCollapsed);
  const [narrow, setNarrow] = useState(
    () => typeof window !== "undefined" && !!window.matchMedia?.(NARROW_QUERY).matches
  );

  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    const media = window.matchMedia(NARROW_QUERY);
    const onChange = () => setNarrow(media.matches);
    onChange();
    media.addEventListener?.("change", onChange);
    return () => media.removeEventListener?.("change", onChange);
  }, []);

  const toggleListCollapsed = () =>
    setListCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(COLLAPSED_KEY, next ? "1" : "0");
      } catch {
        // 저장 못 해도 이번 화면에서는 접힌다
      }
      return next;
    });

  return { listCollapsed, toggleListCollapsed, narrow };
}
