import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import type { Deck } from "./deckBundle";
import type { TDeckEngine } from "./useDeck";
import style from "./presenter.module.scss";

const TICK_MS = 1000;
const GAP = 16;
const NOW_PART = 0.62;

/** 발표자 화면을 새 창으로 연다. 이 창은 청중이 보는 화면으로 남는다. 막혀 있으면 null */
export const openPresenter = (title: string): Window | null => {
  const opened = window.open("", "altsis-presenter", "popup,width=1000,height=640");
  if (!opened) return null;
  const { document: page } = opened;
  page.title = title;
  page.head.querySelectorAll("style, link").forEach((old) => old.remove());
  document.head.querySelectorAll('style, link[rel="stylesheet"]').forEach((sheet) => page.head.appendChild(page.importNode(sheet, true)));
  Array.from(document.documentElement.attributes).forEach(({ name, value }) => page.documentElement.setAttribute(name, value));
  page.body.className = document.body.className;
  page.body.replaceChildren();
  return opened;
};

const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;

type Props = {
  to: Window;
  engine: TDeckEngine;
  deck: Deck;
  page: number;
  onTurn: (step: number) => void;
  onKey: (event: KeyboardEvent) => void;
  onClose: () => void;
};

/** 발표자만 보는 창: 지금 쪽과 다음 쪽, 메모, 지난 시간 */
const DeckPresenter = ({ to, engine, deck, page, onTurn, onKey, onClose }: Props) => {
  const { t } = useTranslation("editor");
  const { DeckThumb } = engine;
  const [since] = useState(() => Date.now());
  const [now, setNow] = useState(since);
  const [width, setWidth] = useState(to.innerWidth);
  const latest = useRef(onClose);
  latest.current = onClose;

  useEffect(() => {
    const timer = window.setInterval(() => {
      if (to.closed) latest.current();
      else setNow(Date.now());
    }, TICK_MS);
    return () => window.clearInterval(timer);
  }, [to]);
  useEffect(() => {
    const onResize = () => setWidth(to.innerWidth);
    to.addEventListener("resize", onResize);
    to.addEventListener("keydown", onKey, true);
    return () => {
      to.removeEventListener("resize", onResize);
      to.removeEventListener("keydown", onKey, true);
    };
  }, [to, onKey]);

  const { slides } = deck;
  const next = slides[page + 1];
  const room = Math.max(200, width - GAP * 3);
  return createPortal(
    // 새 창이어도 React에서는 발표 화면의 안쪽이다. 막지 않으면 누를 때마다 발표 화면이 다음 쪽으로 또 넘긴다.
    <div className={style.presenter} onClick={(event) => event.stopPropagation()}>
      <header>
        <span role="timer">{clock(Math.floor((now - since) / 1000))}</span>
        <span>
          {page + 1} / {slides.length}
        </span>
        <button type="button" disabled={page === 0} onClick={() => onTurn(-1)}>
          {t("slides.back")}
        </button>
        <button type="button" disabled={!next} onClick={() => onTurn(1)}>
          {t("slides.next")}
        </button>
      </header>
      <div className={style.pages}>
        <DeckThumb slide={slides[page]} width={Math.round(room * NOW_PART)} />
        {next ? <DeckThumb slide={next} width={Math.round(room * (1 - NOW_PART))} /> : <p>{t("slides.last")}</p>}
      </div>
      <p className={style.notes}>{deck.facts(page).notes}</p>
    </div>,
    to.document.body,
  );
};

export default DeckPresenter;
