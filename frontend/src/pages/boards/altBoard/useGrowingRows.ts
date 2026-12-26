import { useEffect, useRef, useState, type RefObject } from "react";

/** 한 번에 더 그리는 행 수. 큰 화면을 두 번 넘게 채운다. */
export const ROW_STEP = 100;

/** 끝이 이만큼 가까워지면 미리 더 그려, 스크롤하는 사람이 빈 곳을 보지 않게 한다 */
const AHEAD = "1200px 0px";

/**
 * 긴 표를 앞에서부터 나눠 그린다. 행이 수천 개면 한 번에 그리는 데만 몇 초가 걸린다.
 * endRef를 붙인 마지막 줄이 화면에 가까워지면 다음 행들을 이어 그린다.
 *
 * @param total 모든 행 수
 * @param key 달라지면 처음부터 다시 나눠 그린다(양식·검색·정렬)
 * @param box 스크롤되는 상자
 * @param all 인쇄처럼 모두 있어야 할 때
 */
export const useGrowingRows = (total: number, key: string, box: RefObject<HTMLElement>, all: boolean) => {
  const [grown, setGrown] = useState({ key, count: ROW_STEP });
  const endRef = useRef<HTMLTableRowElement>(null);
  const count = grown.key === key ? grown.count : ROW_STEP;
  const watches = typeof window !== "undefined" && "IntersectionObserver" in window;
  const shown = all || !watches ? total : Math.min(total, count);

  // 매 그림마다 본다: 표가 나중에 나타나도(보기 전환·불러오기) 마지막 줄을 놓치지 않는다
  const watched = useRef<{ end: Element; shown: number; key: string } | null>(null);
  const observer = useRef<IntersectionObserver | null>(null);
  useEffect(() => {
    const end = endRef.current;
    const last = watched.current;
    if (last && last.end === end && last.shown === shown && last.key === key) return;
    observer.current?.disconnect();
    watched.current = end ? { end, shown, key } : null;
    if (!end) return;
    observer.current = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) setGrown({ key, count: shown + ROW_STEP });
      },
      { root: box.current, rootMargin: AHEAD }
    );
    observer.current.observe(end);
  });
  useEffect(() => () => observer.current?.disconnect(), []);

  return { shown, endRef };
};
