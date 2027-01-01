/** 말로 쓰기의 파일(frontend/voice)과, 이 브라우저에서 쓸 수 있는지 */
import files from "./files.json";

const ROOT = `${process.env.PUBLIC_URL || ""}/voice-lib`;
const urlOf = (key: keyof typeof files) => `${ROOT}/${files[key].name}`;
const fileOf = (key: keyof typeof files) => ({ url: urlOf(key), bytes: files[key].bytes });

export const WORKER_URL = urlOf("worker");
export const MIC_URL = urlOf("mic");

/** relaxed SIMD 한 명령만 든 가장 작은 모듈(i8x16.relaxed_swizzle) */
const RELAXED = new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 15, 1, 13, 0, 65, 1, 253, 15, 65, 2, 253, 15, 253, 128, 2, 11]);

const hasRelaxed = () => {
  try {
    return WebAssembly.validate(RELAXED);
  } catch {
    return false;
  }
};

export const voiceFiles = () => [fileOf("model"), fileOf("vad"), fileOf(hasRelaxed() ? "relaxed" : "engine")];

/** 이 기기에 받아 두었는가(worker.js가 둔다) */
export const isVoiceKept = async () => {
  try {
    return !!(await (await caches.open("altsis-voice")).match(urlOf("model")));
  } catch {
    return false;
  }
};

export const voiceMegabytes = Math.round((files.model.bytes + files.vad.bytes + files.engine.bytes) / 1024 / 1024);

/** 손가락으로 쓰거나 코어가 적은 기기에서는 다시 듣는 일을 줄인다 */
export const isLiteDevice = () => (navigator.hardwareConcurrency || 4) <= 4 || !!window.matchMedia?.("(pointer: coarse)").matches;

export const supportsVoice = () =>
  typeof window !== "undefined" &&
  window.isSecureContext &&
  typeof Worker !== "undefined" &&
  typeof WebAssembly !== "undefined" &&
  typeof AudioWorkletNode !== "undefined" &&
  "DecompressionStream" in window &&
  !!navigator.mediaDevices?.getUserMedia;
