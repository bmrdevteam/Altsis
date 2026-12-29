/**
 * 손가락을 마우스로 옮긴다. 발표 엔진(이음오피스)의 고르기·끌기·크기 바꾸기·그리기는 마우스 이벤트만 듣는다.
 * 글을 치고 있는 칸은 그대로 둔다 — 커서 놓기와 낱말 고르기는 브라우저가 한다.
 */
const NATIVE = "[contenteditable='true'], input, textarea, select, button";
const DOUBLE_MS = 400;
const NEAR = 24;

type TPoint = { x: number; y: number };
const near = (a: TPoint, b: TPoint) => Math.hypot(a.x - b.x, a.y - b.y) < NEAR;

export const fingerMouse = (root: HTMLElement): (() => void) => {
  /** 누르고 있는 손가락의 자리 */
  let down: TPoint | null = null;
  let start: TPoint = { x: 0, y: 0 };
  let tap: (TPoint & { at: number }) | null = null;

  const send = (type: string, { x, y }: TPoint, detail = 1) => {
    const target = document.elementFromPoint(x, y) ?? root;
    const buttons = type === "mousedown" || type === "mousemove" ? 1 : 0;
    target.dispatchEvent(
      new MouseEvent(type, {
        bubbles: true,
        cancelable: true,
        composed: true,
        view: window,
        clientX: x,
        clientY: y,
        button: 0,
        buttons,
        detail,
      }),
    );
  };
  const pointOf = ({ clientX, clientY }: Touch): TPoint => ({ x: clientX, y: clientY });

  const onStart = (event: TouchEvent) => {
    if ((event.target as Element).closest(NATIVE)) return;
    event.preventDefault();
    event.stopPropagation();
    if (down || event.touches.length > 1) return;
    down = start = pointOf(event.touches[0]);
    send("mousemove", down);
    send("mousedown", down, tap && Date.now() - tap.at < DOUBLE_MS && near(tap, down) ? 2 : 1);
  };
  const onMove = (event: TouchEvent) => {
    if (!down) return;
    event.preventDefault();
    event.stopPropagation();
    down = pointOf(event.touches[0]);
    send("mousemove", down);
  };
  const onEnd = (event: TouchEvent) => {
    if (!down || event.touches.length) return;
    event.preventDefault();
    event.stopPropagation();
    const at = down;
    down = null;
    send("mouseup", at);
    if (event.type === "touchcancel" || !near(start, at)) {
      tap = null;
      return;
    }
    send("click", at);
    const twice = tap && Date.now() - tap.at < DOUBLE_MS && near(tap, at);
    if (twice) send("dblclick", at, 2);
    tap = twice ? null : { ...at, at: Date.now() };
  };

  const options = { capture: true, passive: false };
  root.addEventListener("touchstart", onStart, options);
  root.addEventListener("touchmove", onMove, options);
  root.addEventListener("touchend", onEnd, options);
  root.addEventListener("touchcancel", onEnd, options);
  return () => {
    root.removeEventListener("touchstart", onStart, options);
    root.removeEventListener("touchmove", onMove, options);
    root.removeEventListener("touchend", onEnd, options);
    root.removeEventListener("touchcancel", onEnd, options);
  };
};
