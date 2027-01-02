import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import type { Deck, TGoal } from "./deckBundle";
import DeckPresenter, { openPresenter, TPresenterWindow } from "./DeckPresenter";
import RecordFace from "./record/RecordFace";
import RecordResult from "./record/RecordResult";
import RecordTools from "./record/RecordTools";
import useRecording from "./record/useRecording";
import type { TDeckEngine } from "./useDeck";
import style from "./deck.module.scss";

type Props = { engine: TDeckEngine; deck: Deck; start: number; onClose: (page: number) => void };

const NEXT = ["ArrowRight", "ArrowDown", "PageDown", " ", "Enter"];
const BACK = ["ArrowLeft", "ArrowUp", "PageUp", "Backspace"];
/** 쪽이 바뀌는 움직임의 길이. deck.module.scss의 turn-*과 같다 */
const TURN_MS = 500;

/** 온 화면으로 한 쪽씩 보인다. 누르면 다음 쪽, Esc로 나간다. */
const DeckShow = ({ engine, deck, start, onClose }: Props) => {
  const { t } = useTranslation("editor");
  const { DeckThumb } = engine;
  const { slides } = deck;
  const root = useRef<HTMLDivElement>(null);
  const screen = useRef<HTMLDivElement>(null);
  const [page, setPage] = useState(start);
  /** 물러나는 쪽. 앞으로 넘길 때만 움직인다. */
  const [leaving, setLeaving] = useState<number | null>(null);
  const [size, setSize] = useState({ width: window.innerWidth, height: window.innerHeight });
  const [wide, setWide] = useState(false);
  const [shrunk, setShrunk] = useState(false);
  const [presenter, setPresenter] = useState<TPresenterWindow | null>(null);
  const fill = () => root.current?.requestFullscreen?.().catch(() => undefined); // 막혀 있으면 창 크기로 보인다
  const recording = useRecording({
    screen,
    page: slides[page],
    // 묻는 창이 온 화면을 풀었으면 다시 채운다. 브라우저가 막으면 「전체 화면」 단추를 둔다
    onAsked: () => {
      if (!document.fullscreenElement && !latest.current.presenter) root.current?.requestFullscreen?.().catch(() => setShrunk(true));
    },
  });
  /** 녹화하다 끝냈다. 영상을 저장하거나 버리면 발표도 끝난다 */
  const ending = useRef(false);
  const leave = () => {
    if (recording.busy) {
      ending.current = true;
      recording.finish();
    } else onClose(page);
  };
  const latest = useRef({ page, leave, presenter, recording });
  latest.current = { page, leave, presenter, recording };
  /** 발표자 화면을 여느라 온 화면을 푸는 중 */
  const opening = useRef(false);

  const goTo = useCallback(
    (next: number) => {
      const to = Math.max(0, Math.min(slides.length - 1, next));
      const from = latest.current.page;
      if (to === from) return;
      setLeaving(to > from && deck.facts(to).turn !== "none" ? from : null);
      setPage(to);
    },
    [deck, slides.length],
  );
  const turn = useCallback((step: number) => goTo(latest.current.page + step), [goTo]);
  const onKey = useCallback(
    (event: KeyboardEvent) => {
      // 영상의 이름을 쓰거나 다시 보는 중이다
      if (latest.current.recording.film) return;
      // 단추에 초점이 있으면 그 단추를 누른 것이다
      if ((event.key === "Enter" || event.key === " ") && (event.target as Element | null)?.closest?.("button")) return;
      const step = NEXT.includes(event.key) ? 1 : BACK.includes(event.key) ? -1 : 0;
      if (step) turn(step);
      else if (event.key === "Home") goTo(0);
      else if (event.key === "End") goTo(slides.length - 1);
      else if (event.key === "Escape") latest.current.leave();
      else if (event.key === "Tab") return;
      event.preventDefault();
      event.stopPropagation();
    },
    [goTo, slides.length, turn],
  );

  useEffect(() => {
    if (leaving === null) return undefined;
    const timer = window.setTimeout(() => setLeaving(null), TURN_MS);
    return () => window.clearTimeout(timer);
  }, [leaving, page]);

  useEffect(() => {
    const onResize = () => setSize({ width: window.innerWidth, height: window.innerHeight });
    // 온 화면을 브라우저의 방법(Esc·F11)으로 끝내면 발표도 끝낸다. 발표자 화면을 띄우면 브라우저가 스스로 온 화면을 푼다.
    const onFullscreen = () => {
      setWide(!!document.fullscreenElement);
      const { presenter: apart, recording: now, leave: end } = latest.current;
      if (!document.fullscreenElement && !apart && !opening.current && !now.asking.current && !now.film) end();
    };
    window.addEventListener("keydown", onKey, true);
    window.addEventListener("resize", onResize);
    document.addEventListener("fullscreenchange", onFullscreen);
    root.current?.focus();
    void fill();
    return () => {
      window.removeEventListener("keydown", onKey, true);
      window.removeEventListener("resize", onResize);
      document.removeEventListener("fullscreenchange", onFullscreen);
      latest.current.presenter?.view.close();
      if (document.fullscreenElement) document.exitFullscreen().catch(() => undefined);
    };
  }, [onKey]);

  // 영상을 저장하고 버릴 때 브라우저가 묻는 창이 뜬다. 온 화면이면 그때 풀리므로 먼저 푼다.
  const { film } = recording;
  useEffect(() => {
    if (film && document.fullscreenElement) document.exitFullscreen().catch(() => undefined);
  }, [film]);
  const closeFilm = () => {
    recording.clear();
    if (ending.current) onClose(page);
    else if (!presenter) void fill();
  };

  /** 온 화면에서 열면 맥의 크롬이 새 창을 탭으로 붙여 발표를 가린다. 온 화면을 먼저 풀고 연다. */
  const present = async () => {
    if (opening.current) return;
    opening.current = true;
    if (document.fullscreenElement) await document.exitFullscreen().catch(() => undefined);
    opening.current = false;
    if (!root.current) return;
    const opened = openPresenter(t("slides.presenter"));
    latest.current.presenter = opened;
    setPresenter(opened);
    if (!opened) void fill();
  };
  const follow = (goal: TGoal) => {
    if ("page" in goal) goTo(goal.page);
    else window.open(goal.url, "_blank", "noopener");
  };
  const slide = slides[page];
  const width = Math.min(size.width, (size.height * slide.widthPx) / slide.heightPx);
  const scale = width / slide.widthPx;
  const { turn: moving, links } = deck.facts(page);
  const result = film && <RecordResult film={film} title={deck.title()} onClose={closeFilm} />;

  return createPortal(
    <div
      ref={root}
      className={style.show}
      role="dialog"
      aria-modal
      aria-label={t("slides.show")}
      tabIndex={-1}
      onClick={() => (recording.phase === "choosing" ? recording.cancel() : turn(1))}
    >
      <div ref={screen} className={style.screen} style={{ width, height: slide.heightPx * scale }}>
        {leaving !== null && (
          <div key={leaving} data-page data-leaving={moving}>
            <DeckThumb slide={slides[leaving]} width={width} />
          </div>
        )}
        <div key={page} data-page data-turn={leaving === null ? undefined : moving}>
          <DeckThumb slide={slide} width={width} />
          {links.map(({ id, goal }) => {
            const box = slide.nodes.find(({ sourceId }) => sourceId === id)?.box;
            return (
              box && (
                <button
                  key={id}
                  type="button"
                  className={style.link}
                  aria-label={"page" in goal ? t("slides.linkPage", { n: goal.page + 1 }) : goal.url}
                  style={{ left: box.x * scale, top: box.y * scale, width: box.w * scale, height: box.h * scale }}
                  onClick={(event) => {
                    event.stopPropagation();
                    follow(goal);
                  }}
                />
              )
            );
          })}
        </div>
        <RecordFace recording={recording} />
      </div>
      {recording.busy && !presenter && (
        <div onClick={(event) => event.stopPropagation()}>
          <RecordTools recording={recording} place="show" />
        </div>
      )}
      <div className={style.showTools} onClick={(event) => event.stopPropagation()}>
        {!recording.busy && !presenter && <RecordTools recording={recording} place="show" />}
        {(presenter || shrunk) && !wide && (
          <button type="button" onClick={() => void fill()}>
            {t("doc.fullscreen")}
          </button>
        )}
        {!presenter && (
          <button
            type="button"
            className={style.presenting}
            onClick={() => void present()}
          >
            {t("slides.presenter")}
          </button>
        )}
        <button type="button" onClick={leave}>
          {t("slides.end")}
        </button>
      </div>
      {!presenter && result && <div onClick={(event) => event.stopPropagation()}>{result}</div>}
      {presenter && (
        <DeckPresenter
          to={presenter}
          engine={engine}
          deck={deck}
          page={page}
          onTurn={turn}
          onKey={onKey}
          tools={<RecordTools recording={recording} place="desk" />}
          layer={result}
          onClose={() => {
            latest.current.presenter = null;
            setPresenter(null);
          }}
        />
      )}
    </div>,
    document.body,
  );
};

export default DeckShow;
