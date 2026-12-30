/** Alter가 쓴 발표를 견본의 스타일로 그려 넣는 시험. node --test deck/test/dressed.test.mjs */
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
const LOOK = { bg: "#ffffff", ink: "#111111", deep: "#111111", on: "#ffffff", soft: "#f2f2f2", accent: "#111111" };

let engine;
let put;
let read;
let LOOKS;
let dir;
before(async () => {
  engine = await loadEngine();
  dir = fs.mkdtempSync(path.join(here, "../.test-"));
  const outfile = path.join(dir, "draft.mjs");
  await require("esbuild").build({
    stdin: {
      contents:
        'export { putDeckDraft } from "components/samples/deckDraft";\nexport { DECK_LOOKS as LOOKS } from "components/samples/deckLooks";\nexport { readDeckPage } from "components/samples/render/deckRead";',
      resolveDir: src,
      loader: "ts",
    },
    nodePaths: [src],
    bundle: true,
    format: "esm",
    outfile,
  });
  ({ putDeckDraft: put, readDeckPage: read, LOOKS } = await import(pathToFileURL(outfile)));
});
after(() => {
  engine.dispose();
  fs.rmSync(dir, { recursive: true, force: true });
});

const items = (n, t = "빛의 세기와 이산화 탄소의 양에 따라 달라져요") => Array.from({ length: n }, (_, i) => ({ h: `살펴볼 점 ${i + 1}`, t }));
const PAGES = [
  { layout: "cover", title: "빛으로 양분을 만드는 잎", sub: "중학교 1학년 과학", kicker: "과학" },
  { layout: "ask", title: "식물은 무엇을 먹고 자랄까요?", sub: "짝과 이야기해 봅시다" },
  { layout: "list", title: "오늘 배울 것", items: [{ h: "광합성에 필요한 것 세 가지" }, { h: "잎에서 일어나는 일" }] },
  { layout: "list", title: "준비할 것", items: items(6) },
  { layout: "points", title: "영향을 주는 것", items: items(3) },
  { layout: "points", title: "수로 보는 광합성", items: [{ h: "21%", t: "공기 속 산소" }, { h: "0.04%", t: "공기 속 이산화 탄소" }] },
  { layout: "steps", title: "실험 순서", items: items(5) },
  { layout: "steps", title: "하루", items: [{ h: "아침", t: "빛을 받아요" }, { h: "저녁", t: "쉬어요" }] },
  { layout: "compare", title: "낮과 밤", sides: [{ h: "낮", items: items(4) }, { h: "밤", items: items(4) }] },
  { layout: "table", title: "한눈에", rows: [["때", "하는 일", "들어오는 것", "나가는 것", "세기"], ...Array.from({ length: 7 }, () => ["한낮의 잎", "광합성과 호흡을 함께", "이산화 탄소와 물", "산소와 양분", "아주 셈"])] },
  { layout: "big", title: "공기 속 이산화 탄소", num: "0.04%", sub: "아주 적은 양이에요" },
  { layout: "end", title: "정리", items: items(3) },
];
const desk = async () => {
  const deck = await engine.Deck.outline([]);
  return { deck, desk: new engine.DeckController(deck) };
};
const holdsText = ({ text }) => !!text?.lines.some(({ runs }) => runs.some((run) => run.text.trim()));
const isBroken = ({ nodes }) => nodes.some((node) => holdsText(node) && node.text.contentHeight > node.box.h + 5);

test("어느 스타일로든 글이 넘치지 않고 빠지지 않으며, 되돌리기 한 번으로 빠진다", async () => {
  const failed = [];
  for (const id of Object.keys(LOOKS)) {
    const { deck, desk: controller } = await desk();
    const placed = await put(controller, { look: LOOK, pages: PAGES, dress: id }, new Map(), null);
    assert.ok(placed.count >= PAGES.length);
    deck.slides.forEach((slide, at) => isBroken(slide) && failed.push(`${id} ${at + 1}쪽 넘침`));
    const said = deck.texts().join("\n").replace(/\s/g, "");
    const wanted = PAGES.flatMap(({ title, sub, num, items: list = [], rows = [] }) => [title, sub, num, ...list.flatMap(({ h, t }) => [h, t]), ...rows.flat()]).filter(Boolean);
    wanted.forEach((text) => said.includes(text.replace(/\s/g, "")) || failed.push(`${id} 빠진 글 「${text}」`));
    assert.equal(placed.undo(), true);
    assert.equal(deck.slides.length, 1);
  }
  assert.deepEqual(failed, []);
});

test("Alter가 쓴 쪽도 견본처럼 알아보아 갈아입힐 때 짜임까지 바뀐다", async () => {
  const pages = PAGES.filter(({ layout }) => layout !== "table");
  for (const look of Object.values(LOOKS)) {
    const { deck, desk: controller } = await desk();
    await put(controller, { look: LOOK, pages, dress: look.id }, new Map(), null);
    const lost = deck.worn().pages.flatMap((page, at) => (read(page, look, at) ? [] : [at + 1]));
    assert.deepEqual(lost, [], look.id);
  }
});

test("쓰던 발표에 쪽을 끼우면 그 스타일로 그리고 뒤 쪽의 번호를 다시 적는다. 스타일도 바꾸고 함께 되돌린다", async () => {
  const { deck, desk: controller } = await desk();
  const short = [PAGES[0], PAGES[4], PAGES[7]];
  await put(controller, { look: LOOK, pages: short, dress: "indigo" }, new Map(), null);
  const { key, pages: seen } = controller.view();
  const numbers = () => deck.worn().pages.map((page, at) => read(page, LOOKS.indigo, at)?.index);
  assert.deepEqual(numbers(), [0, 1, 2]);
  const insert = { op: "insert", after: seen[0].id, pages: [0], n: 1 };
  const edits = { look: LOOK, pages: [PAGES[2]], edits: { key, ops: [insert] } };
  const added = await put(controller, { ...edits, dress: "indigo" }, new Map(), "indigo");
  assert.equal(added.count, 1);
  assert.deepEqual(numbers(), [0, 1, 2, 3]);
  assert.equal(added.undo(), true);
  const both = await put(controller, { ...edits, dress: "ink" }, new Map(), "indigo");
  assert.equal(deck.worn().pages.every((page, at) => read(page, LOOKS.ink, at)), true);
  assert.equal(both.undo(), true);
  assert.deepEqual(numbers(), [0, 1, 2]);
});

test("그림이 있는 쪽은 글이 그림 왼쪽에 선다", async () => {
  const picture = { bytes: Uint8Array.from(Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAIAAAABCAYAAAD0In+KAAAAD0lEQVR4nGP4z8DwH4QBEvkD/cC8p2oAAAAASUVORK5CYII=", "base64")), ext: "png", width: 1200, height: 800 };
  for (const id of Object.keys(LOOKS)) {
    const { deck, desk: controller } = await desk();
    const pages = [PAGES[1], PAGES[2], PAGES[10]].map((page) => ({ ...page, picture: "7" }));
    await put(controller, { look: LOOK, pages, dress: id }, new Map([["7", picture]]), null);
    assert.equal(deck.slides.length, 3, id);
    deck.slides.forEach(({ nodes }) => {
      const photo = nodes.find(({ type }) => type === "picture");
      assert.ok(photo, id);
      nodes.filter(holdsText).forEach(({ box }) => assert.ok(box.x + box.w <= photo.box.x, `${id} 글이 그림에 닿음`));
    });
  }
});
