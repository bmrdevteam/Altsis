import { useEffect, useState } from "react";

/** 문항과 문서를 나란히 둘 만큼 넓은 화면인가 */
const WIDE = "(min-width: 1200px)";
const matches = () => typeof window.matchMedia === "function" && !!window.matchMedia(WIDE)?.matches;

const useSidePreview = (): boolean => {
  const [wide, setWide] = useState(matches);
  useEffect(() => {
    const query = typeof window.matchMedia === "function" ? window.matchMedia(WIDE) : null;
    if (!query?.addEventListener) return undefined;
    const update = () => setWide(query.matches);
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);
  return wide;
};

export default useSidePreview;
