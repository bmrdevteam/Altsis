import { useEffect, useRef } from "react";

/**
 * 휴대폰에서 앱을 다시 열거나(화면 켜짐·탭 복귀) 네트워크가 돌아오면 onResume을 부른다.
 * 백그라운드에서는 소켓이 잠들어 이벤트를 놓치므로, 돌아왔을 때 목록·뱃지를 서버 값으로 다시 맞춘다.
 * 짧은 시간에 여러 번 와도 minGapMs 안에서는 한 번만 부른다.
 */
export function useResumeRefresh(onResume: () => void, minGapMs = 1500) {
  const callbackRef = useRef(onResume);
  callbackRef.current = onResume;

  useEffect(() => {
    if (typeof window === "undefined") return;
    let last = 0;
    const fire = () => {
      if (document.visibilityState !== "visible") return;
      const now = Date.now();
      if (now - last < minGapMs) return;
      last = now;
      callbackRef.current();
    };
    document.addEventListener("visibilitychange", fire);
    window.addEventListener("online", fire);
    return () => {
      document.removeEventListener("visibilitychange", fire);
      window.removeEventListener("online", fire);
    };
  }, [minGapMs]);
}
