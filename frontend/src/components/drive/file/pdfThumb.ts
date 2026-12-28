/** PDF의 첫 쪽을 그린다. 라이브러리는 처음 쓸 때 public/pdf-lib(scripts/syncPdfLib.js)에서 받는다. */
import pdfjs from "pdfjs-dist/package.json";
import { blank, HEIGHT, WIDTH } from "./imageThumb";

type TPdfPage = {
  getViewport: (options: { scale: number }) => { width: number; height: number };
  render: (options: object) => { promise: Promise<void> };
};
type TPdfDocument = { getPage: (at: number) => Promise<TPdfPage> };
type TPdfLib = {
  GlobalWorkerOptions: { workerSrc: string };
  getDocument: (options: object) => { promise: Promise<TPdfDocument>; destroy: () => Promise<void> };
};

const BASE = `${process.env.PUBLIC_URL || ""}/pdf-lib/${pdfjs.version}/`;
let library: Promise<TPdfLib> | undefined;
const load = () => {
  library ??= import(/* webpackIgnore: true */ `${window.location.origin}${BASE}pdf.js`).then((lib: TPdfLib) => {
    lib.GlobalWorkerOptions.workerSrc = `${BASE}pdf.worker.js`;
    return lib;
  });
  library.catch(() => {
    library = undefined;
  });
  return library;
};

export const drawPdf = async (bytes: ArrayBuffer): Promise<HTMLCanvasElement> => {
  const lib = await load();
  const task = lib.getDocument({
    data: new Uint8Array(bytes),
    cMapUrl: `${BASE}cmaps/`,
    cMapPacked: true,
    standardFontDataUrl: `${BASE}standard_fonts/`,
    isEvalSupported: false,
  });
  try {
    const page = await (await task.promise).getPage(1);
    const { canvas, context, ratio } = blank();
    // 너비를 채우고 위에서부터 보인다. 가로로 긴 쪽은 가운데 둔다.
    const scale = (WIDTH / page.getViewport({ scale: 1 }).width) * ratio;
    const viewport = page.getViewport({ scale });
    const layer = document.createElement("canvas");
    layer.width = Math.ceil(viewport.width);
    layer.height = Math.min(Math.ceil(viewport.height), canvas.height);
    await page.render({ canvasContext: layer.getContext("2d"), viewport }).promise;
    const height = layer.height / ratio;
    context.drawImage(layer, 0, (HEIGHT - height) / 2, WIDTH, height);
    return canvas;
  } finally {
    await task.destroy();
  }
};
