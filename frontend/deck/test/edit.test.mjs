/** Alter가 있는 쪽을 고치는 시험. node --test deck/test/edit.test.mjs */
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
const PNG = Uint8Array.from(
  Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAIAAAABCAYAAAD0In+KAAAAD0lEQVR4nGP4z8DwH4QBEvkD/cC8p2oAAAAASUVORK5CYII=", "base64"),
);
const pictures = new Map([
  ["7", { bytes: PNG, ext: "png", width: 1200, height: 800 }],
  ["8", { bytes: Uint8Array.from(PNG), ext: "png", width: 600, height: 900 }],
]);
const items = (n) => Array.from({ length: n }, (_, i) => ({ h: `항목 ${i + 1}`, t: `잎이 빛을 받아 하는 일 ${i + 1}` }));
const PAGES = [
  { layout: "cover", title: "광합성", sub: "1학년 과학" },
  { layout: "list", title: "필요한 것", items: items(3), picture: "7" },
  { layout: "table", title: "낮과 밤", rows: [["때", "하는 일"], ["낮", "광합성"], ["밤", "호흡"]] },
  { layout: "end", title: "정리", items: items(3) },
];
const NEW_PAGE = { layout: "list", title: "더 알아보기", items: items(2) };

const open = async () => {
  const deck = await Deck.outline([]);
  const desk = new DeckController(deck);
  await desk.insertDraft({ look, pages: PAGES }, pictures);
  return { deck, desk, view: desk.view(), was: snapshot(deck) };
};
/** 쪽마다의 글과 요소, 자리, 글자 크기와 색까지. 손대지 않은 쪽은 이것이 같아야 한다. */
const snapshot = (deck) =>
  deck.slides.map(({ nodes, background, partPath }) => ({
    partPath,
    text: JSON.stringify({ background, nodes: nodes.map(({ sourceId: _id, src: _src, ...node }) => node) }).replace(/blob:[^"]+/g, "그림"),
  }));
const edit = (desk, view, ops, pages = []) => desk.insertDraft({ look, pages, edits: { key: view.key, ops } }, pictures);
const find = (view, page, kind, words) =>
  view.pages[page].items.find((item) => item.kind === kind && (!words || item.lines?.join(" ").includes(words)));
const same = (deck, was, except) =>
  was.forEach((page, at) => {
    if (!except.includes(at)) assert.equal(deck.slides.find(({ partPath }) => partPath === page.partPath) && snapshot(deck).find(({ partPath }) => partPath === page.partPath).text, page.text);
  });

test("Alter가 읽는 모습에는 쪽마다의 글과 자리, 굵은 글, 표, 그림이 있다", async () => {
  const { view } = await open();
  assert.equal(view.pages.length, 4);
  assert.deepEqual(view.look, look);
  const list = find(view, 1, "text", "항목 1");
  assert.deepEqual(list.lines, items(3).map(({ h, t }) => `**${h}** ${t}`));
  assert.deepEqual([list.box[0], list.box[1]], [72, 168]);
  assert.equal(list.color, "#14241c");
  assert.ok(find(view, 1, "picture"));
  assert.deepEqual(find(view, 2, "table").rows, PAGES[2].rows);
  assert.equal((await Deck.outline([])).view(0), null);
});

test("여러 쪽을 고쳐도 되돌리기 한 번이고, 손대지 않은 쪽과 요소는 그대로다", async () => {
  const { deck, desk, view, was } = await open();
  const list = find(view, 1, "text", "항목 1");
  const table = find(view, 2, "table");
  const placed = await edit(desk, view, [
    { op: "text", page: view.pages[1].id, item: list.id, lines: [list.lines[0], "**물** 뿌리에서 와요"] },
    { op: "rows", page: view.pages[2].id, item: table.id, rows: [["때", "하는 일"], ["낮", "광합성과 호흡"], ["밤", "호흡"], ["새벽", "호흡"]] },
  ]);
  assert.deepEqual([placed.changed, placed.skipped, placed.count, placed.tight], [2, 0, 0, []]);
  same(deck, was, [1, 2]);
  const now = desk.view();
  const changed = now.pages[1].items.find(({ id }) => id === list.id);
  assert.deepEqual(changed.lines, [list.lines[0], "**물** 뿌리에서 와요"]);
  assert.deepEqual([changed.size, changed.color, changed.box], [list.size, list.color, list.box]);
  assert.deepEqual(find(now, 2, "table").rows[3], ["새벽", "호흡"]);
  // 같은 쪽의 다른 요소도 그대로
  const others = (page) => page.items.filter(({ id }) => id !== list.id);
  assert.deepEqual(others(now.pages[1]), others(view.pages[1]));
  assert.deepEqual((await Deck.open(await deck.bytes())).texts(), deck.texts());
  assert.equal(placed.undo(), true);
  assert.deepEqual(snapshot(deck), was);
  assert.ok(desk.getState().canUndo && desk.getState().canRedo);
  desk.redo();
  assert.match(deck.texts()[1], /뿌리에서 와요/);
});

test("쪽을 바꾸고 넣고 옮기고 지운다. 자리는 모두 읽을 때의 쪽으로 가리킨다", async () => {
  const { deck, desk, view, was } = await open();
  const [cover, list, table, end] = view.pages.map(({ id }) => id);
  const placed = await edit(
    desk,
    view,
    [
      { op: "delete", page: table },
      { op: "insert", after: table, pages: [0] },
      { op: "insert", after: null, pages: [1] },
      { op: "redo", page: list, pages: [2] },
      { op: "move", page: end, after: cover },
    ],
    [NEW_PAGE, { ...NEW_PAGE, title: "여는 쪽" }, { ...NEW_PAGE, title: "바꾼 쪽", picture: `item:${find(view, 1, "picture").id}` }],
  );
  assert.deepEqual([placed.changed, placed.skipped, placed.count], [5, 0, 3]);
  const titles = ["여는 쪽", "광합성", "정리", "바꾼 쪽", "더 알아보기"];
  assert.equal(deck.slides.length, titles.length);
  titles.forEach((title, at) => assert.ok(deck.texts()[at].includes(title), `${at}: ${deck.texts()[at]}`));
  assert.ok(find(desk.view(), 3, "picture"), "쓰던 그림을 새 쪽에서도 쓴다");
  same(deck, was, [1, 2]);
  assert.equal(placed.undo(), true);
  assert.deepEqual(snapshot(deck), was);
});

test("색, 크기, 바탕, 자리, 그림을 바꾸고 요소를 지운다", async () => {
  const { deck, desk, view, was } = await open();
  const page = view.pages[1].id;
  const [title, picture, list] = [find(view, 1, "text", "필요한 것"), find(view, 1, "picture"), find(view, 1, "text", "항목 1")];
  const placed = await edit(desk, view, [
    { op: "style", page, item: title.id, size: 44, color: "#aa3300" },
    { op: "background", page, color: "#fff8e0" },
    { op: "picture", page, item: picture.id, picture: "8" },
    { op: "box", page, item: picture.id, box: [900, 100, 300, 400] },
    { op: "picture", page: view.pages[3].id, box: [900, 200, 200, 200], picture: "8" },
    { op: "remove", page, item: list.id },
  ]);
  assert.deepEqual([placed.changed, placed.skipped], [6, 0]);
  const now = desk.view().pages[1];
  assert.equal(now.bg, "#fff8e0");
  assert.deepEqual(now.items.map(({ kind, size, color, box }) => (kind === "picture" ? [kind, ...box] : [kind, size, color])).sort(), [["picture", 900, 100, 300, 400], ["text", 44, "#aa3300"]].sort());
  assert.ok(find(desk.view(), 3, "picture"));
  same(deck, was, [1, 3]);
  placed.undo();
  assert.deepEqual(snapshot(deck), was);
});

test("글이 길어지면 칸에 맞게 글자를 줄이고, 그래도 넘치면 알린다", async () => {
  const { desk, view } = await open();
  const list = find(view, 1, "text", "항목 1");
  const long = (n) => Array.from({ length: n }, (_, i) => `잎은 빛을 받아 물과 이산화 탄소로 양분을 만들고 산소를 내보내요 ${i}`);
  const page = view.pages[1].id;
  const placed = await edit(desk, view, [{ op: "text", page, item: list.id, lines: long(7) }]);
  assert.deepEqual(placed.tight, []);
  assert.ok(find(desk.view(), 1, "text", "양분을").size < list.size);
  const over = await edit(desk, view, [{ op: "text", page, item: list.id, lines: long(30) }]);
  assert.deepEqual(over.tight, [2]);
});

test("없는 것을 가리킨 일은 건너뛰고, 다시 연 발표에는 넣지 않는다", async () => {
  const { deck, desk, view, was } = await open();
  const page = view.pages[1].id;
  const wrong = [
    { op: "text", page, item: "없음", lines: ["글"] },
    { op: "text", page, item: find(view, 1, "picture").id, lines: ["글"] },
    { op: "delete", page: "ppt/slides/slide99.xml" },
  ];
  assert.equal(await edit(desk, view, wrong), null);
  assert.deepEqual(snapshot(deck), was);
  const placed = await edit(desk, view, [...wrong, { op: "delete", page }]);
  assert.deepEqual([placed.changed, placed.skipped, deck.slides.length], [1, 3, 3]);
  const again = new DeckController(await Deck.open(await deck.bytes()));
  assert.equal(await edit(again, view, [{ op: "delete", page: view.pages[0].id }]), null);
});

test("선생님이 만든 발표의 빈 제목 자리와 본문 문단도 고친다", async () => {
  const deck = await Deck.outline([{ cover: true, title: "하나", lines: [] }, { title: "", lines: [{ text: "가" }, { text: "나", level: 1 }] }]);
  const desk = new DeckController(deck);
  const view = desk.view();
  const [blank, body] = [view.pages[1].items.find(({ lines }) => lines && !lines.length), find(view, 1, "text", "가")];
  assert.ok(blank);
  const page = view.pages[1].id;
  const placed = await edit(desk, view, [{ op: "text", page, item: blank.id, lines: ["제목"] }, { op: "text", page, item: body.id, lines: ["가", "다"] }]);
  assert.equal(placed.changed, 2);
  assert.equal(deck.texts()[1], "## 제목\n\n- 가\n  - 다");
  placed.undo();
  assert.equal(deck.texts()[1], "- 가\n  - 나");
});

test("발표자 메모를 쪽마다 적고, 새 쪽의 메모도 함께 넣는다. 다시 그린 쪽은 쓰던 메모를 잇는다", async () => {
  const { deck, desk, view, was } = await open();
  const [first, second, , last] = view.pages.map(({ id }) => id);
  const placed = await edit(desk, view, [
    { op: "notes", page: first, lines: ["인사", "오늘 배울 것"] },
    { op: "notes", page: second, lines: ["빛부터"] },
    { op: "redo", page: second, pages: [0] },
    { op: "insert", after: last, pages: [1] },
  ], [NEW_PAGE, { ...NEW_PAGE, title: "끝으로", notes: "고마움" }]);
  assert.equal(placed.skipped, 0);
  assert.deepEqual(deck.slides.map((_, at) => deck.facts(at).notes), ["인사\n오늘 배울 것", "빛부터", "", "", "고마움"]);
  assert.equal(desk.view().pages[0].notes, "인사\n오늘 배울 것");
  same(deck, was, [1]);
  assert.ok(placed.undo());
  assert.ok(deck.slides.every((_, at) => !deck.facts(at).notes));
});

test("새 발표의 메모는 저장한 파일에도 남는다", async () => {
  const deck = await Deck.outline([]);
  await new DeckController(deck).insertDraft({ look, pages: PAGES.map((page, at) => ({ ...page, notes: `메모 ${at + 1}` })) }, pictures);
  const again = await Deck.open(await deck.bytes());
  assert.deepEqual(again.slides.map((_, at) => again.facts(at).notes), ["메모 1", "메모 2", "메모 3", "메모 4"]);
});
