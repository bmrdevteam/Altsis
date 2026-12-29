/** 시험에 쓰는 발표 엔진 묶음. 화면 없이 Deck과 DeckController만 돌린다. */
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const require = createRequire(import.meta.url);
const here = path.dirname(fileURLToPath(import.meta.url));

/** more: 시험할 것을 더 내보내는 줄. 글 칸 시험처럼 문서가 있어야 하면 dom을 준다(jsdom의 window). */
export const loadEngine = async ({ more = "", dom } = {}) => {
  const dir = fs.mkdtempSync(path.join(here, "../.test-"));
  const { deckOptions } = require("../bundle.js");
  // 화면 쪽 파일(index.ts)은 읽을 때 window를 찾는다. 시험에는 화면을 모르는 두 파일만 묶는다.
  const entry = path.join(dir, "entry.ts");
  fs.writeFileSync(entry, 'export { Deck } from "../src/session";\nexport { DeckController } from "../src/controller";\n' + more);
  if (dom) {
    for (const name of ["document", "Node", "NodeFilter", "Range", "Element", "HTMLElement", "getComputedStyle", "getSelection"])
      globalThis[name] = dom[name];
  }
  globalThis.window = Object.assign(globalThis, { addEventListener: () => undefined });
  globalThis.HTMLElement ??= class {};
  globalThis.document ??= {
    activeElement: null,
    queryCommandState: () => false,
    querySelector: () => null, // 글 칸이 열려 있지 않다
    createElement: () => ({ getContext: () => null }), // 캔버스가 없으면 글자 너비를 어림한다
  };
  const outfile = path.join(dir, "deck.mjs");
  await require("esbuild").build(deckOptions(path.join(here, "../ieum"), { entryPoints: [entry], outfile }));
  const engine = await import(pathToFileURL(outfile));
  return { ...engine, dispose: () => fs.rmSync(dir, { recursive: true, force: true }) };
};
