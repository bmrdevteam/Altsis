/** 발표 견본(src/components/samples)을 엔진에 넣는 시험. node --test deck/test/sample.test.mjs */
import assert from "node:assert/strict";
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { after, before, test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { loadEngine } from "./engine.mjs";

const require = createRequire(import.meta.url);
const here = path.dirname(fileURLToPath(import.meta.url));
const src = path.join(here, "../../src");
const SPARE = { bg: "#ffffff", ink: "#111111", deep: "#111111", on: "#ffffff", soft: "#f2f2f2", accent: "#111111" };
const day = { full: "2026년 12월 30일(수)", short: "12월 30일(수)", brief: "12/30(수)", month: 12 };

let engine;
let samples;
let dir;

before(async () => {
  engine = await loadEngine();
  dir = fs.mkdtempSync(path.join(here, "../.test-"));
  const outfile = path.join(dir, "samples.mjs");
  await require("esbuild").build({
    stdin: {
      contents: 'export { DECKS } from "components/samples/contents/decks";\nexport { DECK_LOOKS as LOOKS } from "components/samples/deckLooks";\nexport { drawPages } from "components/samples/render/deck";',
      resolveDir: src,
      loader: "ts",
    },
    nodePaths: [src],
    bundle: true,
    format: "esm",
    outfile,
  });
  samples = await import(pathToFileURL(outfile));
});
after(() => {
  engine.dispose();
  fs.rmSync(dir, { recursive: true, force: true });
});

test("어느 발표에 어느 스타일을 입혀도 모든 쪽이 그린 대로 들어가고 글이 넘치지 않는다", async () => {
  const { DECKS, LOOKS, drawPages } = samples;
  const failed = [];
  for (const sample of DECKS) {
    const content = sample.make({ school: "한빛학교", year: 2026, day: () => day });
    for (const look of Object.values(LOOKS)) {
      for (const [at, spec] of drawPages(content, look).entries()) {
        const deck = await engine.Deck.outline([]);
        const placed = await deck.insertDraft(0, { look: SPARE, pages: [{ layout: "list", title: "", spec }] }, new Map());
        if (!placed || placed.plain) failed.push(`${sample.id} · ${look.id} · ${at + 1}쪽`);
        deck.dispose();
      }
    }
  }
  assert.deepEqual(failed, []);
});
