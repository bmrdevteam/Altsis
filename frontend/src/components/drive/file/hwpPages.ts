/**
 * 한글 파일(hwp, hwpx)을 쪽마다 그린 SVG로 연다. 읽는 일은 화면과 따로 도는 일꾼(scripts/hwpWorker.js)이 한다.
 * SVG는 남이 만든 파일에서 나온 것이라 문서에 넣지 않고 <img>로만 보인다. 그러면 스크립트가 돌지 않고 바깥 주소도 부르지 않는다.
 */
import rhwp from "@rhwp/core/package.json";

/** 망가진 파일에 매달려 있지 않는다 */
const WAIT_MS = 40_000;

export type THwpPages = {
  count: number;
  /** 쪽(0부터)의 SVG */
  draw: (page: number) => Promise<string>;
  close: () => void;
};

export const openHwp = async (bytes: ArrayBuffer): Promise<THwpPages> => {
  const worker = new Worker(`${process.env.PUBLIC_URL || ""}/hwp-lib/${rhwp.version}/worker.js`, { type: "module" });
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
  const ask = <T>(message: { bytes: ArrayBuffer } | { page: number }) =>
    new Promise<T>((resolve, reject) => {
      last += 1;
      waiting.set(last, { resolve, reject, timer: window.setTimeout(() => close("HWP_TIMEOUT"), WAIT_MS) });
      worker.postMessage({ id: last, ...message });
    });

  try {
    const count = await ask<number>({ bytes });
    return { count, draw: (page) => ask<string>({ page }), close: () => close() };
  } catch (error) {
    close();
    throw error;
  }
};

export const svgUrl = (svg: string) => URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
/** 가로를 1로 본 세로. 크기가 없으면 A4 */
export const ratioOf = (svg: string): number => {
  const [, width, height] = /viewBox="0 0 ([\d.]+) ([\d.]+)"/.exec(svg) ?? [];
  return Number(height) / Number(width) || 297 / 210;
};
