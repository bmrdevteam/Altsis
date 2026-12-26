import { useEffect, useState } from "react";

/** 기록이 화면을 채우는 폭(sheetFrame.module.scss)과 같다. 이보다 좁으면 시트 대신 예전 표를 쓴다. */
const WIDE_QUERY = "(min-width: 801px)";

const matches = () => typeof window.matchMedia === "function" && window.matchMedia(WIDE_QUERY).matches;

export const useWideScreen = (): boolean => {
  const [wide, setWide] = useState(matches);
  useEffect(() => {
    if (typeof window.matchMedia !== "function") return;
    const query = window.matchMedia(WIDE_QUERY);
    const update = () => setWide(query.matches);
    query.addEventListener?.("change", update);
    return () => query.removeEventListener?.("change", update);
  }, []);
  return wide;
};
