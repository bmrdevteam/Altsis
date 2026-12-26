/** 발표 엔진 묶음 시험. 화면 없이 Deck과 DeckController만 돌린다. node --test deck/test/deck.test.mjs */
import assert from "node:assert/strict";
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { after, before, test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

const require = createRequire(import.meta.url);
const here = path.dirname(fileURLToPath(import.meta.url));
const dir = fs.mkdtempSync(path.join(here, "../.test-"));
let Deck;
let DeckController;

before(async () => {
  const { deckOptions } = require("../bundle.js");
  // 화면 쪽 파일(index.ts)은 읽을 때 window를 찾는다. 시험에는 화면을 모르는 두 파일만 묶는다.
  const entry = path.join(dir, "entry.ts");
  fs.writeFileSync(entry, 'export { Deck } from "../src/session";\nexport { DeckController } from "../src/controller";\n');
  globalThis.window = Object.assign(globalThis, { addEventListener: () => undefined });
  globalThis.HTMLElement = class {};
  globalThis.document = {
    activeElement: null,
    queryCommandState: () => false,
    createElement: () => ({ getContext: () => null }), // 캔버스가 없으면 글자 너비를 어림한다
  };
  const outfile = path.join(dir, "deck.mjs");
  await require("esbuild").build(deckOptions(path.join(here, "../ieum"), { entryPoints: [entry], outfile }));
  ({ Deck, DeckController } = await import(pathToFileURL(outfile)));
});
after(() => fs.rmSync(dir, { recursive: true, force: true }));

const PAGES = [
  { cover: true, title: "우리 학교", lines: [{ text: "소개" }] },
  { title: "하는 일", lines: [{ text: "수업" }, { text: "프로젝트", level: 1 }] },
  {
    title: "일정",
    lines: [],
    table: [
      ["날짜", "일"],
      ["3월", "입학식"],
    ],
  },
];
const open = async (pages = []) => {
  const deck = await Deck.outline(pages);
  return { deck, desk: new DeckController(deck) };
};
const nodes = (deck, page) => deck.slides[page].nodes;

test("빈 발표는 글이 없는 제목 슬라이드 하나다", async () => {
  const { deck } = await open();
  assert.deepEqual(deck.texts(), [""]);
  assert.deepEqual(
    nodes(deck, 0).map(({ placeholder }) => placeholder),
    ["ctrTitle", "subTitle"],
  );
});

test("나눈 글로 만들고, 저장했다 다시 열어도 글이 같다", async () => {
  const { deck } = await open(PAGES);
  const texts = ["# 우리 학교\n\n소개", "## 하는 일\n\n- 수업\n  - 프로젝트", "## 일정\n\n| 날짜 | 일 |\n| --- | --- |\n| 3월 | 입학식 |"];
  assert.deepEqual(deck.texts(), texts);
  assert.equal(deck.canUndo(), false);
  assert.deepEqual((await Deck.open(await deck.bytes())).texts(), texts);
});

test("빈 자리에 쓴 글은 짜임의 글자 크기를 물려받고, 고른 것이 풀리지 않는다", async () => {
  const { deck, desk } = await open();
  const [title] = nodes(deck, 0);
  desk.edit({ sourceId: title.sourceId });
  desk.commitText([{ runs: [{ text: "제목" }] }], desk.getState().editing);
  assert.deepEqual(desk.getState().selected, [title.sourceId]);
  assert.equal(desk.getState().pick.size, 54);
});

test("도형을 그려 고치고, 되돌리고, 다시 한다", async () => {
  const { deck, desk } = await open();
  desk.draw("rect");
  desk.drawAt({ x: 100, y: 120, w: 200, h: 80 });
  const [id] = desk.getState().selected;
  desk.setFill("#ff0000");
  assert.equal(desk.getState().pick.fill, "#ff0000");
  desk.nudge(10, 0);
  const at = () => Math.round(nodes(deck, 0).find(({ sourceId }) => sourceId === id)?.box.x ?? -1);
  assert.equal(at(), 110);
  desk.undo();
  assert.equal(at(), 100);
  desk.redo();
  assert.equal(at(), 110);
  desk.remove();
  assert.equal(at(), -1);
});

test("한 번 끄는 일은 되돌리기 한 번이다", async () => {
  const { deck, desk } = await open();
  desk.draw("rect");
  desk.drawAt({ x: 0, y: 0, w: 100, h: 100 });
  const [id] = desk.getState().selected;
  const box = (x) => ({ x, y: 0, w: 100, h: 100, rotationDeg: 0 });
  [10, 20, 30].forEach((x) => desk.transform(id, box(x), true));
  desk.transform(id, box(40));
  desk.undo();
  assert.equal(Math.round(nodes(deck, 0).find(({ sourceId }) => sourceId === id).box.x), 0);
});

test("아무것도 쓰지 않은 새 글 상자는 남지 않는다", async () => {
  const { deck, desk } = await open();
  desk.draw("textbox");
  desk.drawAt({ x: 100, y: 100, w: 0, h: 0, click: true });
  assert.equal(nodes(deck, 0).length, 3);
  desk.cancelText(desk.getState().editing);
  assert.equal(nodes(deck, 0).length, 2);
});

test("표에 줄과 칸을 넣고 지운다", async () => {
  const { deck, desk } = await open(PAGES);
  desk.goTo(2);
  const table = () => nodes(deck, 2).find(({ type }) => type === "table");
  desk.select(table().sourceId);
  desk.table("insert-row");
  desk.table("insert-col");
  assert.equal(table().cells.length, 9);
  desk.table("delete-row");
  assert.equal(table().cells.length, 6);
  assert.deepEqual(desk.getState().selected, [table().sourceId]);
});

test("슬라이드를 넣고, 복제하고, 옮기고, 지운다", async () => {
  const { deck, desk } = await open(PAGES);
  const titles = () => deck.texts().map((text) => text.split("\n")[0]);
  desk.goTo(1);
  desk.duplicatePage();
  assert.deepEqual([desk.getState().page, titles()], [2, ["# 우리 학교", "## 하는 일", "## 하는 일", "## 일정"]]);
  desk.removePage();
  desk.movePage(2, 0);
  assert.deepEqual([desk.getState().page, titles()], [0, ["## 일정", "# 우리 학교", "## 하는 일"]]);
  desk.addPage("blank");
  assert.deepEqual([desk.getState().page, deck.slides.length], [1, 4]);
});

test("복사한 것을 다른 슬라이드에 붙이고, 묶었다 푼다", async () => {
  const { deck, desk } = await open([PAGES[0], PAGES[1]]);
  desk.selectAll();
  desk.copy();
  desk.goTo(1);
  desk.paste();
  assert.equal(nodes(deck, 1).length, 4);
  assert.equal(desk.getState().selected.length, 2);
  desk.toggleGroup();
  assert.equal(desk.getState().pick.kind, "group");
  desk.toggleGroup();
  assert.equal(desk.getState().selected.length, 2);
});

test("그림이 있는 쪽은 글 옆이나 제목 아래에 놓고, 옮길 글에 그림이 함께 나온다", async () => {
  const bytes = Uint8Array.from(
    Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64"),
  );
  const picture = { bytes, ext: "png", width: 400, height: 200 };
  const { deck } = await open([
    { title: "봄", lines: [{ text: "꽃" }], picture },
    { title: "바다", lines: [], picture },
  ]);
  const [beside, alone] = [0, 1].map((page) => nodes(deck, page).find(({ type }) => type === "picture").box);
  assert.ok(beside.x > 640 && beside.x + beside.w < 1280, "글 오른쪽");
  assert.ok(alone.w > beside.w && alone.y >= 190 && alone.y + alone.h <= 720, "제목 아래 크게");
  [beside, alone].forEach(({ w, h }) => assert.equal(Math.round((w / h) * 10), 20));
  assert.deepEqual(nodes(deck, 0).map(({ type }) => type).filter((type) => type === "picture").length, 1);
  assert.equal(nodes(deck, 0).length, 3, "빈 오른쪽 칸은 남지 않는다");
  const again = await Deck.open(await deck.bytes());
  assert.match(again.drafts()[0], /^## 봄\n\n(?:- 꽃\n\n!\[\]\(blob:[^)]+\)|!\[\]\(blob:[^)]+\)\n\n- 꽃)$/);
  assert.equal(again.texts()[0], "## 봄\n\n- 꽃");
});
