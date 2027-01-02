/** 발표 녹화: 마이크와 얼굴 고르기 → 녹화 → 멈춤 → 마침. 마친 영상은 저장하거나 버릴 때까지 여기 있다. */
import { RefObject, useCallback, useEffect, useRef, useState } from "react";
import { reasonOf } from "components/voice/microphone";
import useAwake from "hooks/useAwake";
import { closeStream, startFilm, TFilm, TFilming } from "./film";
import { paintShow } from "./paintShow";
import { findType, frameOf } from "./videoFormat";

const TICK_MS = 250;
const SOUND = { echoCancellation: true, noiseSuppression: true, autoGainControl: true };
const PICTURE = { facingMode: "user", width: { ideal: 640 }, height: { ideal: 480 } };

export type TRecordError = "denied" | "noMic" | "noFace" | "failed";
type TPhase = "off" | "choosing" | "on" | "held";

type Options = {
  /** 쪽이 그려지는 칸 */
  screen: RefObject<HTMLElement>;
  page: { widthPx: number; heightPx: number };
  /** 마이크나 카메라를 허용할지 묻는 창이 닫혔다 */
  onAsked: () => void;
};

const useRecording = ({ screen, page, onAsked }: Options) => {
  const [type] = useState(findType);
  const [phase, setPhase] = useState<TPhase>("off");
  const [mic, setMic] = useState(true);
  const [camera, setCamera] = useState<MediaStream | null>(null);
  const [left, setLeft] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [error, setError] = useState<TRecordError | null>(null);
  const [film, setFilm] = useState<TFilm | null>(null);

  const filming = useRef<TFilming | null>(null);
  const face = useRef<HTMLVideoElement>(null);
  /** 브라우저가 허용할지 묻는 동안. 그때 온 화면이 풀려도 발표를 끝내지 않는다 */
  const asking = useRef(false);
  const open = useRef(true);
  const latest = useRef({ camera, left, onAsked });
  latest.current = { camera, left, onAsked };

  const busy = phase === "on" || phase === "held";
  useAwake(busy);

  /** 묻는 일은 한 번에 하나만 한다 */
  const ask = async (wanted: MediaStreamConstraints): Promise<MediaStream | null> => {
    asking.current = true;
    try {
      const stream = await navigator.mediaDevices.getUserMedia(wanted);
      if (open.current) return stream;
      closeStream(stream);
      return null;
    } finally {
      asking.current = false;
      if (open.current) latest.current.onAsked();
    }
  };

  const closeCamera = useCallback(() => {
    closeStream(latest.current.camera);
    setCamera(null);
  }, []);

  const choose = () => {
    setError(null);
    setPhase("choosing");
  };
  const cancel = () => {
    if (asking.current) return;
    closeCamera();
    setPhase("off");
  };
  const toggleFace = async () => {
    if (asking.current) return;
    setError(null);
    if (camera) closeCamera();
    else {
      try {
        setCamera(await ask({ video: PICTURE }));
      } catch (reason) {
        console.warn("DECK_RECORD_FACE", reason);
        setError("noFace");
      }
    }
  };

  const start = async () => {
    if (!type || asking.current || filming.current) return;
    setError(null);
    let sound: MediaStream | null = null;
    try {
      if (mic) sound = await ask({ audio: SOUND });
      const shown = screen.current;
      if (!open.current || !shown) {
        closeStream(sound);
        return;
      }
      const made = startFilm({
        type,
        frame: frameOf(page.widthPx, page.heightPx),
        sound,
        paint: (context) => paintShow(context, shown, { video: face.current, left: latest.current.left }),
      });
      filming.current = made;
      setSeconds(0);
      setPhase("on");
      const result = await made.film;
      filming.current = null;
      if (!open.current) return;
      closeCamera();
      setPhase("off");
      if (result.blob.size) setFilm(result);
      else {
        setError("failed");
        setPhase("choosing");
      }
    } catch (reason) {
      console.warn("DECK_RECORD", reason);
      closeStream(sound);
      const why = reasonOf(reason);
      setError(why === "denied" || why === "noMic" ? why : "failed");
    }
  };
  const hold = () => {
    filming.current?.hold();
    setPhase("held");
  };
  const resume = () => {
    filming.current?.resume();
    setPhase("on");
  };
  const finish = useCallback(() => filming.current?.finish(), []);

  useEffect(() => {
    if (phase !== "on") return undefined;
    const timer = window.setInterval(() => setSeconds(filming.current?.seconds() ?? 0), TICK_MS);
    return () => window.clearInterval(timer);
  }, [phase]);

  // 창을 닫으면 사라진다
  const unsaved = busy || !!film;
  useEffect(() => {
    if (!unsaved) return undefined;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [unsaved]);

  useEffect(() => {
    open.current = true;
    return () => {
      open.current = false;
      filming.current?.finish();
      closeStream(latest.current.camera);
    };
  }, []);

  return {
    /** 녹화할 수 있는 브라우저인가 */
    can: !!type,
    phase,
    busy,
    asking,
    mic,
    toggleMic: () => setMic(!mic),
    camera,
    toggleFace,
    face,
    left,
    moveFace: () => setLeft(!left),
    seconds,
    error,
    choose,
    cancel,
    start,
    hold,
    resume,
    finish,
    film,
    clear: () => setFilm(null),
  };
};

export type TRecording = ReturnType<typeof useRecording>;
export default useRecording;
