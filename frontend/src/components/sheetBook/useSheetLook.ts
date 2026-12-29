import { RefObject, useCallback, useEffect, useRef, useState } from "react";
import i18n from "i18n";
import { wornLook } from "components/samples/docWorn";
import type { TLookId } from "components/samples/looks";
import { sheetsOf, styleOf, TBook, TBookCell } from "./book";
import type { TBookEngine } from "./bookEngine";
import type { TRestyledSheet } from "./sheetRestyle";

/** 칸이 지금 쓰는 모양만 본다(책에는 쓰지 않게 된 모양도 남는다) */
const wornBook = (book: TBook) => {
  const used = new Set<TBookCell["s"]>();
  sheetsOf(book).forEach(({ cellData }) =>
    Object.values(cellData).forEach((row) => Object.values(row ?? {}).forEach((cell) => cell?.s && used.add(cell.s))),
  );
  return wornLook(JSON.stringify(Array.from(used, (s) => styleOf(book, { s }))));
};
/** 고친 뒤 이만큼 쉬면 스타일을 다시 알아본다(되돌리기로 앞의 스타일이 될 수 있다) */
const REST = 500;

type Props = {
  book: TBook;
  engine: RefObject<TBookEngine | null>;
  ready: boolean;
};

/** 시트가 입은 스타일과 「스타일」 판. 입혀 보는 동안에는 엔진 위에 읽는 표를 덮는다(쓰던 시트는 건드리지 않는다). */
const useSheetLook = ({ book, engine, ready }: Props) => {
  const [worn, setWorn] = useState<TLookId | null>(null);
  /** 판을 열 때의 책 */
  const [shown, setShown] = useState<TBook | null>(null);
  const [trial, setTrial] = useState<{ id: TLookId; book: TBook } | null>(null);
  const timer = useRef<number>();
  /** 스타일이 없는 시트는 고칠 때마다 살피지 않는다 */
  const styled = useRef(false);

  useEffect(() => {
    const found = ready ? wornBook(book) : null;
    styled.current = !!found;
    setWorn(found);
    setShown(null);
    setTrial(null);
    return () => window.clearTimeout(timer.current);
  }, [book, ready]);

  const recheck = useCallback(() => {
    if (!styled.current) return;
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => engine.current && setWorn(wornBook(engine.current.peek().book)), REST);
  }, [engine]);

  /** 스타일을 입힌 뒤 바로 알아본다. 없던 시트에 입혔을 수도 있다 */
  const reread = () => {
    const found = engine.current ? wornBook(engine.current.peek().book) : null;
    styled.current = !!found;
    setWorn(found);
  };

  /** 보고 있는 시트 하나만 담은 책 */
  const front = (): TBook | null => {
    const now = engine.current?.peek();
    return now ? { ...now.book, sheetOrder: [now.active] } : null;
  };
  const close = () => {
    setShown(null);
    setTrial(null);
  };
  const tryOn = (id: TLookId | null, dress: ((now: TBook) => TBook) | null) => {
    const now = id && dress && front();
    setTrial(now ? { id: id!, book: dress!(now) } : null);
  };
  const pick = async (dress: (now: TBook) => TRestyledSheet[]) => {
    const { current } = engine;
    if (!current) return;
    try {
      await current.restyle(dress(await current.read()));
      reread();
    } catch (error) {
      console.error(error);
      alert(i18n.t("editor:site.look.failed"));
    }
  };
  return {
    worn,
    shown,
    trial,
    recheck,
    reread,
    tryOn,
    pick,
    close,
    toggle: () => (shown ? close() : setShown(front())),
  };
};

export default useSheetLook;
