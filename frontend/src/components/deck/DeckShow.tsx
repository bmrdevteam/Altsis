import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import type { TSlide } from "./deckBundle";
import type { TDeckEngine } from "./useDeck";
import style from "./deck.module.scss";

type Props = { engine: TDeckEngine; slides: readonly TSlide[]; start: number; onClose: (page: number) => void };

const NEXT = ["ArrowRight", "ArrowDown", "PageDown", " ", "Enter"];
const BACK = ["ArrowLeft", "ArrowUp", "PageUp", "Backspace"];

/** 온 화면으로 한 쪽씩 보인다. 누르면 다음 쪽, Esc로 나간다. */
const DeckShow = ({ engine, slides, start, onClose }: Props) => {
  const { t } = useTranslation("editor");
  const { DeckThumb } = engine;
  const root = useRef<HTMLDivElement>(null);
  const [page, setPage] = useState(start);
  const [size, setSize] = useState({ width: window.innerWidth, height: window.innerHeight });
  const latest = useRef({ page, onClose });
  latest.current = { page, onClose };
  const turn = useCallback((step: number) => setPage((now) => Math.max(0, Math.min(slides.length - 1, now + step))), [slides.length]);

  useEffect(() => {
    const close = () => latest.current.onClose(latest.current.page);
    const onKey = (event: KeyboardEvent) => {
      const step = NEXT.includes(event.key) ? 1 : BACK.includes(event.key) ? -1 : 0;
      if (step) turn(step);
      else if (event.key === "Home") setPage(0);
      else if (event.key === "End") setPage(slides.length - 1);
      else if (event.key === "Escape") close();
      event.preventDefault();
      event.stopPropagation();
    };
    const onResize = () => setSize({ width: window.innerWidth, height: window.innerHeight });
    // 온 화면을 브라우저의 방법(Esc·F11)으로 끝내면 발표도 끝낸다
    const onFullscreen = () => !document.fullscreenElement && close();
    window.addEventListener("keydown", onKey, true);
    window.addEventListener("resize", onResize);
    document.addEventListener("fullscreenchange", onFullscreen);
    root.current?.focus();
    root.current?.requestFullscreen?.().catch(() => undefined); // 막혀 있으면 창 크기로 보인다
    return () => {
      window.removeEventListener("keydown", onKey, true);
      window.removeEventListener("resize", onResize);
      document.removeEventListener("fullscreenchange", onFullscreen);
      if (document.fullscreenElement) document.exitFullscreen().catch(() => undefined);
    };
  }, [slides.length, turn]);

  const slide = slides[page];
  const width = Math.min(size.width, (size.height * slide.widthPx) / slide.heightPx);
  return createPortal(
    <div ref={root} className={style.show} role="dialog" aria-modal aria-label={t("slides.show")} tabIndex={-1} onClick={() => turn(1)}>
      <DeckThumb slide={slide} width={width} />
      <button
        type="button"
        onClick={(event) => {
          event.stopPropagation();
          onClose(page);
        }}
      >
        {t("slides.end")}
      </button>
    </div>,
    document.body,
  );
};

export default DeckShow;
