/** PDF를 그리는 라이브러리. 처음 쓸 때 public/pdf-lib(scripts/syncPdfLib.js)에서 받는다. */
import pdfjs from "pdfjs-dist/package.json";

export type TPdfPage = {
  getViewport: (options: { scale: number }) => { width: number; height: number };
  render: (options: object) => { promise: Promise<void>; cancel: () => void };
};
export type TPdfDocument = { numPages: number; getPage: (at: number) => Promise<TPdfPage> };
type TPdfTask = { promise: Promise<TPdfDocument>; destroy: () => Promise<void> };
type TPdfLib = {
  GlobalWorkerOptions: { workerSrc: string };
  getDocument: (options: object) => TPdfTask;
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

/** PDF를 연다. 다 쓰면 destroy를 부른다 */
export const openPdf = async (bytes: ArrayBuffer): Promise<TPdfTask> =>
  (await load()).getDocument({
    data: new Uint8Array(bytes),
    cMapUrl: `${BASE}cmaps/`,
    cMapPacked: true,
    standardFontDataUrl: `${BASE}standard_fonts/`,
    isEvalSupported: false,
  });
