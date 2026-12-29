import { KeyboardEvent, useEffect, useRef, useState } from "react";

const STEPS: Record<string, number> = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 };

/** 단추를 누르면 펼치는 메뉴의 열고 닫기와 키보드. 고를 것은 role="menuitem"인 요소다. */
const useMenuPanel = () => {
  const [open, setOpen] = useState(false);
  const anchor = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement | null>(null);

  /** 닫고 여는 단추로 초점을 돌려준다 */
  const close = () => {
    setOpen(false);
    anchor.current?.focus();
  };

  useEffect(() => {
    if (!open) return undefined;
    // 띄운 판이 자리를 잡은 다음에 초점을 옮긴다.
    const frame = requestAnimationFrame(() => panel.current?.querySelector<HTMLElement>("[role=menuitem]")?.focus());
    const outside = (event: MouseEvent) => {
      const target = event.target as Node;
      if (!panel.current?.contains(target) && !anchor.current?.contains(target)) setOpen(false);
    };
    document.addEventListener("mousedown", outside);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener("mousedown", outside);
    };
  }, [open]);

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === "Escape" || event.key === "Tab") {
      event.preventDefault();
      close();
      return;
    }
    const step = STEPS[event.key];
    if (!step) return;
    event.preventDefault();
    const options = Array.from(panel.current?.querySelectorAll<HTMLElement>("[role=menuitem]") ?? []);
    const at = options.indexOf(document.activeElement as HTMLElement);
    options[(at + step + options.length) % options.length]?.focus();
  };

  return { open, toggle: () => setOpen(!open), close, anchor, panel, onKeyDown };
};

export default useMenuPanel;
