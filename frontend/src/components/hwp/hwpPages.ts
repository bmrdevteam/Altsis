/**
 * 한글 파일(hwp, hwpx)을 쪽마다 그린 SVG로 연다. 읽는 일은 화면과 따로 도는 일꾼(frontend/hwp/build/src/worker.mjs)이 한다.
 * SVG는 남이 만든 파일에서 나온 것이라 문서에 넣지 않고 <img>로만 보인다. 그러면 스크립트가 돌지 않고 바깥 주소도 부르지 않는다.
 */
import { HWP_LIB } from "./hwpLib";

/** 망가진 파일에 매달려 있지 않는다 */
const WAIT_MS = 40_000;

type TAsk = { bytes: ArrayBuffer | Uint8Array } | { page: number } | { html: true } | { make: string };

export type THwpPages = {
  count: number;
  /** 문서에 쓰인 글 */
  text: string;
  /** 변경 추적이 든 파일인가. 지금 내용만 읽는다. */
  tracked: boolean;
  /** 쪽(0부터)의 SVG */
  draw: (page: number) => Promise<string>;
  /** 표와 그림까지 담은 HTML */
  html: () => Promise<string>;
  close: () => void;
};

/** 엔진은 이모지 글꼴을 기본 글꼴보다 앞에 적는다. 거기에는 숫자도 있어 숫자가 이모지 꼴로 그려지므로 뺀다(이모지는 브라우저가 알아서 찾는다). */
const EMOJI_FONTS = /(?:(?:'|&apos;|&#39;)(?:Segoe UI Emoji|Noto Emoji|Noto Color Emoji)(?:'|&apos;|&#39;),\s*)+(?=(?:sans-)?serif|monospace)/g;
export const plainFonts = (svg: string) => svg.replace(EMOJI_FONTS, "");

const startWorker = () => {
  const worker = new Worker(`${HWP_LIB}/worker.js`, { type: "module" });
  const waiting = new Map<number, { resolve: (result: never) => void; reject: (error: Error) => void; timer: number }>();
  let last = 0;

  const close = (reason = "HWP_CLOSED") => {
    worker.terminate();
    waiting.forEach(({ reject, timer }) => {
      window.clearTimeout(timer);
      reject(new Error(reason));
    });
    waiting.clear();
  };
  worker.onerror = () => close("HWP_WORKER");
  worker.onmessage = ({ data }) => {
    const asked = waiting.get(data.id);
    if (!asked) return;
    waiting.delete(data.id);
    window.clearTimeout(asked.timer);
    if (data.error) asked.reject(new Error(data.error));
    else asked.resolve(data.result as never);
  };
  const ask = <T>(message: TAsk) =>
    new Promise<T>((resolve, reject) => {
      last += 1;
      waiting.set(last, { resolve, reject, timer: window.setTimeout(() => close("HWP_TIMEOUT"), WAIT_MS) });
      worker.postMessage({ id: last, ...message });
    });
  return { ask, close: () => close() };
};

export const openHwp = async (bytes: ArrayBuffer | Uint8Array): Promise<THwpPages> => {
  const { ask, close } = startWorker();
  try {
    const { count, text, tracked } = await ask<{ count: number; text: string; tracked: boolean }>({ bytes });
    return {
      count,
      text: text.replace(/\r\n?/g, "\n").trim(),
      tracked,
      draw: (page) => ask<string>({ page }).then(plainFonts),
      html: () => ask<string>({ html: true }),
      close,
    };
  } catch (error) {
    close();
    throw error;
  }
};

/** HTML로 새 한글 파일(hwpx)을 만든다. 빈 글이면 빈 문서 */
export const makeHwp = async (html: string): Promise<Uint8Array> => {
  const { ask, close } = startWorker();
  try {
    return await ask<Uint8Array>({ make: html });
  } finally {
    close();
  }
};

export const svgUrl = (svg: string) => URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
/** 종이의 크기(px). 적혀 있지 않으면 A4 */
export const paperOf = (svg: string): { width: number; height: number } => {
  const [, width, height] = (/viewBox="0 0 ([\d.]+) ([\d.]+)"/.exec(svg) ?? []).map(Number);
  return width && height ? { width, height } : { width: 794, height: 1123 };
};
