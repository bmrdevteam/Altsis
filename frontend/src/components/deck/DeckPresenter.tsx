import { ReactNode, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import type { Deck } from "./deckBundle";
import type { TDeckEngine } from "./useDeck";
import style from "./presenter.module.scss";

const TICK_MS = 1000;
const GAP = 16;
const NOW_PART = 0.62;

export type TPresenterWindow = {
  view: Window;
  /** 옮겨 적은 스타일 파일을 다 받는 일. 받을 것이 없으면 null */
  styling: Promise<unknown> | null;
};

/** 받지 못해도 끝난 것이다. 꾸밈이 없어도 발표는 이어 간다 */
const arrival = (file: HTMLLinkElement) =>
  new Promise((resolve) => {
    file.addEventListener("load", resolve);
    file.addEventListener("error", resolve);
  });

/** 발표자 화면을 새 창으로 연다. 이 창은 청중이 보는 화면으로 남는다. 막혀 있으면 null */
export const openPresenter = (title: string): TPresenterWindow | null => {
  const opened = window.open("", "altsis-presenter", "popup,width=1000,height=640");
  if (!opened) return null;
  const { document: page } = opened;
  page.title = title;
  page.head.querySelectorAll("style, link").forEach((old) => old.remove());
  const sheets = Array.from(document.head.querySelectorAll<HTMLStyleElement | HTMLLinkElement>('style, link[rel="stylesheet"]')).map((sheet) => page.importNode(sheet, true));
  const files = sheets.filter((sheet): sheet is HTMLLinkElement => sheet.localName === "link");
  const styling = files.length ? Promise.all(files.map(arrival)) : null;
  page.head.append(...sheets);
  Array.from(document.documentElement.attributes).forEach(({ name, value }) => page.documentElement.setAttribute(name, value));
  page.body.className = document.body.className;
  page.body.replaceChildren();
  return { view: opened, styling };
};

const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;

type Props = {
  to: TPresenterWindow;
  engine: TDeckEngine;
  deck: Deck;
  page: number;
  onTurn: (step: number) => void;
  onKey: (event: KeyboardEvent) => void;
  onClose: () => void;
  /** 머리줄의 녹화 단추 */
  tools?: ReactNode;
  /** 위에 띄우는 창 */
  layer?: ReactNode;
};

/** 발표자만 보는 창: 지금 쪽과 다음 쪽, 메모, 지난 시간 */
const DeckPresenter = ({ to: { view: to, styling }, engine, deck, page, onTurn, onKey, onClose, tools, layer }: Props) => {
  const { t } = useTranslation("editor");
  const { DeckThumb } = engine;
  const [since] = useState(() => Date.now());
  const [now, setNow] = useState(since);
  const [width, setWidth] = useState(to.innerWidth);
  const [styled, setStyled] = useState(!styling);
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

  useEffect(() => {
    let live = true;
    void styling?.then(() => live && setStyled(true));
    return () => {
      live = false;
    };
  }, [styling]);

  // 꾸밈 없는 화면이 잠깐 비치지 않게 스타일을 받은 뒤에 그린다
  if (!styled) return null;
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
        {tools}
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
      {layer}
    </div>,
    to.document.body,
  );
};

export default DeckPresenter;
