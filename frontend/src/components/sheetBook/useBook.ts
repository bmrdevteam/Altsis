import { useCallback, useEffect, useRef, useState } from "react";
import type { TBook } from "./book";
import { bookFromBytes } from "./bookFile";

export type TBookState = { status: "loading" } | { status: "ready"; book: TBook } | { status: "failed"; reason: "download" | "format" };

/** 시트 파일을 받아 읽는다. source는 파일마다 다른 열쇠이고, 바뀌면 다시 받는다. */
const useBook = (source: string, load: () => Promise<ArrayBuffer>): TBookState & { retry: () => void } => {
  const [state, setState] = useState<TBookState>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const loadRef = useRef(load);
  loadRef.current = load;

  useEffect(() => {
    let stopped = false;
    const settle = (next: TBookState) => !stopped && setState(next);
    setState({ status: "loading" });
    loadRef
      .current()
      .then(
        (bytes) =>
          bookFromBytes(bytes).then(
            (book) => settle({ status: "ready", book }),
            (error) => {
              console.error(error);
              settle({ status: "failed", reason: "format" });
            }
          ),
        (error) => {
          console.error(error);
          settle({ status: "failed", reason: "download" });
        }
      );
    return () => {
      stopped = true;
    };
  }, [source, attempt]);

  return { ...state, retry: useCallback(() => setAttempt((n) => n + 1), []) };
};

export default useBook;
