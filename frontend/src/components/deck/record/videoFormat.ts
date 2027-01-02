/** 녹화 파일의 형식과 크기. 화면 없이 시험할 수 있게 순수 함수로 둔다. */

/** 어디서나 열리는 것부터. avc1.42E01F는 1280×720까지 담는 단계다 */
const TYPES = [
  "video/mp4;codecs=avc1.42E01F,mp4a.40.2",
  "video/mp4",
  "video/webm;codecs=vp9,opus",
  "video/webm;codecs=vp8,opus",
  "video/webm",
];

/** 가만히 있는 그림이 대부분이라 작아도 선명하다. 드라이브의 한도(50MB)에 10분쯤 들어간다 */
export const VIDEO_BITS = 600_000;
export const AUDIO_BITS = 64_000;

const LONG_SIDE = 1280;
const SHORT_SIDE = 720;

/** 이 브라우저가 만들 수 있는 형식. 녹화할 수 없는 브라우저면 null */
export const findType = (): string | null => {
  if (typeof MediaRecorder === "undefined" || !navigator.mediaDevices || !HTMLCanvasElement.prototype.captureStream) return null;
  return TYPES.find((type) => MediaRecorder.isTypeSupported(type)) ?? null;
};

export const extensionOf = (type: string): "mp4" | "webm" => (type.startsWith("video/mp4") ? "mp4" : "webm");

/** 영상의 가로와 세로. 영상 압축은 짝수만 받는다 */
export const frameOf = (width: number, height: number): { width: number; height: number } => {
  const scale = Math.min(LONG_SIDE / Math.max(width, height), SHORT_SIDE / Math.min(width, height));
  const even = (side: number) => Math.round((side * scale) / 2) * 2;
  return { width: even(width), height: even(height) };
};
