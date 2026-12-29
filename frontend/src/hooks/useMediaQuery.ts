/** 화면 조건(너비 등)에 맞는가. 조건이 바뀌면 다시 그린다. matchMedia가 없는 곳에서는 false */
import { useCallback, useSyncExternalStore } from "react";

const mediaOf = (query: string) =>
  typeof window.matchMedia === "function" ? window.matchMedia(query) : null;

const useMediaQuery = (query: string) => {
  const subscribe = useCallback(
    (listener: () => void) => {
      const media = mediaOf(query);
      media?.addEventListener("change", listener);
      return () => media?.removeEventListener("change", listener);
    },
    [query],
  );
  return useSyncExternalStore(subscribe, () =>
    Boolean(mediaOf(query)?.matches),
  );
};

export default useMediaQuery;
