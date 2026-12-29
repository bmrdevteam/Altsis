import { useCallback, useEffect, useRef, useState } from "react";
import type { TSourceMode } from "./editorModes";
import { SOURCES, TSourceContent } from "./sources";

export type TSourceState =
  { status: "loading" } | { status: "ready"; content: TSourceContent } | { status: "failed"; reason: "download" | "format" };

/** 원본 파일을 받아 읽는다. source는 파일마다 다른 열쇠이고, 바뀌면 다시 받는다. */
const useSourceFile = (mode: TSourceMode, source: string, load: () => Promise<ArrayBuffer>): TSourceState & { retry: () => void } => {
  const [state, setState] = useState<TSourceState>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const loadRef = useRef(load);
  loadRef.current = load;

  useEffect(() => {
    let stopped = false;
    const settle = (next: TSourceState) => !stopped && setState(next);
    const fail = (reason: "download" | "format") => (error: unknown) => {
      console.error(error);
      settle({ status: "failed", reason });
    };
    setState({ status: "loading" });
    loadRef
      .current()
      .then(
        (bytes) => SOURCES[mode].fromBytes(bytes).then((content) => settle({ status: "ready", content }), fail("format")),
        fail("download"),
      );
    return () => {
      stopped = true;
    };
  }, [mode, source, attempt]);

  return { ...state, retry: useCallback(() => setAttempt((n) => n + 1), []) };
};

export default useSourceFile;
