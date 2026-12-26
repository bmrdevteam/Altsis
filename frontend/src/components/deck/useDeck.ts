import { useCallback, useEffect, useState } from "react";
import type { Deck } from "./deckBundle";
import { loadDeckEngine, openDeck, TDeckFile } from "./deckFile";

export type TDeckEngine = Awaited<ReturnType<typeof loadDeckEngine>>;
type TState = { status: "loading" | "failed" } | { status: "ready"; engine: TDeckEngine; deck: Deck };

/** 발표를 연다. 다른 파일로 바뀌면 새로 연다. 연 발표는 쓰는 쪽에서 닫는다. */
const useDeck = (file: TDeckFile): TState & { retry: () => void } => {
  const [state, setState] = useState<TState>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let stopped = false;
    setState({ status: "loading" });
    Promise.all([loadDeckEngine(), openDeck(file)])
      .then(([engine, deck]) => (stopped ? deck.dispose() : setState({ status: "ready", engine, deck })))
      .catch((error) => {
        console.error(error);
        if (!stopped) setState({ status: "failed" });
      });
    return () => {
      stopped = true;
    };
  }, [file, attempt]);
  return { ...state, retry: useCallback(() => setAttempt((n) => n + 1), []) };
};

export default useDeck;
