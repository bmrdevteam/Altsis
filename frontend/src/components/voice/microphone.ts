/** 마이크를 열어 16kHz 소리를 40ms씩 준다 */
import { MIC_URL } from "./voiceLib";
import type { TVoiceError } from "./voiceWorker";

export type TMicrophone = { close: () => void };

/** 마이크나 카메라를 열지 못한 까닭 */
export const reasonOf = (error: unknown): TVoiceError => {
  const name = (error as { name?: string } | null)?.name;
  if (name === "NotAllowedError" || name === "SecurityError") return "denied";
  if (name === "NotFoundError" || name === "NotReadableError" || name === "OverconstrainedError") return "noMic";
  return "failed";
};

/** 누른 자리에서 바로 만들어야 소리가 켜지는 브라우저가 있다 */
export const makeContext = () => new AudioContext();

/**
 * @param onSound 소리 한 토막과 그 크기(0~1)
 * @param onLost 듣는 중에 마이크가 빠졌다(이어폰을 뺐거나 다른 앱이 가져갔다)
 */
export const openMicrophone = async (context: AudioContext, onSound: (pcm: Float32Array, level: number) => void, onLost: () => void): Promise<TMicrophone> => {
  let stream: MediaStream | null = null;
  const close = () => {
    stream?.getTracks().forEach((track) => {
      track.onended = null;
      track.stop();
    });
    if (context.state !== "closed") void context.close().catch(() => {});
  };
  try {
    // 모델은 다듬지 않은 소리로 배웠다. 작은 소리를 키우는 것만 켠다: 회의에서는 먼 자리의 말이 작다.
    stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: true } });
    await context.audioWorklet.addModule(MIC_URL);
    if (context.state === "suspended") await context.resume();
    const node = new AudioWorkletNode(context, "altsis-mic", { numberOfOutputs: 0, channelCount: 1, channelCountMode: "explicit" });
    node.port.onmessage = ({ data }: MessageEvent<Float32Array>) => {
      const loud = Math.sqrt(data.reduce((sum, one) => sum + one * one, 0) / data.length);
      onSound(data, Math.min(1, loud * 8));
    };
    context.createMediaStreamSource(stream).connect(node);
    stream.getAudioTracks().forEach((track) => {
      track.onended = onLost;
    });
    return { close };
  } catch (error) {
    close();
    throw new Error(reasonOf(error));
  }
};
