import { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { useTranslation } from "react-i18next";
import Svg from "assets/svg/Svg";
import type { TSlide } from "./deckBundle";
import DeckCover from "./DeckCover";
import type { TDeckFile } from "./deckFile";
import DeckShow from "./DeckShow";
import useDeck, { TDeckEngine } from "./useDeck";
import useSize from "./useSize";
import style from "./deck.module.scss";

/** 읽어 주는 글: 뽑은 글에서 제목·목록·표의 표시를 뗀다 */
export const spoken = (text: string) =>
  text
    .split("\n")
    .filter((line) => !/^\s*\|[\s|:-]*$/.test(line))
    .map((line) =>
      /^\s*\|/.test(line)
        ? line.split("|").map((cell) => cell.trim()).filter(Boolean).join(", ")
        : line.replace(/^\s*(#+|-)\s+/, ""),
    )
    .join("\n");

type PageProps = {
  engine: TDeckEngine;
  slide: TSlide;
  width: number;
  label: string;
  all: boolean;
};

/** 한 쪽. 화면 가까이 왔을 때 그린다. */
const Page = ({ engine, slide, width, label, all }: PageProps) => {
  const { DeckThumb } = engine;
  const box = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);
  useEffect(() => {
    if (!box.current) return undefined;
    const observer = new IntersectionObserver((entries) => entries.some((entry) => entry.isIntersecting) && setNear(true), {
      rootMargin: "800px 0px",
    });
    observer.observe(box.current);
    return () => observer.disconnect();
  }, []);
  return (
    <div ref={box} className={style.page} role="img" aria-label={label} style={{ aspectRatio: `${slide.widthPx} / ${slide.heightPx}` }}>
      {(near || all) && width > 0 && <DeckThumb slide={slide} width={width} />}
    </div>
  );
};

type Props = {
  file: TDeckFile;
  /** 모든 쪽을 인쇄할 준비가 끝났다 */
  onReady?: () => void;
};

/** 발표를 읽는 칸: 쪽을 위에서 아래로 늘어놓는다 */
const DeckView = ({ file, onReady }: Props) => {
  const { t } = useTranslation("editor");
  const { retry, ...state } = useDeck(file);
  const [box, { width }] = useSize<HTMLDivElement>();
  const [showing, setShowing] = useState(false);
  const [printing, setPrinting] = useState(false);
  const ready = useRef(onReady);
  ready.current = onReady;
  const engine = state.status === "ready" ? state.engine : null;
  const deck = state.status === "ready" ? state.deck : null;

  useEffect(() => {
    if (!engine || !deck) return undefined;
    // 인쇄할 때는 아직 보지 않은 쪽까지 모두 그린다. 그때는 그림을 기다릴 수 없어 미리 읽어 둔다.
    let closed = false;
    engine
      .warmImages(deck.slides)
      .catch(() => undefined)
      .then(() => !closed && ready.current?.());
    const onPrint = () => {
      flushSync(() => setPrinting(true));
      engine.drawNow();
    };
    window.addEventListener("beforeprint", onPrint);
    return () => {
      closed = true;
      window.removeEventListener("beforeprint", onPrint);
      deck.dispose();
    };
  }, [engine, deck]);

  if (!engine || !deck) return <DeckCover failed={state.status === "failed"} onRetry={retry} />;
  const texts = deck.texts();
  return (
    <div className={style.view}>
      <button type="button" className={style.start} onClick={() => setShowing(true)}>
        <Svg type="play" width="16px" height="16px" />
        {t("slides.show")}
      </button>
      <div ref={box} className={style.pages}>
        {deck.slides.map((slide, index) => (
          <Page
            key={slide.partPath}
            engine={engine}
            slide={slide}
            width={width}
            label={spoken(texts[index]) || String(index + 1)}
            all={printing}
          />
        ))}
      </div>
      {showing && <DeckShow engine={engine} deck={deck} start={0} onClose={() => setShowing(false)} />}
    </div>
  );
};

export default DeckView;
