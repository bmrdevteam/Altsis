import { useLayoutEffect, useState } from "react";

type TSize = { width: number; height: number };

/** 칸의 크기와 그 칸. 창이나 옆 칸에 따라 바뀌면 다시 준다. */
const useSize = <T extends HTMLElement>(): [(box: T | null) => void, TSize, T | null] => {
  const [box, setBox] = useState<T | null>(null);
  const [size, setSize] = useState<TSize>({ width: 0, height: 0 });
  useLayoutEffect(() => {
    if (!box) return undefined;
    const measure = () => setSize({ width: box.clientWidth, height: box.clientHeight });
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(box);
    return () => observer.disconnect();
  }, [box]);
  return [setBox, size, box];
};

export default useSize;
