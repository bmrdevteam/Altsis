/**
 * Esc로 닫는 것들(창·옆에 붙는 판)의 쌓인 순서. Esc 한 번에 맨 위에 열린 것 하나만 닫는다.
 * 안에서 펼친 목록(Select·메뉴)은 preventDefault로 제가 먼저 받았음을 알린다.
 * 늘 떠 있는 부품이 펼치고 접는 것(메뉴)이면 펼친 동안만 active로 켠다.
 */
import { useEffect, useRef } from "react";

const layers: number[] = [];
let nextId = 1;

const useEscapeLayer = (onEscape: () => void, active = true) => {
  const latest = useRef(onEscape);
  latest.current = onEscape;

  useEffect(() => {
    if (!active) return;
    const id = nextId++;
    layers.push(id);
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.isComposing || event.defaultPrevented) return;
      if (layers[layers.length - 1] !== id) return;
      event.preventDefault();
      latest.current();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      layers.splice(layers.indexOf(id), 1);
    };
  }, [active]);
};

export default useEscapeLayer;
