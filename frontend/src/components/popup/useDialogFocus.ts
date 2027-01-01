/**
 * 창의 키보드 초점. 열면 창 안으로 옮기고(안의 칸이 이미 받았으면 그대로), Tab은 창 안에서만 돌고, 닫으면 있던 곳으로 되돌린다.
 */
import { KeyboardEvent, RefObject, useEffect, useRef } from "react";

const STOPS =
  'a[href], button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [contenteditable="true"], [tabindex]:not([tabindex="-1"])';

const stopsIn = (dialog: HTMLElement) =>
  Array.from(dialog.querySelectorAll<HTMLElement>(STOPS)).filter((stop) => stop.tabIndex >= 0 && ((stop as HTMLElement & { checkVisibility?: () => boolean }).checkVisibility?.() ?? true));

const useDialogFocus = (ref: RefObject<HTMLElement>) => {
  // 처음 그릴 때 잡는다. 안의 칸이 autoFocus로 초점을 가져간 뒤에는 어디서 열었는지 알 수 없다.
  const opener = useRef(document.activeElement as HTMLElement | null);

  useEffect(() => {
    const from = opener.current;
    if (!ref.current?.contains(document.activeElement)) ref.current?.focus({ preventScroll: true });
    return () => {
      // 닫으면서 다른 곳(에디터·다음 창)으로 초점을 옮겼으면 빼앗지 않는다
      const lost = !document.activeElement || document.activeElement === document.body;
      if (lost && from?.isConnected) from.focus?.({ preventScroll: true });
    };
  }, [ref]);

  /** 창의 onKeyDown. 창 안에서 따로 띄운 것(펼친 목록·창 안의 창)의 Tab은 건드리지 않는다. */
  return (event: KeyboardEvent) => {
    const dialog = ref.current;
    if (event.key !== "Tab" || event.defaultPrevented || !dialog?.contains(event.target as Node)) return;
    const stops = stopsIn(dialog);
    const first = stops[0] ?? dialog;
    const last = stops[stops.length - 1] ?? dialog;
    const at = document.activeElement;
    const leaving = event.shiftKey ? at === first || at === dialog : at === last || !stops.length;
    if (!leaving) return;
    event.preventDefault();
    (event.shiftKey ? last : first).focus();
  };
};

export default useDialogFocus;
