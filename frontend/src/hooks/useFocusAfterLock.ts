import { useLayoutEffect } from "react";

/** 잠그는(inert) 동안 잃은 초점을 풀릴 때 돌려준다. 저장한 뒤에도 치던 자리에서 이어 쓴다. */
const useFocusAfterLock = (locked: boolean) => {
  useLayoutEffect(() => {
    if (!locked) return undefined;
    const held = document.activeElement as HTMLElement | null;
    return () => {
      // 그사이 다른 곳을 눌렀으면 그대로 둔다
      if (held?.isConnected && held !== document.body && document.activeElement === document.body) held.focus({ preventScroll: true });
    };
  }, [locked]);
};

export default useFocusAfterLock;
