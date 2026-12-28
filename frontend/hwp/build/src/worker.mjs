/* eslint-env worker, es2021 */
/* global DecompressionStream */
/**
 * 한글 파일을 읽어 쪽마다 SVG로 돌려주고, 글(HTML)로 새 한글 파일을 만드는 일꾼. 묶음에 담겨 public/hwp-lib/<버전>/worker.js로 풀린다(부르는 곳: components/hwp/hwpPages.ts). 고치면 build.mjs를 다시 돌린다.
 * 화면과 따로 돌아, 크거나 망가진 파일이 화면을 멈추지 않는다. 파일 하나에 하나를 띄우고 다 쓰면 끝낸다.
 */
import init, { HwpDocument } from "./rhwp.js";
import { readable } from "./facts.mjs";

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

const start = async () => {
  const response = await fetch(new URL("./rhwp.bin", import.meta.url));
  if (!response.ok) throw new Error(`HWP_LIB ${response.status}`);
  await init({ module_or_path: await unzipped(new Uint8Array(await response.arrayBuffer())) });
};

let hwp;
const open = async (given) => {
  await start();
  const { bytes, tracked } = readable(new Uint8Array(given));
  hwp = new HwpDocument(bytes);
  return { count: hwp.pageCount(), text: hwp.getTextFileUnicode(), tracked };
};

const make = async (html) => {
  await start();
  const made = HwpDocument.createEmpty();
  made.createBlankDocument();
  if (html) {
    const { ok } = JSON.parse(made.pasteHtml(0, 0, 0, html));
    if (!ok) throw new Error("HWP_MAKE");
  }
  return made.exportHwpx();
};

/** 한 문단에 붙은 표·그림. 몇 개인지 묻는 길이 없어 없다고 할 때까지 받는다. */
const objectsOf = (section, para) => {
  const found = [];
  for (let at = 0; ; at += 1) {
    try {
      found.push(hwp.exportControlHtml(section, para, "[]", at));
    } catch {
      return found.join("");
    }
  }
};
const range = (count) => Array.from({ length: count }, (_, at) => at);
const toHtml = () =>
  range(hwp.getSectionCount())
    .flatMap((section) =>
      range(hwp.getParagraphCount(section)).map(
        (para) => hwp.exportSelectionHtml(section, para, 0, para, hwp.getParagraphLength(section, para)) + objectsOf(section, para),
      ),
    )
    .join("")
    .replace(/<\/?(?:html|body)>|<!--(?:Start|End)Fragment-->/g, "");

const answer = (asked) => {
  if (asked.bytes) return open(asked.bytes);
  if (asked.make !== undefined) return make(asked.make);
  return asked.html ? toHtml() : hwp.renderPageSvg(asked.page);
};

globalThis.onmessage = async ({ data: { id, ...asked } }) => {
  try {
    globalThis.postMessage({ id, result: await answer(asked) });
  } catch (error) {
    globalThis.postMessage({ id, error: String(error) });
  }
};
