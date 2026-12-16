import { useEffect, type Dispatch, type SetStateAction } from "react";
import { ALERT_ERROR } from "hooks/useAPIv2";
import { onAlterRefresh } from "layout/navbar/alterUi/alterRefresh";

/**
 * 라이브러리 목록 읽기. 처음 열 때와 Alter가 라이브러리 항목을 바꾼 뒤(refresh "library", manage_ai_library) 다시 읽는다.
 */
export const useLibraryItems = <T>(
  load: () => Promise<{ items?: T[] }>,
  setItems: Dispatch<SetStateAction<T[]>>,
  setLoading: (value: boolean) => void,
  enabled: boolean,
  deps: unknown[]
) => {
  useEffect(() => {
    if (!enabled) {
      setLoading(false);
      return;
    }
    let cancelled = false;
    const read = async (quiet: boolean) => {
      try {
        if (!quiet) setLoading(true);
        const { items: next } = await load();
        if (!cancelled) setItems(next || []);
      } catch (err) {
        if (!cancelled && !quiet) ALERT_ERROR(err);
      } finally {
        if (!cancelled && !quiet) setLoading(false);
      }
    };
    read(false);
    const stopListening = onAlterRefresh("library", () => {
      read(true);
    });
    return () => {
      cancelled = true;
      stopListening();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
};
