/** 글을 치는 동안의 모습과 쓴 뒤가 같은가. node --test deck/test/typing.test.mjs */
import assert from "node:assert/strict";
import { after, before, beforeEach, test } from "node:test";
import { JSDOM } from "jsdom";
import { loadEngine } from "./engine.mjs";

const { window: dom } = new JSDOM("<!doctype html><body></body>");
let engine;
let editor;

before(async () => {
  // jsdom에는 글 편집 명령이 없다. 굵은지는 자리의 글자에서 읽는다.
  dom.document.queryCommandState = (command) => {
    const { startContainer: at } = dom.getSelection().getRangeAt(0);
    return command === "bold" && dom.getComputedStyle(at.nodeType === 3 ? at.parentElement : at).fontWeight === "bold";
  };
  // jsdom은 글자 크기와 글꼴을 안쪽 요소에 물려주지 않는다. 가장 가까운 바깥의 것을 준다.
  const { getComputedStyle } = dom;
  dom.getComputedStyle = (element) => {
    const style = getComputedStyle(element);
    const from = (name) => {
      for (let at = element; at; at = at.parentElement) if (at.style[name]) return at.style[name];
      return style[name];
    };
    return new Proxy(style, { get: (own, name) => (["fontSize", "fontFamily"].includes(name) ? from(name) : own[name]) });
  };
  dom.HTMLCanvasElement.prototype.getContext = () => null;
  engine = await loadEngine({
    dom,
    more:
      'export * from "../src/typing";\n' +
      'export { populateEditorDom, extractParagraphs } from "ieum/apps/slides/src/renderer/TextEditOverlay.tsx";\n',
  });
});
after(() => engine.dispose());
beforeEach(() => dom.document.body.replaceChildren());

const start = async (layout) => {
  const deck = await engine.Deck.outline([]);
  const desk = new engine.DeckController(deck);
  if (layout) desk.addPage(layout);
  return { deck, desk };
};
/** 글 칸을 연다. TextEditOverlay가 하는 만큼 */
const openEditor = (look) => {
  editor = dom.document.createElement("div");
  editor.className = "slide-text-editor";
  editor.setAttribute("contenteditable", "true");
  editor.dataset.norm = "1";
  dom.document.body.append(editor);
  engine.populateEditorDom(editor, look.lines);
  dom.getSelection().selectAllChildren(editor);
  dom.getSelection().collapseToEnd();
  engine.enterBlank();
};
/** 지금 자리에 글을 친다 */
const type = (text) => {
  const { startContainer: at, startOffset } = dom.getSelection().getRangeAt(0);
  if (at.nodeType === 3) at.insertData(startOffset, text);
  else {
    at.querySelector("br")?.remove();
    at.append(text);
  }
  const node = at.nodeType === 3 ? at : at.lastChild;
  dom.getSelection().collapse(node, at.nodeType === 3 ? startOffset + text.length : text.length);
};
/** 브라우저의 Enter: 줄의 표를 그대로 물려받은 새 줄 */
const enter = () => {
  const block = [...editor.children].at(-1).cloneNode(true);
  const span = block.querySelector("span") ?? block;
  span.replaceChildren(dom.document.createElement("br"));
  editor.append(block);
  dom.getSelection().collapse(span, 0);
  engine.renumber();
};
const read = () => engine.extractParagraphs(editor, 1);
const leave = () => {
  const typed = read();
  dom.document.body.replaceChildren();
  return typed;
};
const tableOf = (desk) => desk.slide.nodes.find(({ type: kind }) => kind === "table");
const xmlOf = (deck, desk, id) => deck.element(desk.getState().page, id).anchor.originalXml;
const bodyOf = (desk) => desk.slide.nodes.find(({ placeholder }) => placeholder === "body");
const openBody = async () => {
  const { deck, desk } = await start("titleContent");
  const id = bodyOf(desk).sourceId;
  openEditor(deck.blankLook(desk.getState().page, id));
  desk.edit({ sourceId: id });
  return { deck, desk, id, pick: () => desk.getState().pick };
};

