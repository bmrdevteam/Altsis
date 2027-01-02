/** 그리는 캔버스와 마이크 소리를 한 영상 파일로 만든다 */
import { AUDIO_BITS, VIDEO_BITS } from "./videoFormat";

/** 가만히 있는 쪽도 이만큼 다시 그린다. 그래야 소리만 이어지고 그림이 끊긴 파일이 되지 않는다 */
const FRAMES = 15;
const PART_MS = 1000;

export type TFilm = {
  blob: Blob;
  /** 첫 장면. 드라이브의 작은 그림이 된다 */
  cover: HTMLCanvasElement;
};

export type TFilming = {
  hold: () => void;
  resume: () => void;
  /** 멈춘 때를 뺀 길이(초) */
  seconds: () => number;
  finish: () => void;
  /** 마치면 오는 영상. 브라우저가 스스로 멈춰도 그때까지의 것이 온다 */
  film: Promise<TFilm>;
};

type Options = {
  type: string;
  frame: { width: number; height: number };
  paint: (context: CanvasRenderingContext2D) => void;
  sound: MediaStream | null;
};

const copyOf = (canvas: HTMLCanvasElement) => {
  const copy = document.createElement("canvas");
  Object.assign(copy, { width: canvas.width, height: canvas.height });
  copy.getContext("2d")?.drawImage(canvas, 0, 0);
  return copy;
};

export const closeStream = (stream: MediaStream | null) => stream?.getTracks().forEach((track) => track.stop());

export const startFilm = ({ type, frame, paint, sound }: Options): TFilming => {
  const canvas = document.createElement("canvas");
  Object.assign(canvas, frame);
  const context = canvas.getContext("2d");
  if (!context) throw new Error("NO_CANVAS");
  paint(context);
  const cover = copyOf(canvas);

  const stream = canvas.captureStream();
  sound?.getAudioTracks().forEach((track) => stream.addTrack(track));
  const recorder = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: VIDEO_BITS, audioBitsPerSecond: AUDIO_BITS });
  const parts: Blob[] = [];
  let past = 0;
  let since = performance.now();
  const finish = () => {
    if (recorder.state !== "inactive") recorder.stop();
  };
  const film = new Promise<TFilm>((resolve) => {
    recorder.ondataavailable = ({ data }) => {
      if (data.size) parts.push(data);
    };
    recorder.onerror = finish;
    recorder.onstop = () => {
      window.clearInterval(timer);
      closeStream(stream);
      resolve({ blob: new Blob(parts, { type: type.split(";")[0] }), cover });
    };
  });
  recorder.start(PART_MS);
  // 발표자 화면이 앞에 있으면 requestAnimationFrame은 멈출 수 있다
  const timer = window.setInterval(() => paint(context), 1000 / FRAMES);

  const isOn = () => recorder.state === "recording";
  return {
    hold: () => {
      if (!isOn()) return;
      past += performance.now() - since;
      recorder.pause();
    },
    resume: () => {
      if (recorder.state !== "paused") return;
      since = performance.now();
      recorder.resume();
    },
    seconds: () => (past + (isOn() ? performance.now() - since : 0)) / 1000,
    finish,
    film,
  };
};
