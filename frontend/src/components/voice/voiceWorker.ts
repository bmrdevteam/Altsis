/**
 * 말을 글로 바꾸는 일꾼 하나를 앱 전체가 함께 쓴다(메모리 120MB쯤). 소리는 이 기기 밖으로 나가지 않는다.
 * 한동안 쓰지 않으면 내려놓는다. 받아 둔 파일은 브라우저에 남아 다시 받지 않는다.
 */
import { isLiteDevice, voiceFiles, WORKER_URL } from "./voiceLib";
import type { TVoiceEvent } from "./voiceWords";

export type TVoiceError = "denied" | "noMic" | "download" | "failed";

type TMessage =
  | { type: "progress"; done: number; total: number }
  | { type: "ready" }
  | { type: "events"; turn: number; events: TVoiceEvent[] }
  | { type: "stopped"; turn: number }
  | { type: "error"; code: TVoiceError };

export type TTurn = {
  onEvents: (events: TVoiceEvent[]) => void;
  onError: (error: TVoiceError) => void;
};

const REST_MS = 5 * 60_000;

let worker: Worker | null = null;
let ready: Promise<void> | null = null;
let turns = 0;
let rest: ReturnType<typeof setTimeout> | undefined;
/** 아직 말이 올 수 있는 차례. 마친 차례의 남은 말과 새 차례가 겹칠 수 있다 */
const open = new Map<number, TTurn & { stopped?: () => void }>();

const letGo = () => {
  worker?.terminate();
  worker = null;
  ready = null;
};
const restLater = () => {
  clearTimeout(rest);
  rest = setTimeout(letGo, REST_MS);
};

const broke = (error: TVoiceError) => {
  letGo();
  const left = Array.from(open.values());
  open.clear();
  left.forEach(({ stopped, onError }) => {
    stopped?.();
    onError(error);
  });
};

/** 파일을 받고 모델을 올린다. 이미 올라 있으면 곧바로 끝난다. */
export const loadVoice = (onProgress?: (share: number) => void): Promise<void> => {
  clearTimeout(rest);
  if (ready && !onProgress) return ready;
  if (!worker) {
    worker = new Worker(WORKER_URL);
    ready = null;
  }
  const mine = worker;
  const listen = (take: (message: TMessage) => void) => {
    const on = ({ data }: MessageEvent<TMessage>) => take(data);
    mine.addEventListener("message", on);
    return () => mine.removeEventListener("message", on);
  };
  if (!ready) {
    listen((message) => {
      if (message.type === "events") open.get(message.turn)?.onEvents(message.events);
      if (message.type === "stopped") {
        open.get(message.turn)?.stopped?.();
        open.delete(message.turn);
        if (!open.size) restLater();
      }
      if (message.type === "error" && worker === mine) broke(message.code);
    });
    ready = new Promise((resolve, reject) => {
      const off = listen((message) => {
        if (message.type === "ready") {
          off();
          resolve();
        }
        if (message.type === "error") {
          off();
          reject(new Error(message.code));
        }
      });
      mine.onerror = () => {
        if (worker === mine) broke("download");
        reject(new Error("download"));
      };
    });
    mine.postMessage({ type: "load", files: voiceFiles(), lite: isLiteDevice() });
  }
  if (!onProgress) return ready;
  const off = listen((message) => message.type === "progress" && onProgress(message.total ? message.done / message.total : 0));
  return ready.finally(off);
};

/** 듣기를 시작한다. 모델이 올라오는 동안 보낸 소리도 차례대로 듣는다. */
export const beginTurn = (turn: TTurn) => {
  turns += 1;
  const id = turns;
  open.set(id, turn);
  worker?.postMessage({ type: "start", turn: id });
  return {
    hear: (pcm: Float32Array) => {
      if (open.has(id)) worker?.postMessage({ type: "audio", pcm }, [pcm.buffer]);
    },
    /** 남은 말까지 다 들은 뒤 끝난다 */
    end: () =>
      new Promise<void>((resolve) => {
        if (!open.has(id) || !worker) {
          resolve();
          return;
        }
        open.set(id, { ...turn, stopped: resolve });
        worker.postMessage({ type: "stop", turn: id });
      }),
    /** 남은 말을 버린다 */
    drop: () => {
      if (!open.delete(id)) return;
      worker?.postMessage({ type: "drop", turn: id });
      if (!open.size) restLater();
    },
  };
};
