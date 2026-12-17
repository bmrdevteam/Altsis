import { Dispatch, SetStateAction, useEffect, useRef } from "react";

/** 길게 누르면 메뉴를 여는 시간 (ms) */
export const LONG_PRESS_MS = 450;

/**
 * 말풍선 길게 누르기: 터치 기기에서 메시지 메뉴(답장·리액션·수정·삭제)를 보이게 한다.
 * - 길게 누르면 그 메시지를 활성으로 둔다.
 * - 마우스가 없는 기기에서는 한 번 탭으로도 켜고 끈다(길게 누른 직후의 탭은 무시).
 * @param setActiveId - 메뉴가 보이는 메시지 id
 */
export function useBubbleLongPress(setActiveId: Dispatch<SetStateAction<string | null>>) {
  const timerRef = useRef<number | null>(null);
  const triggeredRef = useRef(false);

  const clear = () => {
    if (timerRef.current != null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  };

  useEffect(() => () => clear(), []);

  const onPointerDown = (messageId: string) => {
    triggeredRef.current = false;
    clear();
    timerRef.current = window.setTimeout(() => {
      triggeredRef.current = true;
      setActiveId(messageId);
    }, LONG_PRESS_MS);
  };

  /** 탭: 길게 누른 직후면 무시, 마우스가 있으면(hover) 그대로, 터치면 켜고 끄기 */
  const onTap = (messageId: string) => {
    if (triggeredRef.current) {
      triggeredRef.current = false;
      return;
    }
    if (typeof window !== "undefined" && window.matchMedia("(hover: hover)").matches) return;
    setActiveId((prev) => (prev === messageId ? null : messageId));
  };

  return { onPointerDown, onPointerUp: clear, onTap };
}
