/** 말로 쓰기 한 자리: 받기 → 듣기 → 멈춤 → 마침. 들은 말은 부르는 쪽이 제 글에 넣는다. */
import { useCallback, useEffect, useRef, useState } from "react";
import { makeContext, openMicrophone, TMicrophone } from "./microphone";
import { isVoiceKept } from "./voiceLib";
import { beginTurn, loadVoice, TVoiceError } from "./voiceWorker";
import { TBefore, toPieces, TPiece, wordsToText } from "./voiceWords";

export type TVoicePhase =
  | "idle"
  /** 파일을 받거나 모델을 올린다 */
  | "loading"
  | "live"
  | "paused"
  /** 마친 뒤 남은 말을 듣는다 */
  | "ending"
  | "done";

type TLock = { release: () => Promise<void> };

type Listener = {
  /** 다 들은 말 */
  onPieces: (pieces: TPiece[]) => void;
  /** 아직 바뀔 수 있는 말. 비면 지운다 */
  onPartial: (text: string) => void;
};

const ERRORS: readonly string[] = ["denied", "noMic", "download", "failed"];
const errorOf = (error: unknown): TVoiceError => {
  const { message } = error as Error;
  return ERRORS.includes(message) ? (message as TVoiceError) : "failed";
};

/** 한 번에 한 자리만 듣는다. 다른 자리에서 시작하면 앞의 것을 마친다. */
let current: { finish: () => void } | null = null;

