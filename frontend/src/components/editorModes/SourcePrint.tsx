import { useCallback, useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import type { TDeckFile } from "components/deck/deckFile";
import DeckView from "components/deck/DeckView";
import type { THwpFile } from "components/hwp/hwpFile";
import HwpPages from "components/hwp/HwpPages";
import type { TBook } from "components/sheetBook/book";
import SheetView from "components/sheetBook/SheetView";
import SiteView, { printSite } from "components/sitePage/SiteView";
import { printArea } from "utils/printArea";
import type { TSourceMode } from "./editorModes";
import type { TSourceContent } from "./sources";
import style from "./editorModes.module.scss";

/** 인쇄 창이 뜨기까지 넉넉한 시간. 그동안의 누름은 인쇄가 끝났다는 뜻이 아니다. */
const OPENING_MS = 1500;

type Props = { mode: TSourceMode; content: TSourceContent; title?: string; onDone: () => void };

/** 고치던 원본을 화면 밖에 읽기로 그려 인쇄한다. 편집 표시가 섞이지 않고, 화면에 보이지 않던 쪽과 줄까지 나온다. */
const SourcePrint = ({ mode, content, title, onDone }: Props) => {
  const box = useRef<HTMLDivElement>(null);
  const stop = useRef<() => void>();
  const latest = useRef({ title, onDone });
  latest.current = { title, onDone };
  useEffect(() => () => stop.current?.(), []);

  const print = useCallback(() => {
    if (stop.current) return;
    const done = () => latest.current.onDone();
    if (mode !== "site") {
      stop.current = () => undefined;
      printArea(box.current, { title: latest.current.title, onComplete: done });
      return;
    }
    // 떼어 놓은 iframe의 인쇄가 끝난 것은 알 수 없다. 인쇄 창이 닫혀야 화면을 다시 만질 수 있으니 그때 치운다.
    const events = ["pointermove", "pointerdown", "keydown"] as const;
    const timer = window.setTimeout(() => events.forEach((name) => window.addEventListener(name, done)), OPENING_MS);
    stop.current = () => {
      window.clearTimeout(timer);
      events.forEach((name) => window.removeEventListener(name, done));
    };
    printSite(box.current);
  }, [mode]);

  useEffect(() => {
    if (mode === "sheet") print();
  }, [mode, print]);

  return createPortal(
    <div ref={box} className={style.printing} data-mode={mode} aria-hidden>
      {mode === "sheet" && <SheetView book={content as TBook} whole />}
      {mode === "slides" && <DeckView file={content as TDeckFile} onReady={print} />}
      {mode === "hwp" && <HwpPages file={content as THwpFile} onReady={print} />}
      {mode === "site" && <SiteView html={content as string} fill onReady={print} />}
    </div>,
    document.body,
  );
};

export default SourcePrint;
