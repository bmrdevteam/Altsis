/** 발표의 「스타일」 판. 고르면 모든 쪽을 갈아입힌다(되돌리기 한 번). 판을 열 때만 읽는다. */
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import type { DeckController, TSlide } from "components/deck/deckBundle";
import type { TDeckEngine } from "components/deck/useDeck";
import LookPanel from "./LookPanel";
import { LOOK_IDS, LOOKS, TLookId } from "./looks";
import { dressDeck } from "./render/deckDress";
import style from "./lookPanel.module.scss";

type Props = {
  engine: TDeckEngine;
  deck: DeckController;
  worn: TLookId;
  /** 화면에 입혀 본 스타일. 벗으면 null */
  onTry: (id: TLookId | null) => void;
  onClose: () => void;
};

const THUMB_WIDTH = 146;
/** 그림들 위를 지나가기만 할 때는 만들지 않는다 */
const PAUSE = 120;

const DeckLookPanel = ({ engine: { DeckThumb }, deck, worn, onTry, onClose }: Props) => {
  const { t } = useTranslation("editor");
  const [thumbs, setThumbs] = useState<Partial<Record<TLookId, TSlide>>>({});
  const waiting = useRef<number>();
  const dress = (id: TLookId) => dressDeck(deck.worn(), LOOKS[worn], LOOKS[id]);

  // 판을 열 때의 첫 쪽을 스타일마다 그린다
  useEffect(() => {
    let stopped = false;
    const pages = deck.worn();
    const draw = async () => {
      for (const id of LOOK_IDS) {
        const slide = id === worn ? deck.getState().slides[0] : await deck.fitted(dressDeck(pages, LOOKS[worn], LOOKS[id]));
        if (stopped) return;
        setThumbs((drawn) => ({ ...drawn, [id]: slide }));
      }
    };
    draw().catch(console.error);
    return () => {
      stopped = true;
      window.clearTimeout(waiting.current);
      deck.takeOff();
      onTry(null);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const fail = (error: unknown) => {
    console.error(error);
    onTry(null);
    alert(t("site.look.failed"));
  };
  const tryOn = (id: TLookId | null) => {
    window.clearTimeout(waiting.current);
    deck.takeOff();
    onTry(null);
    if (!id) return;
    waiting.current = window.setTimeout(() => {
      const pages = dress(id);
      onTry(id); // 입고 있던 이름이 먼저 굳어야 판이 그대로 있다
      deck.wear(pages, true).catch(fail);
    }, PAUSE);
  };
  const pick = (id: TLookId) => {
    window.clearTimeout(waiting.current);
    deck
      .wear(dress(id))
      .catch(fail)
      .finally(() => onTry(null));
  };

  return (
    <LookPanel
      ids={LOOK_IDS}
      worn={worn}
      thumb={(id) => (
        <span className={`${style.thumb} ${style.slide}`} aria-hidden>
          {thumbs[id] && <DeckThumb slide={thumbs[id]!} width={THUMB_WIDTH} />}
        </span>
      )}
      onTry={tryOn}
      onPick={pick}
      onClose={onClose}
    />
  );
};

export default DeckLookPanel;
