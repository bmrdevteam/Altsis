/** 켜져 있는 동안 휴대폰 화면이 꺼지지 않게 한다. 지원하지 않는 브라우저에서는 아무 일도 하지 않는다. */
import { useEffect } from "react";

type TLock = { release: () => Promise<void> };

const useAwake = (on: boolean) => {
  useEffect(() => {
    if (!on) return undefined;
    let lock: TLock | null = null;
    let live = true;
    const { wakeLock } = navigator as unknown as { wakeLock?: { request: (type: "screen") => Promise<TLock> } };
    const hold = () => {
      if (document.visibilityState !== "visible") return;
      wakeLock?.request("screen").then(
        (made) => {
          if (live) lock = made;
          else void made.release();
        },
        () => {},
      );
    };
    hold();
    document.addEventListener("visibilitychange", hold);
    return () => {
      live = false;
      document.removeEventListener("visibilitychange", hold);
      void lock?.release().catch(() => {});
    };
  }, [on]);
};

export default useAwake;
