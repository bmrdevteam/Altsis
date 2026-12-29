import { useCallback, useEffect, useRef, useState } from "react";

export type SaveStatus = "idle" | "saving" | "saved" | "error";

/**
 * 테마 편집을 잠깐 모았다가 서버에 저장한다.
 * 색을 연달아 바꿔도 마지막 값만 한 번 보낸다. 화면을 떠나면 남은 값을 바로 보낸다.
 *
 * @param save 서버 저장 함수
 * @param delayMs 마지막 변경 뒤 기다리는 시간
 */
export function useThemeAutoSave<T extends object>(
  save: (data: T) => Promise<unknown>,
  delayMs = 700
) {
  const [status, setStatus] = useState<SaveStatus>("idle");
  const pending = useRef<T | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mounted = useRef(true);
  const saveRef = useRef(save);
  saveRef.current = save;

  const flush = useCallback(async () => {
    if (timer.current) {
      clearTimeout(timer.current);
      timer.current = null;
    }
    const data = pending.current;
    if (!data) return;
    pending.current = null;
    if (mounted.current) setStatus("saving");
    try {
      await saveRef.current(data);
      if (mounted.current && !pending.current) setStatus("saved");
    } catch (err) {
      console.error("[theme] failed to save theme settings", err);
      // 그 사이 새 변경이 없으면 실패한 값을 다시 보낼 수 있게 남겨 둔다
      if (!pending.current) pending.current = data;
      if (mounted.current) setStatus("error");
    }
  }, []);

  /** 보낼 값을 합쳐 두고 잠시 뒤 저장한다 */
  const schedule = useCallback(
    (data: T) => {
      pending.current = { ...(pending.current ?? {}), ...data } as T;
      setStatus("saving");
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(flush, delayMs);
    },
    [flush, delayMs]
  );

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      flush();
    };
  }, [flush]);

  return { status, schedule, retry: flush };
}
