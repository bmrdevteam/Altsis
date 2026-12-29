import { useMemo, useRef } from "react";

type Action = (...args: any[]) => any;

/** 늘 같은 객체로 지금의 함수를 부른다. 칸마다 memo한 큰 표에서 고치지 않은 칸을 다시 그리지 않게 한다. */
export default function useStableActions<T extends Record<string, Action>>(actions: T): T {
  const latest = useRef(actions);
  latest.current = actions;
  return useMemo(
    () =>
      Object.fromEntries(
        Object.keys(latest.current).map((name) => [name, (...args: any[]) => latest.current[name](...args)])
      ) as T,
    []
  );
}