test("새 표의 머리 줄은 표 스타일의 글자로 열리고, 쓴 뒤에도 그 모양이며 파일에 굳지 않는다", async () => {
  const { deck, desk } = await start();
  desk.addTable(2, 2);
  const { sourceId } = tableOf(desk);
  const write = (row, text) => {
    openEditor(deck.blankLook(0, sourceId, { row, col: 0 }));
    desk.editCell({ sourceId, row, col: 0 });
    const { font, size, color, bold } = desk.getState().pick;
    type(text);
    desk.commitCell(leave(), desk.getState().cell);
    return { font, size, color, bold };
  };
  assert.deepEqual(write(0, "이름"), { font: "맑은 고딕", size: 18, color: "#FFFFFF", bold: true });
  assert.deepEqual(write(1, "수빈"), { font: "맑은 고딕", size: 18, color: "#000000", bold: false });
  const looks = (cells) =>
    cells
      .filter(({ col }) => col === 0)
      .map(({ text }) => text.lines[0].runs.map((run) => [run.text, run.color, run.bold, run.srcFontFamily]));
  const expected = [[["이름", "#FFFFFF", true, "맑은 고딕"]], [["수빈", "#000000", false, "맑은 고딕"]]];
  assert.deepEqual(looks(tableOf(desk).cells), expected);
  assert.doesNotMatch(xmlOf(deck, desk, sourceId), /<a:rPr[^>]* (?:b|i|sz)=|<a:latin|<a:rPr[^>]*><a:solidFill/);
  const again = await engine.Deck.open(await deck.bytes());
  assert.deepEqual(looks(again.slides[0].nodes.find(({ type: kind }) => kind === "table").cells), expected);
});

test("빈 칸에서 바꾼 모양만 파일에 남는다", async () => {
  const { deck, desk } = await start();
  desk.addTable(2, 2);
  const { sourceId } = tableOf(desk);
  openEditor(deck.blankLook(0, sourceId, { row: 0, col: 1 }));
  desk.editCell({ sourceId, row: 0, col: 1 });
  desk.setColor("#FF0000");
  type("빨강");
  desk.commitCell(leave(), desk.getState().cell);
  const [run] = tableOf(desk).cells[1].text.lines[0].runs;
  assert.deepEqual([run.color, run.bold], ["#FF0000", true]);
  const [xml] = /<a:rPr[^]*?<\/a:rPr>/.exec(xmlOf(deck, desk, sourceId));
  assert.match(xml, /FF0000/);
  assert.doesNotMatch(xml, / b=| sz=/);
});

test("본문 자리는 치기 전부터 점이 보이고, 도구 줄에 물려받은 글꼴과 크기가 나온다", async () => {
  const { deck, desk, id, pick } = await openBody();
  const { font, size, bullet, numbered } = pick();
  assert.deepEqual({ font, size, bullet, numbered }, { font: "맑은 고딕", size: 24, bullet: true, numbered: false });
  const [block] = editor.children;
  assert.equal(block.dataset.bulletText, "•");
  assert.equal(block.style.marginLeft, block.style.getPropertyValue("--bullet-hang"));
  // 고르기만 한 빈 자리에도 크기가 보인다
  leave();
  desk.set({ editing: null });
  assert.deepEqual([pick().font, pick().size], ["맑은 고딕", 24]);
  // 그림과 목록의 작은 쪽에는 빈 자리의 점을 그리지 않는다
  assert.ok(bodyOf(desk).text.lines.every(({ runs }) => runs.every((run) => !run.isBullet && !run.text)));
  assert.equal(deck.canUndo(), true);
  assert.ok(id);
});

