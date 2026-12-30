import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import Svg from "assets/svg/Svg";
import type { DeckController, TDeckState } from "./deckBundle";
import { scrollInList } from "./scrollInList";
import type { TDeckEngine } from "./useDeck";
import style from "./deck.module.scss";

const THUMB_WIDTH = 132;

type Props = { engine: TDeckEngine; state: TDeckState; deck: DeckController };

/** 왼쪽의 쪽 목록. 끌어서 차례를 바꾼다. */
const DeckPages = ({ engine, state, deck }: Props) => {
  const { t } = useTranslation("editor");
  const { DeckThumb } = engine;
  const list = useRef<HTMLOListElement>(null);
  const [dragged, setDragged] = useState<number | null>(null);
  const [over, setOver] = useState<number | null>(null);
  const { slides, page } = state;
  /** 목록에서 글쇠로 옮기거나 지웠다. 다음 글쇠도 받게 초점이 지금 쪽을 따라간다. */
  const byKey = useRef(false);

  useEffect(() => {
    const row = list.current?.children[page];
    scrollInList(list.current, row);
    if (byKey.current) row?.querySelector("button")?.focus({ preventScroll: true });
    byKey.current = false;
  }, [page, slides]);

  const drop = () => {
    if (dragged !== null && over !== null) deck.movePage(dragged, over);
    setDragged(null);
    setOver(null);
  };
  return (
    <ol ref={list} className={style.list} aria-label={t("slides.pages")}>
      {slides.map((slide, index) => (
        <li
          key={slide.partPath}
          data-over={(dragged !== null && over === index && over !== dragged && (over > dragged ? "after" : "before")) || undefined}
          draggable
          onDragStart={(event) => {
            event.dataTransfer.effectAllowed = "move";
            event.dataTransfer.setData("text/plain", String(index + 1));
            setDragged(index);
          }}
          onDragOver={(event) => {
            if (dragged === null) return;
            event.preventDefault();
            setOver(index);
          }}
          onDrop={(event) => {
            event.preventDefault();
            drop();
          }}
          onDragEnd={() => {
            setDragged(null);
            setOver(null);
          }}
        >
          <span>{index + 1}</span>
          <button
            type="button"
            className={style.thumb}
            aria-current={index === page ? "page" : undefined}
            aria-label={String(index + 1)}
            onClick={() => deck.goTo(index)}
            onKeyDown={(event) => {
              const to = { ArrowDown: index + 1, ArrowUp: index - 1 }[event.key];
              if (to === undefined && event.key !== "Delete") return;
              event.preventDefault();
              if (to === undefined ? slides.length < 2 : !slides[to]) return;
              byKey.current = true;
              if (to === undefined) deck.removePage(index);
              else deck.goTo(to);
            }}
          >
            <DeckThumb slide={slide} width={THUMB_WIDTH} />
          </button>
          {index === page && (
            <span className={style.pageTools}>
              <button type="button" title={t("site.copy")} aria-label={t("site.copy")} onClick={() => deck.duplicatePage(index)}>
                <Svg type="copy" width="14px" height="14px" />
              </button>
              {slides.length > 1 && (
                <button type="button" title={t("site.remove")} aria-label={t("site.remove")} onClick={() => deck.removePage(index)}>
                  <Svg type="trash" width="14px" height="14px" />
                </button>
              )}
            </span>
          )}
        </li>
      ))}
    </ol>
  );
};

export default DeckPages;
