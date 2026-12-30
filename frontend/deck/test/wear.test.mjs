/** 만든 발표의 스타일을 갈아입히는 시험. node --test deck/test/wear.test.mjs */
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
/** 문서·시트와 함께 쓰는 스타일의 수 */
const SHARED = 6;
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
      contents:
        'export { DECKS } from "components/samples/contents/decks";\nexport { DECK_LOOKS as LOOKS } from "components/samples/deckLooks";\nexport { drawPages } from "components/samples/render/deck";\nexport { dressDeck } from "components/samples/render/deckDress";',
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

const contentOf = (sample) => sample.make({ school: "한빛학교", year: 2026, day: () => day });
/** 저장했다가 다시 연 발표 */
const open = async (content, look) => {
  const made = await engine.Deck.outline([]);
  const pages = samples.drawPages(content, look).map((spec) => ({ layout: "list", title: "", spec, own: true }));
  await made.insertDraft(0, { look: SPARE, pages }, new Map());
  const deck = await engine.Deck.open(await made.bytes());
  made.dispose();
  return deck;
};
const pagesOf = (deck) => deck.worn().pages.map(({ bg, parts }) => ({ bg, parts: parts.map(({ id: _id, ...part }) => part) }));
const wear = (deck, from, to, trying) => deck.wear(samples.dressDeck(deck.worn(), samples.LOOKS[from], samples.LOOKS[to]), trying);
const wordsIn = (deck) => JSON.stringify(pagesOf(deck));
const idOf = (deck, page, words) => deck.worn().pages[page].parts.find((part) => JSON.stringify(part.lines ?? "").includes(words)).id;

/** 견본들의 쪽 가운데 짜임(갈래와 칸 수)이 다른 것만 모은 발표 */
const everyShape = () => {
  const seen = new Set();
  const pages = samples.DECKS.flatMap((sample) => contentOf(sample).pages).filter((page) => {
    const shape = [page.kind, page.items?.length, page.sides?.length, page.rows?.length, !!page.lead].join();
    return !seen.has(shape) && seen.add(shape);
  });
  return { pages };
};

test("어느 스타일에서 갈아입혀도 처음부터 그 스타일로 만든 발표와 같다", async () => {
  const ids = Object.keys(samples.LOOKS);
  const content = everyShape();
  const [drawn, made] = [{}, {}];
  for (const id of ids) {
    const deck = await open(content, samples.LOOKS[id]);
    drawn[id] = pagesOf(deck);
    made[id] = await deck.bytes();
  }
  // 함께 쓰는 여섯은 모든 짝을, 발표에만 있는 것은 저마다 두 번 갈아입는 짝을 본다(읽기는 from, 그리기는 to만 따른다)
  const next = (at) => ids[(at + 1) % ids.length];
  for (const [at, from] of ids.entries()) {
    const others = at < SHARED ? [...ids.slice(0, SHARED), next(at)] : [next(at), ids[at % SHARED]];
    for (const to of new Set(others.filter((id) => id !== from))) {
      const deck = await engine.Deck.open(made[from]);
      await wear(deck, from, to);
      pagesOf(deck).forEach((page, order) => assert.deepEqual(page, drawn[to][order], `${from}→${to} ${order + 1}쪽`));
      deck.dispose();
    }
  }
});

test("고친 글, 고른 색, 더한 글 상자와 표의 줄이 남고, 되돌리기 한 번으로 돌아온다", async () => {
  const deck = await open(contentOf(samples.DECKS[0]), samples.LOOKS.indigo);
  const el = idOf(deck, 2, "묻는 힘");
  deck.run([
    {
      op: "setText",
      target: { slide: 2, el },
      paragraphs: [
        {
          srcPara: 0,
          runs: [
            { text: "스스로 ", srcRun: 0 },
            { text: "묻기", srcRun: 0, color: "#ff00aa" },
          ],
        },
      ],
    },
  ]);
  deck.run([
    {
      op: "addElement",
      target: { slide: 2 },
      kind: "textbox",
      offset: { x: 5000000, y: 6200000, cx: 3000000, cy: 400000 },
      paragraphs: [{ runs: [{ text: "더한 글", color: "#1f4e93" }] }],
    },
  ]);
  const table = deck.worn().pages[3].parts.find(({ kind }) => kind === "table").id;
  deck.run([{ op: "tableStructure", target: { slide: 3, el: table }, kind: "insert-row", index: 3 }]);
  const was = wordsIn(deck);
  await wear(deck, "indigo", "dancheong");
  const { pages } = deck.worn();
  const runs = pages[2].parts.flatMap(({ lines = [] }) => lines.flatMap((line) => line.runs));
  assert.equal(runs.find(({ text }) => text === "묻기").color, "#ff00aa");
  assert.equal(runs.find(({ text }) => text === "스스로 ").color, samples.LOOKS.dancheong.ink);
  const added = pages[2].parts[pages[2].parts.length - 1];
  assert.equal(added.lines[0].runs[0].text, "더한 글");
  assert.equal(added.lines[0].runs[0].color, samples.LOOKS.dancheong.main);
  assert.equal(pages[3].parts.find(({ kind }) => kind === "table").rows.length, 5);
  deck.undo();
  assert.equal(wordsIn(deck), was);
});

