import { RefObject, useLayoutEffect } from "react";

const EDGE = 8;

/** 단추에 붙여 펼친 창을 화면 안으로 옮길 거리(px). 넓어서 다 못 들어가면 왼쪽을 맞춘다. */
export const shiftIntoView = (left: number, right: number, width: number): number => {
  if (left < EDGE) return EDGE - left;
  if (right > width - EDGE) return Math.max(width - EDGE - right, EDGE - left);
  return 0;
};

/**
 * 도구 단추 아래에 펼친 창이 화면 옆으로 잘리지 않게 옮긴다(#2726 표 크기, #2448 셀 테두리). 글 도구의 펼침 창이 모두 쓴다.
 * @param size 창의 너비가 바뀌면 달라지는 값
 */
export const useKeepInView = (ref: RefObject<HTMLElement>, size?: unknown) => {
  useLayoutEffect(() => {
    const place = () => {
      const el = ref.current;
      if (!el) return;
      el.style.marginLeft = "0px";
      const { left, width } = el.getBoundingClientRect();
      // 좁은 화면에서는 창을 화면에 붙인다(ribbon.module.scss). 도구 줄을 옆으로 밀면 그만큼 어긋나므로 단추 자리에서 다시 잰다
      const fixed = getComputedStyle(el).position === "fixed";
      const start = fixed && el.parentElement ? el.parentElement.getBoundingClientRect().left : left;
      const shift = shiftIntoView(start, start + width, document.documentElement.clientWidth);
      el.style.marginLeft = `${start - left + shift}px`;
    };
    place();
    window.addEventListener("resize", place);
    return () => window.removeEventListener("resize", place);
  }, [ref, size]);
};
