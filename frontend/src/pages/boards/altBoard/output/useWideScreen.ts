import { useEffect, useState } from "react";

const matches = (width: number) =>
  typeof window.matchMedia === "function" &&
  !!window.matchMedia(`(min-width: ${width}px)`)?.matches;

/** 화면 너비가 이만큼은 되는가 */
const useWideScreen = (width: number): boolean => {
  const [wide, setWide] = useState(() => matches(width));
  useEffect(() => {
    const query =
      typeof window.matchMedia === "function"
        ? window.matchMedia(`(min-width: ${width}px)`)
        : null;
    if (!query?.addEventListener) return undefined;
    const update = () => setWide(query.matches);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, [width]);
  return wide;
};

export default useWideScreen;
