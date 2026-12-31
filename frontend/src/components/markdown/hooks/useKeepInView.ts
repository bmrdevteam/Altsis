import { RefObject, useLayoutEffect } from "react";

const EDGE = 8;

/** 단추에 붙여 펼친 창을 화면 안으로 옮길 거리(px). 넓어서 다 못 들어가면 왼쪽을 맞춘다. */
export const shiftIntoView = (left: number, right: number, width: number): number => {
  if (left < EDGE) return EDGE - left;
  if (right > width - EDGE) return Math.max(width - EDGE - right, EDGE - left);
  return 0;
};

/**
 * 도구 단추 아래에 펼친 창이 화면 옆으로 잘리지 않게 옮긴다(#2726 표 크기, #2448 셀 테두리).
 * @param size 창의 너비가 바뀌면 달라지는 값
 */
export const useKeepInView = (ref: RefObject<HTMLElement>, size?: unknown) => {
  useLayoutEffect(() => {
    const place = () => {
      const el = ref.current;
      if (!el) return;
      el.style.marginLeft = "0px";
      const { left, right } = el.getBoundingClientRect();
      el.style.marginLeft = `${shiftIntoView(left, right, document.documentElement.clientWidth)}px`;
    };
    place();
    window.addEventListener("resize", place);
    return () => window.removeEventListener("resize", place);
  }, [ref, size]);
};
