/** 도구가 하는 일: 글꼴·번호·칸 합치기·링크·차트·자르기·메모·전환. node --test deck/test/tools.test.mjs */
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

const PAGES = [
  { cover: true, title: "우리 학교", lines: [{ text: "소개" }] },
  { title: "하는 일", lines: [{ text: "수업" }, { text: "프로젝트" }] },
  { title: "일정", lines: [], table: [["날짜", "일", "곳"], ["3월", "입학식", "강당"], ["4월", "소풍", "공원"]] },
];
const open = async () => {
  const deck = await Deck.outline(PAGES);
  return { deck, desk: new DeckController(deck) };
};
const reopen = async (deck) => new DeckController(await Deck.open(await deck.bytes()));
const nodes = (desk) => desk.slide.nodes;
/** 그 쪽의 그 종류를 고른다 */
const pick = (desk, page, find) => {
  desk.goTo(page);
  const node = nodes(desk).find(find);
  desk.select(node.sourceId);
  return node.sourceId;
};
const PNG = Uint8Array.from(atob("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=="), (c) => c.charCodeAt(0));

test("글꼴과 취소선, 번호 목록, 줄 간격이 파일에 남는다", async () => {
  const { deck, desk } = await open();
  const body = ({ placeholder }) => placeholder === "body" || placeholder === "obj" || placeholder === undefined;
  pick(desk, 1, (node) => body(node) && node.text);
  desk.setFont("나눔고딕");
  desk.toggle("strike");
  desk.toggleBullet("number");
  desk.setLineSpacing(150);
  const again = await reopen(deck);
  pick(again, 1, (node) => body(node) && node.text);
  const { font, strike, bullet, numbered } = again.getState().pick;
  assert.deepEqual({ font, strike, bullet, numbered }, { font: "나눔고딕", strike: true, bullet: true, numbered: true });
  // 번호에서 점으로, 한 번 더 누르면 없앤다
  again.toggleBullet("char");
  assert.equal(again.getState().pick.numbered, false);
  again.toggleBullet("char");
  assert.equal(again.getState().pick.bullet, false);
});

test("한 줄로 고른 칸을 합치고 나누며, 칠하면 고른 칸만 칠해진다", async () => {
  const { deck, desk } = await open();
  const id = pick(desk, 2, ({ type }) => type === "table");
  const cells = (list) => desk.set({ cells: { sourceId: desk.getState().selected[0], cells: list.map(([row, col]) => ({ row, col })) } });
  cells([[1, 0], [1, 1]]);
  assert.equal(desk.getState().pick.merge, "merge");
  desk.setFill("#ff0000");
  const fills = () => nodes(desk).find(({ type }) => type === "table").cells.filter(({ fill }) => /^#ff0000$/i.test(fill.color ?? "")).map(({ row, col }) => [row, col]);
  assert.deepEqual(fills(), [[1, 0], [1, 1]]);
  desk.mergeCells();
  const first = () => nodes(desk).find(({ type }) => type === "table").cells.find(({ row, col }) => row === 1 && col === 0);
  assert.equal(first().gridSpan, 2);
  assert.match(deck.texts()[2], /3월.*입학식/s);
  cells([[1, 0]]);
  assert.equal(desk.getState().pick.merge, "split");
  desk.mergeCells();
  assert.equal(first().gridSpan ?? 1, 1);
  // 여러 줄과 여러 열을 한꺼번에는 합치지 못한다
  cells([[0, 0], [0, 1], [1, 0], [1, 1]]);
  assert.equal(desk.getState().pick.merge, undefined);
  assert.ok(id);
});

test("링크를 걸고 풀며, 쪽을 옮겨도 그 쪽으로 간다", async () => {
  const { deck, desk } = await open();
  const id = pick(desk, 0, ({ placeholder }) => placeholder === "ctrTitle");
  desk.setLink({ url: "https://example.com/" });
  assert.deepEqual(deck.facts(0).links, [{ id, goal: { url: "https://example.com/" } }]);
  // 실행되는 주소는 파일에 적혀 있어도 링크로 읽지 않는다
  desk.setLink({ url: "javascript:alert(1)" });
  assert.deepEqual(deck.facts(0).links, []);
  desk.setLink({ page: 1 });
  desk.movePage(1, 2);
  assert.deepEqual((await reopen(deck)).deck.facts(0).links.map(({ goal }) => goal), [{ page: 2 }]);
  desk.goTo(0);
  desk.select(id);
  desk.setLink(null);
  assert.equal(desk.link(), null);
});

test("차트를 넣고, 다시 연 뒤에도 자료를 고칠 수 있다", async () => {
  const { deck, desk } = await open();
  desk.goTo(1);
  const data = { kind: "bar", title: "참가", categories: ["1반", "2반"], series: [{ name: "명", values: [3, 5] }] };
  desk.putChart(data);
  assert.equal(desk.getState().pick.kind, "chart");
  assert.deepEqual(desk.chart(), data);
  const again = await reopen(deck);
  pick(again, 1, ({ type }) => type === "chart");
  const next = { kind: "pie", title: "", categories: ["1반", "2반", "3반"], series: [{ name: "명", values: [3, 5, 8] }] };
  again.putChart(next);
  assert.deepEqual(again.chart(), next);
  assert.equal(nodes(again).filter(({ type }) => type === "chart").length, 1);
  again.undo();
  assert.equal(again.chart().kind, "bar");
});

test("그림을 자르면 보이는 부분은 제자리에 있고, 다시 넓히면 처음 크기다", async () => {
  const { desk } = await open();
  desk.goTo(0);
  desk.addPicture(PNG, "png", { width: 400, height: 200 });
  const box = () => desk.node(desk.getState().selected[0]).box;
  const before = { ...box() };
  desk.crop({ l: 0.25, t: 0, r: 0, b: 0.5 });
  assert.deepEqual([box().x, box().y, box().w, box().h].map(Math.round), [before.x + 100, before.y, 300, 100].map(Math.round));
  assert.deepEqual(desk.cropping().rect, { l: 0.25, t: 0, r: 0, b: 0.5 });
  desk.crop({ l: 0, t: 0, r: 0, b: 0 });
  assert.deepEqual([box().x, box().w, box().h].map(Math.round), [before.x, before.w, before.h].map(Math.round));
});

test("발표자 메모, 전환, 쪽 번호가 파일에 남는다", async () => {
  const { deck, desk } = await open();
  desk.setNotes("인사하기\n둘째 줄", 1);
  desk.goTo(1);
  desk.setTurn("push");
  desk.togglePageNumbers();
  const again = await reopen(deck);
  again.goTo(1);
  assert.deepEqual([again.notes(), again.notes(0), again.turn(), again.turn(0), again.isNumbered()], ["인사하기\n둘째 줄", "", "push", "none", true]);
  again.setTurn("fade", true);
  assert.deepEqual([0, 1, 2].map((page) => again.turn(page)), ["fade", "fade", "fade"]);
  again.togglePageNumbers();
  assert.equal(again.isNumbered(), false);
  // 같은 메모를 다시 적는 것은 고친 것이 아니다
  const { canUndo } = desk.getState();
  desk.setNotes("인사하기\n둘째 줄", 1);
  assert.equal(desk.getState().canUndo, canUndo);
});
