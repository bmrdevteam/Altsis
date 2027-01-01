/** 펼쳐 고르는 칸의 키보드: Enter·Space·위아래로 펴고, 위아래·Home·End로 옮기고, Enter·Space로 고르고, Esc로 닫는다. */
import { KeyboardEvent, useEffect, useState } from "react";

type Props = {
  open: boolean;
  setOpen: (open: boolean) => void;
  count: number;
  selected: number;
  onPick: (index: number) => void;
  optionId: (index: number) => string;
};

const useListKeys = ({ open, setOpen, count, selected, onPick, optionId }: Props) => {
  const [active, setActive] = useState(selected);
  const activeId = optionId(active);

  // 펼 때마다 고른 것에서 시작한다
  useEffect(() => {
    if (open) setActive(selected);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => {
    if (open) document.getElementById(activeId)?.scrollIntoView?.({ block: "nearest" });
  }, [open, activeId]);

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === "Tab") return setOpen(false);
    const chooses = event.key === "Enter" || event.key === " ";
    const moves: Record<string, number> = { ArrowDown: active + 1, ArrowUp: active - 1, Home: 0, End: count - 1 };
    if (!open) {
      if (!chooses && event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
      setOpen(true);
    } else if (chooses) {
      if (active >= 0 && active < count) onPick(active);
      setOpen(false);
    } else if (event.key === "Escape") {
      setOpen(false);
    } else if (event.key in moves) {
      setActive(Math.min(Math.max(moves[event.key], 0), count - 1));
    } else return;
    // 창 안의 칸이면 Esc가 창까지 닫지 않는다(Popup은 defaultPrevented를 본다)
    event.preventDefault();
  };

  return { active, onKeyDown };
};

export default useListKeys;
