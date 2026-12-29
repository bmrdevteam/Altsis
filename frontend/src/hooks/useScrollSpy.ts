import { useCallback, useEffect, useRef, useState } from "react";

/** 목차를 눌러 스크롤하는 동안은 따라가기를 잠시 멈춘다 (ms) */
const CLICK_LOCK_MS = 800;
/** 화면 위에서 이 비율 지점을 지난 마지막 항목을 "지금 보는 항목"으로 본다 */
const READ_LINE_RATIO = 0.3;

type Options = {
  /** 목차 순서대로의 항목 id */
  ids: string[];
  /** 본문 요소에 붙은 data 속성 이름 (예: "data-question-id") */
  attr: string;
  enabled?: boolean;
};

/**
 * 스크롤 위치에 따라 지금 보고 있는 본문 항목 id를 돌려준다.
 * 스크롤 요소가 무엇이든 따라가도록 문서 전체의 scroll을 capture로 듣는다.
 */
const useScrollSpy = ({ ids, attr, enabled = true }: Options) => {
  const [activeId, setActiveId] = useState<string | null>(null);
  const lockUntilRef = useRef(0);
  const idsKey = ids.join("\u0000");

  useEffect(() => {
    if (!enabled || ids.length === 0) {
      setActiveId(null);
      return;
    }

    let frame = 0;
    const measure = (scroller?: Element | null) => {
      if (Date.now() < lockUntilRef.current) return;
      const elements = ids.map((id) =>
        document.querySelector(`[${attr}="${CSS.escape(id)}"]`)
      );
      const first = elements.find(Boolean);
      // 입력창·목차처럼 본문을 품지 않은 요소의 스크롤은 무시
      if (
        scroller instanceof HTMLElement &&
        scroller !== document.scrollingElement &&
        first &&
        !scroller.contains(first)
      ) {
        return;
      }

      const line = window.innerHeight * READ_LINE_RATIO;
      let current: string | null = null;
      let lastVisible: string | null = null;

      ids.forEach((id, index) => {
        const el = elements[index];
        if (!el) return;
        const rect = el.getBoundingClientRect();
        if (rect.top <= line) current = id;
        if (rect.top < window.innerHeight && rect.bottom > 0) lastVisible = id;
      });

      // 끝까지 내리면 마지막 항목이 읽는 선에 닿지 못해도 그 항목을 고른다
      // (한 번도 내리지 않았으면 맨 위로 본다)
      const atBottom =
        scroller instanceof HTMLElement
          ? scroller.scrollTop > 0 &&
            scroller.scrollTop + scroller.clientHeight >=
              scroller.scrollHeight - 2
          : window.scrollY > 0 &&
            window.innerHeight + window.scrollY >=
              document.documentElement.scrollHeight - 2;
      if (atBottom && lastVisible) current = lastVisible;

      setActiveId(current ?? ids[0]);
    };

    const onScroll = (event: Event) => {
      const target = event.target;
      const scroller =
        target instanceof Element ? target : document.scrollingElement;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => measure(scroller));
    };

    measure(document.scrollingElement);
    document.addEventListener("scroll", onScroll, {
      capture: true,
      passive: true,
    });
    window.addEventListener("resize", onScroll);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener("scroll", onScroll, { capture: true });
      window.removeEventListener("resize", onScroll);
    };
    // idsKey가 ids 내용을 대신한다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [idsKey, attr, enabled]);

  /** 목차에서 고른 항목을 바로 표시하고, 이동하는 동안은 따라가기를 멈춘다 */
  const spyTo = useCallback((id: string) => {
    lockUntilRef.current = Date.now() + CLICK_LOCK_MS;
    setActiveId(id);
  }, []);

  return [activeId, spyTo] as const;
};

export default useScrollSpy;
