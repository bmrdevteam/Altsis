import { useEffect, useRef } from "react";
import { leaveMessage } from "hooks/useLeaveGuard";

/** 사람이 창에 손을 댄 것 */
const TOUCHES = ["pointerdown", "click", "keydown", "input", "change"] as const;

/**
 * 글을 쓰고 고치는 창: 고친 것이 있으면 닫기 전에 묻는다.
 * close를 Popup의 setState와 「취소」에 준다. 저장한 뒤에는 setOpen(false)로 바로 닫는다(묻지 않는다).
 *
 * @example
 * const { close } = useCloseGuard(setState, () => ({ name, file: fileRef.current?.name }));
 * <Popup setState={close} …>
 *
 * @param setOpen 창을 여닫는 것
 * @param read 지금 칸에 든 값. 사람이 손대기 전의 값과 견준다(열면서 불러와 채우는 것은 고친 것이 아니다)
 */
export default function useCloseGuard(setOpen: (open: false) => void, read: () => unknown) {
  const text = () => JSON.stringify(read());
  const textRef = useRef(text);
  textRef.current = text;
  const opened = useRef<string>();
  const touched = useRef(false);
  opened.current ??= text();

  useEffect(() => {
    const touch = () => {
      touched.current = true;
    };
    TOUCHES.forEach((kind) => window.addEventListener(kind, touch, true));
    return () => TOUCHES.forEach((kind) => window.removeEventListener(kind, touch, true));
  }, []);
  useEffect(() => {
    if (!touched.current) opened.current = textRef.current();
  });

  const isEdited = () => textRef.current() !== opened.current;
  const close = () => {
    if (!isEdited() || window.confirm(leaveMessage())) setOpen(false);
  };
  return { close, isEdited };
}