const useVoice = (listener: Listener) => {
  const latest = useRef(listener);
  latest.current = listener;
  const [phase, setPhase] = useState<TVoicePhase>("idle");
  /** 처음 쓰는 기기라 파일을 받는 중 */
  const [downloading, setDownloading] = useState(false);
  const [share, setShare] = useState(0);
  const [seconds, setSeconds] = useState(0);
  const [error, setError] = useState<TVoiceError | null>(null);

  /** 지금 소리의 크기(0~1). 자주 바뀌어 화면을 다시 그리지 않게 따로 둔다 */
  const level = useRef(0);
  const at = useRef<TVoicePhase>("idle");
  /** 시작할 때마다 바뀐다. 늦게 끝난 앞의 일이 지금 상태를 건드리지 않게 한다 */
  const run = useRef(0);
  const turn = useRef<ReturnType<typeof beginTurn> | null>(null);
  const mic = useRef<TMicrophone | null>(null);
  const before = useRef<TBefore>(null);
  /** 멈춘 뒤 남은 말을 듣는 일 */
  const tail = useRef<Promise<void> | null>(null);

  const go = useCallback((next: TVoicePhase) => {
    at.current = next;
    setPhase(next);
  }, []);
  const show = useCallback((text: string) => latest.current.onPartial(text), []);
  const closeMic = useCallback(() => {
    mic.current?.close();
    mic.current = null;
    level.current = 0;
  }, []);

  /** 듣던 것을 그치고 남은 말까지 받는다 */
  const settle = useCallback(
    async (waiting: TVoicePhase, next: TVoicePhase) => {
      if (at.current === "idle" || at.current === "done") return;
      if (at.current === "loading") {
        // 받는 중에 그만두었다. 앞서 말한 것이 있으면 그것은 남는다.
        run.current += 1;
        closeMic();
        go(before.current ? next : "idle");
        return;
      }
      if (at.current === "live") {
        closeMic();
        tail.current = turn.current?.end().then(() => show("")) ?? null;
        turn.current = null;
      }
      const mine = run.current;
      go(waiting);
      await tail.current;
      // 기다리는 사이 이어 말하거나 마쳤을 수 있다
      if (run.current === mine && at.current === waiting) go(next);
    },
    [closeMic, go, show],
  );
  const finish = useCallback(() => settle("ending", "done"), [settle]);
  const pause = useCallback(() => settle("paused", "paused"), [settle]);

  const broke = useCallback(
    (reason: TVoiceError) => {
      run.current += 1;
      turn.current?.drop();
      turn.current = null;
      closeMic();
      show("");
      setError(reason);
      go(before.current ? "paused" : "idle");
    },
    [closeMic, go, show],
  );

  const handle = useRef<{ finish: () => void }>({ finish });
  handle.current.finish = () => void finish();

  const start = useCallback(async () => {
    if (at.current === "live" || at.current === "loading" || at.current === "ending") return;
    if (current !== handle.current) current?.finish();
    current = handle.current;
    if (at.current === "idle") {
      before.current = null;
      setSeconds(0);
    }
    setError(null);
    run.current += 1;
    const mine = run.current;
    const live = () => run.current === mine;
    const context = makeContext();
    setShare(0);
    setDownloading(false);
    go("loading");
    try {
      // 마이크부터 묻는다. 막혀 있으면 받을 까닭이 없다.
      const opened = await openMicrophone(
        context,
        (pcm, loud) => {
          if (!live() || at.current !== "live") return;
          level.current = loud;
          turn.current?.hear(pcm);
        },
        () => live() && void pause(),
      );
      if (!live()) {
        opened.close();
        return;
      }
      mic.current = opened;
      const kept = await isVoiceKept();
      if (!live()) return;
      setDownloading(!kept);
      const loaded = loadVoice((done) => live() && setShare(done));
      // 받아 둔 기기에서는 모델이 올라오는 동안 한 말도 듣는다. 처음 받는 동안은 기다린다.
      if (kept) loaded.catch(() => {});
      else await loaded;
      await tail.current;
      if (!live()) return;
      turn.current = beginTurn({
        onError: broke,
        onEvents: (events) =>
          events.forEach((event) => {
            if (event.type === "partial") show(wordsToText([...event.open, ...event.tail]));
            if (event.type !== "commit" || !event.words.length) return;
            const pieces = toPieces(event.words, before.current);
            const last = event.words[event.words.length - 1];
            before.current = { end: last.end, text: last.text };
            latest.current.onPieces(pieces);
          }),
      });
      // 쉬었다 이어 말하면 시간이 0부터 다시 간다. 새 문단으로 시작하게 한다.
      if (before.current) before.current = { ...before.current, end: -60 };
      go("live");
    } catch (failure) {
      if (!live()) return;
      if (context.state !== "closed") void context.close().catch(() => {});
      broke(errorOf(failure));
    }
  }, [broke, go, pause, show]);

  /** 마친 뒤 자리를 치운다 */
  const reset = useCallback(() => {
    run.current += 1;
    turn.current?.drop();
    turn.current = null;
    closeMic();
    show("");
    before.current = null;
    setError(null);
    go("idle");
  }, [closeMic, go, show]);

  useEffect(() => {
    if (phase !== "live") return undefined;
    const timer = setInterval(() => setSeconds((was) => was + 1), 1000);
    // 듣는 동안 휴대폰 화면이 꺼지면 마이크도 꺼진다
    let lock: TLock | null = null;
    let live = true;
    const { wakeLock } = navigator as unknown as { wakeLock?: { request: (type: "screen") => Promise<TLock> } };
    const hold = () => {
      if (document.visibilityState !== "visible") return;
      wakeLock?.request("screen").then(
        (made) => {
          if (live) lock = made;
          else void made.release();
        },
        () => {},
      );
    };
    hold();
    document.addEventListener("visibilitychange", hold);
    return () => {
      live = false;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", hold);
      void lock?.release().catch(() => {});
    };
  }, [phase]);

  useEffect(() => {
    const mine = handle.current;
    return () => {
      run.current += 1;
      turn.current?.drop();
      mic.current?.close();
      if (current === mine) current = null;
    };
  }, []);

  return { phase, share, level, seconds, downloading, error, start, pause, finish, reset };
};

export type TVoice = ReturnType<typeof useVoice>;
export default useVoice;
