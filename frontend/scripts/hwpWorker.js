/* eslint-env worker, es2021 */
/* global DecompressionStream */
/**
 * 한글 파일을 읽어 쪽마다 SVG로 돌려주는 일꾼. public/hwp-lib/<버전>/worker.js로 복사해 쓴다(부르는 곳: components/drive/file/hwpPages.ts).
 * 화면과 따로 돌아, 크거나 망가진 파일이 화면을 멈추지 않는다. 파일 하나에 하나를 띄우고 다 쓰면 끝낸다.
 */
import init, { HwpDocument } from "./rhwp.js";

/** 압축을 푼다. 배포하는 곳이 이미 풀어서 주었으면 그대로 쓴다. */
const unzipped = async (bytes) => {
  if (bytes[0] !== 0x1f || bytes[1] !== 0x8b) return bytes;
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
};

let context;
// 라이브러리가 글자 너비를 잴 때 부르는 이름이다.
globalThis.measureTextWidth = (font, text) => {
  context ??= new OffscreenCanvas(1, 1).getContext("2d");
  context.font = font;
  return context.measureText(text).width;
};

let hwp;
const open = async (bytes) => {
  const response = await fetch(new URL("./rhwp.bin", import.meta.url));
  if (!response.ok) throw new Error(`HWP_LIB ${response.status}`);
  await init({ module_or_path: await unzipped(new Uint8Array(await response.arrayBuffer())) });
  hwp = new HwpDocument(new Uint8Array(bytes));
  return hwp.pageCount();
};

globalThis.onmessage = async ({ data: { id, bytes, page } }) => {
  try {
    globalThis.postMessage({ id, result: bytes ? await open(bytes) : hwp.renderPageSvg(page) });
  } catch (error) {
    globalThis.postMessage({ id, error: String(error) });
  }
};