test("자리를 옮긴 쪽은 자리를 지키고 색만 바뀌며, 바뀐 바탕에서도 글이 읽힌다", async () => {
  const deck = await open(contentOf(samples.DECKS[0]), samples.LOOKS.indigo);
  const el = idOf(deck, 0, "학부모 총회");
  deck.run([{ op: "setTransform", target: { slide: 0, el }, box: { x: 2000000, y: 1500000, cx: 7000000, cy: 1900000 } }]);
  await wear(deck, "indigo", "apricot");
  const [cover] = deck.worn().pages;
  const title = cover.parts.find((part) => JSON.stringify(part.lines ?? "").includes("학부모 총회"));
  assert.equal(Math.round(title.x), 210);
  assert.equal(cover.bg, samples.LOOKS.apricot.deep);
  assert.equal(title.lines[0].runs[0].color, samples.LOOKS.apricot.on);
});

test("입혀 보는 동안은 고친 것이 아니고, 벗거나 저장하면 처음 그대로다", async () => {
  const deck = await open(contentOf(samples.DECKS[0]), samples.LOOKS.indigo);
  let edits = 0;
  const desk = new engine.DeckController(deck, () => (edits += 1));
  const [was, slides] = [wordsIn(deck), deck.slides];
  const dress = samples.dressDeck(desk.worn(), samples.LOOKS.indigo, samples.LOOKS.grid);
  const small = await desk.fitted(dress);
  assert.notEqual(JSON.stringify(small), JSON.stringify(slides[0]));
  assert.equal(deck.slides, slides);
  await desk.wear(dress, true);
  assert.notEqual(JSON.stringify(deck.slides[0]), JSON.stringify(slides[0]));
  assert.equal(desk.getState().canUndo, false);
  const saved = await engine.Deck.open(await deck.bytes());
  assert.equal(wordsIn(saved), was);
  assert.equal(wordsIn(deck), was);
  assert.equal(edits, 0);
  await desk.wear(dress);
  assert.ok(edits > 0);
  desk.undo();
  assert.equal(wordsIn(deck), was);
});

test("밝은 스타일과 어두운 스타일을 오가도, 자리를 옮긴 쪽의 글이 읽힌다", async () => {
  const lum = (hex) => {
    const [r, g, b] = [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const contrast = (a, b) => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05);
  for (const [from, to] of [["indigo", "chalk"], ["chalk", "indigo"], ["porcelain", "night"], ["night", "note"], ["scrap", "arcade"]]) {
    const deck = await open(contentOf(samples.DECKS[1]), samples.LOOKS[from]);
    const el = idOf(deck, 5, "먼저 듣기");
    deck.run([{ op: "setTransform", target: { slide: 5, el }, box: { x: 700000, y: 2800000, cx: 2000000, cy: 500000 } }]);
    await wear(deck, from, to);
    const { pages } = deck.worn();
    assert.equal(pages[5].bg, samples.LOOKS[to].paper, `${from}→${to} 바탕`);
    const title = pages[5].parts.find((part) => JSON.stringify(part.lines ?? "").includes("실험실 약속"));
    // 제목 아래에 깔린 면이 없으면 쪽의 바탕에 놓인다
    const under = pages[5].parts.slice(0, pages[5].parts.indexOf(title)).filter(({ fill, x, y, w, h }) => fill && x <= title.x && y <= title.y + title.h / 2 && x + w >= title.x + 40 && y + h >= title.y + title.h / 2);
    assert.ok(contrast(title.lines[0].runs[0].color, under.at(-1)?.fill ?? pages[5].bg) >= 3, `${from}→${to} 제목`);
    deck.dispose();
  }
});
