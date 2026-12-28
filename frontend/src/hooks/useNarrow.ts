/** 휴대폰 너비인가. 드라이브와 표(tableV2)의 카드 보기가 함께 쓴다. drive.module.scss의 전환 너비와 같다. */
import { useSyncExternalStore } from "react";

const QUERY = "(max-width: 768px)";
const media = () => (typeof window.matchMedia === "function" ? window.matchMedia(QUERY) : null);
const subscribe = (listener: () => void) => {
  const query = media();
  query?.addEventListener("change", listener);
  return () => query?.removeEventListener("change", listener);
};

const useNarrow = () => useSyncExternalStore(subscribe, () => Boolean(media()?.matches));

export default useNarrow;
