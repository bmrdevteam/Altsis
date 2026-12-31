/** 화면이 Alter를 잠시 닫는다: 교사가 AI를 불허한 활동을 학생이 쓰는 동안. 그 화면을 떠나면 다시 열린다. */
import { useEffect, useSyncExternalStore } from "react";

let pauses = 0;
const listeners = new Set<() => void>();
const change = (by: number) => {
  pauses += by;
  listeners.forEach((tell) => tell());
};
const subscribe = (tell: () => void) => {
  listeners.add(tell);
  return () => {
    listeners.delete(tell);
  };
};

export const useAlterPaused = () => useSyncExternalStore(subscribe, () => pauses > 0);

export const usePauseAlter = (on: boolean) =>
  useEffect(() => {
    if (!on) return;
    change(1);
    return () => change(-1);
  }, [on]);