test("번호 목록은 치는 동안의 자리와 번호가 쓴 뒤와 같고, 글에 붙지 않는다", async () => {
  const { deck, desk, id, pick } = await openBody();
  desk.toggleBullet("number");
  assert.deepEqual([pick().bullet, pick().numbered], [true, true]);
  type("부스 신청");
  enter();
  type("물품 준비");
  const typed = [...editor.children].map(({ dataset, style }) => [
    dataset.bulletText,
    parseFloat(style.marginLeft) - parseFloat(style.getPropertyValue("--bullet-hang")),
    parseFloat(style.marginLeft),
    style.textIndent,
  ]);
  desk.commitText(leave(), desk.getState().editing);
  const lines = bodyOf(desk).text.lines.map(({ runs: [mark, first] }) => [mark.text, mark.x, first.x, ""]);
  assert.deepEqual(lines, typed);
  assert.deepEqual(
    lines.map(([mark]) => mark),
    ["1.", "2."],
  );
  bodyOf(desk).text.lines.forEach(({ runs: [mark, first] }) => assert.ok(first.x - (mark.x + mark.widthPx) > 8));
  assert.deepEqual([pick().bullet, pick().numbered], [true, true]);
  assert.doesNotMatch(xmlOf(deck, desk, id), / sz=| b=/);
});

test("치는 동안 글머리를 끄고 다시 켠다", async () => {
  const { desk, pick } = await openBody();
  const [block] = editor.children;
  desk.toggleBullet("number");
  desk.toggleBullet("number");
  assert.deepEqual([pick().bullet, block.dataset.bulletText, block.style.marginLeft], [false, undefined, ""]);
  desk.toggleBullet("number");
  assert.deepEqual([pick().numbered, block.dataset.bulletText], [true, "1."]);
  desk.toggleBullet();
  assert.deepEqual([pick().bullet, pick().numbered, block.dataset.bulletText], [true, false, "•"]);
  desk.toggleBullet();
  type("점 없는 글");
  desk.commitText(leave(), desk.getState().editing);
  const [line] = bodyOf(desk).text.lines;
  assert.deepEqual([line.runs.some((run) => run.isBullet), line.runs[0].x, pick().bullet], [false, 0, false]);
});

test("고른 글자 없이 누른 「크게」와 글꼴은 앞으로 칠 글에만 듣는다", async () => {
  const { deck, desk, pick } = await openBody();
  desk.resizeText(1);
  assert.equal(pick().size, 28);
  type("큰 글");
  desk.resizeText(-1);
  desk.resizeText(-1);
  desk.setFont("나눔고딕");
  assert.deepEqual([pick().size, pick().font], [20, "나눔고딕"]);
  type("작은 글");
  desk.resizeText(1);
  desk.commitText(leave(), desk.getState().editing);
  const runs = deck.element(desk.getState().page, bodyOf(desk).sourceId).text.paragraphs[0].runs;
  assert.deepEqual(
    runs.map(({ text, fontSize, fontFamily }) => [text, fontSize, fontFamily]),
    [
      ["큰 글", 28, "맑은 고딕"],
      ["작은 글", 20, "나눔고딕"],
    ],
  );
});

test("글이 있는 칸을 다시 열어 끝에서 「크게」를 누르면 그 줄 안에서 이어지고, 쓰지 않고 나오면 글이 그대로다", async () => {
  const { deck, desk, id, pick } = await openBody();
  type("부스");
  desk.commitText(leave(), desk.getState().editing);
  const paragraphs = () =>
    deck.element(desk.getState().page, id).text.paragraphs.map(({ runs }) => runs.map(({ text, fontSize }) => [text, fontSize]));
  const reopen = () => {
    openEditor(bodyOf(desk).text);
    desk.edit({ sourceId: id });
    // 글 칸은 줄의 바깥(글 칸의 끝)에 자리를 두고 열린다
    dom.getSelection().collapse(editor, editor.childNodes.length);
    desk.resizeText(1);
  };
  reopen();
  assert.equal(pick().size, 28);
  desk.commitText(leave(), desk.getState().editing);
  assert.deepEqual(paragraphs(), [[["부스", 24]]]);
  reopen();
  type(" 신청");
  desk.commitText(leave(), desk.getState().editing);
  assert.deepEqual(paragraphs(), [
    [
      ["부스", 24],
      [" 신청", 28],
    ],
  ]);
});
