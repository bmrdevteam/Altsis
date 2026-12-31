/** Alter의 발표 초안을 넣는 시험. node --test deck/test/draft.test.mjs */
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { loadEngine } from "./engine.mjs";

let Deck;
let DeckController;
let dispose;

before(async () => {
  ({ Deck, DeckController, dispose } = await loadEngine());
});
after(() => dispose());

const look = { bg: "#ffffff", ink: "#14241c", deep: "#173f2e", on: "#ffffff", soft: "#e7f0ea", accent: "#f0b429" };
const items = (n, t = "잎이 빛을 받아 양분을 만들어요") => Array.from({ length: n }, (_, i) => ({ h: `항목 ${i + 1}`, t }));
const PAGES = [
  { layout: "cover", title: "광합성", sub: "1학년 과학", picture: "7" },
  { layout: "ask", title: "식물은 무엇을 먹을까요?" },
  { layout: "list", title: "필요한 것", items: items(4), picture: "7" },
  { layout: "points", title: "세 가지", items: items(3) },
  { layout: "steps", title: "차례", items: items(5) },
  { layout: "compare", title: "낮과 밤", sides: [{ h: "낮", items: items(2) }, { h: "밤", items: items(2) }] },
  { layout: "table", title: "표", rows: [["때", "하는 일"], ["낮", "광합성"], ["밤", "호흡"]] },
  { layout: "big", title: "얼마나", num: "약 0.04%", sub: "공기 속 이산화 탄소" },
  { layout: "end", title: "정리", items: items(3) },
];
const PNG = Uint8Array.from(
  Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAIAAAABCAYAAAD0In+KAAAAD0lEQVR4nGP4z8DwH4QBEvkD/cC8p2oAAAAASUVORK5CYII=", "base64"),
);
const pictures = new Map([["7", { bytes: PNG, ext: "png", width: 1200, height: 800 }]]);
const open = async (pages) => {
  const deck = await Deck.outline(pages ?? []);
  return { deck, desk: new DeckController(deck) };
};
const kinds = (deck, page) => deck.slides[page].nodes.map(({ type }) => type);
const box = (x, y, w, h, extra) => ({ x, y, w, h, ...extra });
const text = (value, at, sizePt = 24) => ({
  type: "text",
  ...at,
  paragraphs: [{ runs: [{ text: value, sizePt, color: "#14241c", font: "맑은 고딕" }] }],
});

test("손대지 않은 새 발표에는 빈 쪽 대신 들어가고, 되돌리기 한 번으로 모두 빠진다", async () => {
  const { deck, desk } = await open();
  const placed = await desk.insertDraft({ look, pages: PAGES }, pictures);
  assert.deepEqual([placed.count, placed.plain, deck.slides.length, desk.getState().page], [9, 0, 9, 0]);
  assert.match(deck.texts()[0], /광합성/);
  assert.ok(kinds(deck, 0).includes("picture") && kinds(deck, 2).includes("picture"));
  assert.ok(kinds(deck, 6).includes("table"));
  const again = await Deck.open(await deck.bytes());
  assert.deepEqual(again.texts(), deck.texts());
  assert.equal(placed.undo(), true);
  assert.deepEqual([deck.slides.length, deck.texts()], [1, [""]]);
  desk.redo();
  assert.equal(deck.slides.length, 9);
});

test("쓰던 발표에는 지금 쪽 뒤에 들어가고, 그 뒤로 고쳤으면 카드의 되돌리기는 하지 않는다", async () => {
  const { deck, desk } = await open([{ cover: true, title: "하나", lines: [] }, { title: "둘", lines: [] }]);
  const placed = await desk.insertDraft({ look, pages: PAGES.slice(0, 2) }, pictures);
  assert.deepEqual(
    [deck.slides.length, desk.getState().page, deck.texts()[0], deck.texts()[3]],
    [4, 1, "# 하나", "## 둘"],
  );
  desk.duplicatePage();
  assert.equal(placed.undo(), false);
  assert.equal(deck.slides.length, 5);
});

test("받지 못한 그림은 빼고 만든다", async () => {
  const { deck, desk } = await open();
  await desk.insertDraft({ look, pages: [PAGES[0], PAGES[2]] }, new Map());
  assert.ok(![...kinds(deck, 0), ...kinds(deck, 1)].includes("picture"));
});

test("그린 쪽은 그대로 놓고, 넘치거나 겹치거나 그림이 없으면 짜임으로 만든다", async () => {
  const page = { layout: "list", title: "필요한 것", items: items(2), picture: "7" };
  const good = { background: "#ffffff", elements: [text("필요한 것", box(60, 60, 600, 80), 36), { type: "image", url: "7", ...box(700, 0, 580, 720) }] };
  const over = { elements: [text("아주 긴 글이에요 ".repeat(30), box(60, 60, 300, 60))] };
  const crossed = { elements: [text("하나 둘 셋 넷", box(60, 60, 600, 80)), text("다섯 여섯 일곱", box(80, 70, 600, 80))] };
  const { deck, desk } = await open();
  const placed = await desk.insertDraft({ look, pages: [good, over, crossed, "그림"].map((spec) => ({ ...page, spec })) }, pictures);
  assert.deepEqual([placed.count, placed.plain], [4, 3]);
  assert.deepEqual(kinds(deck, 0), ["text", "picture"]);
  assert.match(deck.texts()[1], /항목 1/);
  const without = await open();
  assert.equal((await without.desk.insertDraft({ look, pages: [{ ...page, spec: good }] }, new Map())).plain, 1);
});

test("다 들어가지 않는 글은 글을 버리지 않고 쪽을 나눈다", async () => {
  const { deck, desk } = await open();
  const long = "빛에너지를 받아 물과 이산화 탄소로 양분을 만들고 산소를 내보내는 일을 하루 종일 되풀이해요. ".repeat(3);
  const placed = await desk.insertDraft({ look, pages: [{ layout: "points", title: "긴 글", items: items(4, long) }] }, pictures);
  assert.ok(placed.count > 1);
  const all = deck.texts().join("\n");
  ["항목 1", "항목 2", "항목 3", "항목 4"].forEach((name) => assert.ok(all.includes(name)));
});

test("발표의 제목: 제목 자리의 글, 꾸민 쪽에서는 가장 큰 글", async () => {
  const outline = await Deck.outline([{ cover: true, title: "흩어진 학교 일", lines: [{ text: "부제목" }] }]);
  assert.equal(outline.title(), "흩어진 학교 일");
  const { deck, desk } = await open();
  assert.equal(deck.title(), "");
  await desk.insertDraft({ look, pages: PAGES }, pictures);
  assert.equal(deck.title(), "광합성");
});
