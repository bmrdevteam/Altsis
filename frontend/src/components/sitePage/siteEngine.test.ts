import { mountSite, TSiteEngine } from "./siteEngine";
import { addPage, movePage, removePage, renamePage } from "./sitePages";
import { sitePage } from "./sitePage";
import { openSource } from "./siteSource";
import { TSiteState } from "./siteState";
import { dropOps } from "./siteTree";

const PAGE = `<section id="a"><h1>표지</h1></section><section id="b"><p>하나 둘 셋</p><div class="photo">사진</div><table><tbody><tr><td>가</td><td></td></tr><tr><td>다</td><td>라</td></tr></tbody></table></section>`;

let mounted: { engine: TSiteEngine; frame: HTMLIFrameElement }[] = [];
afterEach(() => {
  mounted.forEach(({ engine, frame }) => {
    engine.dispose();
    frame.remove();
  });
  mounted = [];
});

const setup = (body = PAGE) => {
  const site = openSource(sitePage(body));
  const frame = document.createElement("iframe");
  document.body.append(frame);
  const view = frame.contentWindow!;
  view.document.open();
  view.document.write(site.page());
  view.document.close();
  Object.assign(view, { scrollTo: () => undefined, focus: () => undefined });
  const doc = view.document;
  let state = {} as TSiteState;
  const calls = { onEdit: jest.fn(), onImage: jest.fn(), onRedraw: jest.fn() };
  const engine = mountSite(view, site, { ...calls, onState: (next) => (state = next) });
  mounted.push({ engine, frame });
  /** 검사기는 제 일을 끝낸 다음 차례에 알린다 */
  const later = () => new Promise<void>((resolve) => setTimeout(resolve));
  const fire = async (selector: string, type: string, init: MouseEventInit = {}) => {
    doc.querySelector(selector)!.dispatchEvent(new (view as any).MouseEvent(type, { bubbles: true, cancelable: true, ...init }));
    await later();
  };
  const key = async (name: string, init: KeyboardEventInit = {}) => {
    doc.body.dispatchEvent(new (view as any).KeyboardEvent("keydown", { key: name, bubbles: true, cancelable: true, ...init }));
    await later();
  };
  const ids = () => Array.from(doc.querySelectorAll("section")).map((section) => section.id);
  return {
    doc,
    view,
    site,
    engine,
    ...calls,
    later,
    fire,
    key,
    click: (selector: string) => fire(selector, "click"),
    ids,
    state: () => state,
  };
};

test("누른 칸을 옮기고, 복제하고, 지우고, 되돌린다", async () => {
  const { doc, engine, click, ids, onEdit, state } = setup();
  await click("#b");
  expect(state().pick).toMatchObject({ tag: "section", count: 1 });
  engine.move(-1);
  expect(ids()).toEqual(["b", "a"]);
  engine.duplicate();
  expect(ids()).toEqual(["b", "b-copy", "a"]);
  engine.remove();
  expect(ids()).toEqual(["b", "a"]);
  expect(state().pick).toBeNull();
  engine.undo();
  engine.undo();
  engine.undo();
  expect(ids()).toEqual(["a", "b"]);
  expect(state()).toMatchObject({ canUndo: false, canRedo: true });
  engine.redo();
  expect(ids()).toEqual(["b", "a"]);
  expect(onEdit).toHaveBeenCalled();
  expect(doc.querySelectorAll("section[data-gx-sid]")).toHaveLength(2);
});

test("새 칸은 고른 것이 든 칸 다음에, 고르지 않았으면 맨 끝에 들어간다", async () => {
  const { engine, click, ids } = setup();
  engine.addSection('<section id="z"></section>');
  expect(ids()).toEqual(["a", "b", "z"]);
  await click("h1");
  engine.addSection('<section id="y"></section>');
  expect(ids()).toEqual(["a", "y", "b", "z"]);
});

test("새 요소는 고른 글 다음에, 칸을 골랐으면 그 안에 들어간다", async () => {
  const { doc, engine, click } = setup();
  await click("p");
  engine.add("<h2>새 제목</h2>");
  expect(doc.querySelector("p + h2")?.textContent).toBe("새 제목");
  await click("#a");
  engine.add("<hr>");
  expect(doc.querySelector("#a > hr")).not.toBeNull();
});

test("글을 고치면 치는 동안에도 읽을 수 있고, 끝나면 되돌릴 수 있다", async () => {
  const { doc, engine, fire, key, onEdit, state } = setup();
  await fire("h1", "dblclick");
  const heading = doc.querySelector("h1")!;
  expect(heading.getAttribute("contenteditable")).toBe("true");
  heading.firstChild!.textContent = "새 <표지>";
  heading.dispatchEvent(new Event("input", { bubbles: true }));
  expect(engine.read()).toContain("<h1>새 &lt;표지&gt;</h1>");
  expect(heading.getAttribute("contenteditable")).toBe("true");
  await key("Escape");
  expect(onEdit).toHaveBeenCalled();
  expect(heading.hasAttribute("contenteditable")).toBe(false);
  expect(state().canUndo).toBe(true);
  engine.undo();
  expect(doc.querySelector("h1")?.textContent).toBe("표지");
});

test("글을 치는 동안에도 「실행 취소」가 켜져 있고, 누르면 친 글이 되돌아간다", async () => {
  const { doc, engine, fire, state } = setup();
  await fire("h1", "dblclick");
  expect(state().canUndo).toBe(false);
  const heading = doc.querySelector("h1")!;
  heading.firstChild!.textContent = "새 표지";
  await fire("h1", "input");
  expect(heading.getAttribute("contenteditable")).toBe("true");
  expect(state().canUndo).toBe(true);
  engine.undo();
  expect(doc.querySelector("h1")?.textContent).toBe("표지");
  expect(state()).toMatchObject({ canUndo: false, canRedo: true });
});

test("줄을 바꾼 글도 화면과 문서의 번호가 맞는다", async () => {
  const { doc, engine, fire, key, site } = setup();
  await fire("h1", "dblclick");
  doc.querySelector("h1")!.innerHTML = "표지<br>둘째 줄";
  await key("Escape");
  expect(engine.read()).toContain("<h1>표지<br>둘째 줄</h1>");
  const line = doc.querySelector("h1 br")!;
  expect(site.map().bySid.get(Number(line.getAttribute("data-gx-sid")))?.tag).toBe("br");
});

test("글자 모양은 고른 낱말에만, 고르지 않았으면 요소에 들어간다", async () => {
  const { doc, view, engine, click, later, state } = setup();
  await click("p");
  engine.setStyle({ "text-align": "center" });
  expect(doc.querySelector("p")!.style.textAlign).toBe("center");
  expect(engine.read()).toContain('<p style="text-align: center">하나 둘 셋</p>');

  const range = doc.createRange();
  range.setStart(doc.querySelector("p")!.firstChild!, 3);
  range.setEnd(doc.querySelector("p")!.firstChild!, 4);
  view.getSelection()!.removeAllRanges();
  view.getSelection()!.addRange(range);
  doc.dispatchEvent(new Event("selectionchange"));
  await later();
  expect(state().words).toBe(true);
  engine.bold();
  expect(engine.read()).toContain("하나 <strong>둘</strong> 셋");
  expect(state().pick?.tag).toBe("strong");
  engine.bold();
  expect(engine.read()).toContain(">하나 둘 셋</p>");
});

test("칸 끝의 요소를 더 옮기면 옆 칸 안으로 들어간다", async () => {
  const { doc, engine, click } = setup('<section id="a"><h1>표지</h1><p>소개</p></section><section id="b"><h2>다음</h2></section>');
  await click("p");
  engine.move(1);
  expect(doc.querySelector("#b > p + h2")).not.toBeNull();
  engine.move(-1);
  expect(doc.querySelector("#a > h1 + p")).not.toBeNull();
  engine.move(-1);
  engine.move(-1);
  expect(doc.querySelector("#a > p + h1")).not.toBeNull();
});

test("칸에 혼자 든 요소는 칸째 옮기고 지워 빈 칸이 남지 않는다", async () => {
  const { engine, click, ids } = setup();
  await click("h1");
  engine.move(1);
  expect(ids()).toEqual(["b", "a"]);
  engine.undo();
  await click("h1");
  engine.remove();
  expect(ids()).toEqual(["b"]);
});

test("끌어다 놓은 요소는 칸 안에 들어가고, 비게 된 칸은 없어진다", () => {
  const drop = (from: string, position: "before" | "after", to: string) => {
    const site = openSource(sitePage('<section id="a"><h1>표지</h1></section><section id="b"><h2>제목</h2><p>글</p></section>'));
    const find = (name: string) =>
      site.map().elements.find((entry) =>
        site
          .text()
          .slice(...entry.startTag)
          .includes(name),
      )!;
    site.run(dropOps(site.text(), site.map(), find(from), position, find(to)), null);
    return site
      .text()
      .replace(/^[^]*<body>|<\/body>[^]*$/g, "")
      .replace(/\s*\n\s*/g, "");
  };
  expect(drop("<h1", "after", "<h2")).toBe('<section id="b"><h2>제목</h2><h1>표지</h1><p>글</p></section>');
  expect(drop("<p", "before", 'id="a"')).toBe('<section id="a"><p>글</p><h1>표지</h1></section><section id="b"><h2>제목</h2></section>');
  expect(drop("<p", "after", 'id="b"')).toBe('<section id="a"><h1>표지</h1></section><section id="b"><h2>제목</h2><p>글</p></section>');
  expect(drop('id="b"', "before", 'id="a"')).toBe(
    '<section id="b"><h2>제목</h2><p>글</p></section><section id="a"><h1>표지</h1></section>',
  );
});

test("글을 치기 시작하면 크기 손잡이가 숨는다", async () => {
  const { doc, click, fire } = setup();
  const shown = () =>
    Array.from(doc.querySelectorAll<HTMLElement>("[data-gx-inspector-grip]")).filter((grip) => grip.style.display !== "none").length;
  await click("#b");
  expect(shown()).toBe(1);
  await fire("p", "dblclick");
  expect(doc.querySelector("p")!.isContentEditable || doc.querySelector("p")!.hasAttribute("contenteditable")).toBe(true);
  expect(shown()).toBe(0);
});

test("표의 칸에서 복제하고 지우면 그 줄이 늘고 준다", async () => {
  const { doc, engine, click } = setup();
  await click("td");
  engine.duplicate();
  expect(doc.querySelectorAll("tr")).toHaveLength(3);
  await click("td");
  engine.remove();
  expect(doc.querySelectorAll("tr")).toHaveLength(2);
});

test("빈 칸에도 글을 쓸 수 있다", async () => {
  const { doc, click } = setup();
  await click("td:nth-child(2)");
  expect(doc.querySelector("td:nth-child(2)")!.getAttribute("contenteditable")).toBe("true");
});

test("사진 자리를 누르고 고른 사진이 그 자리에 들어간다", async () => {
  const { doc, engine, click, state } = setup();
  const data = "data:image/png;base64,iVBORw0KGgo=";
  await click(".photo");
  expect(state().pick?.photo).toBe(true);
  engine.setImage(data, "나무");
  expect(doc.querySelector(".photo")).toBeNull();
  expect(state().pick).toMatchObject({ tag: "img", photo: true });
  expect(engine.read()).toContain(`<img src="${data}" alt="나무">`);
});

test("링크를 걸고 푼다", async () => {
  const { engine, click, state } = setup();
  await click("p");
  engine.setLink("https://school.example/?a=1&b=2");
  expect(engine.read()).toContain('<p><a href="https://school.example/?a=1&amp;b=2">하나 둘 셋</a></p>');
  expect(state().pick).toMatchObject({ tag: "a", link: "https://school.example/?a=1&b=2" });
  engine.setLink("");
  expect(engine.read()).toContain("<p>하나 둘 셋</p>");
});

test("대표 색은 문서에 적히고 되돌아간다", () => {
  const { engine, state } = setup();
  engine.setColor("#0f766e");
  expect(state().color).toBe("#0f766e");
  expect(engine.read()).toContain('<html style="--site: #0f766e">');
  engine.undo();
  expect(state().color).toBe("");
});

test("내보낸 문서에는 편집용 표시가 없다", async () => {
  const { engine, click } = setup();
  await click("h1");
  engine.setBlock("h2");
  const html = engine.read();
  expect(html).toContain('<section id="a"><h2>표지</h2></section>');
  expect(html).not.toMatch(/data-gx|contenteditable|http-equiv/);
});

test("스타일까지 달라지면 새로 그려 달라고 한다", () => {
  const { engine, site, onRedraw } = setup();
  site.replace(site.text().replace("표지", "둘째 표지").replace("<style>", "<style>h1 { color: red; }"));
  engine.undo();
  expect(onRedraw).not.toHaveBeenCalled(); // 그려 둔 스타일로 돌아왔다
  engine.redo();
  expect(onRedraw).toHaveBeenCalledTimes(1);
});

test("붙여 넣은 그림은 그림으로 보내고, 붙여 넣은 글에서 스크립트는 뺀다", async () => {
  const { doc, engine, click, onImage } = setup();
  const paste = (data: { files?: File[]; html?: string }) => {
    const event = new Event("paste", { bubbles: true, cancelable: true });
    Object.assign(event, {
      clipboardData: { files: data.files ?? [], getData: (type: string) => (type === "text/html" && data.html) || "" },
    });
    doc.querySelector("h1")!.dispatchEvent(event);
    return event;
  };
  const image = new File(["x"], "a.png", { type: "image/png" });
  expect(paste({ files: [image] }).defaultPrevented).toBe(true);
  expect(onImage).toHaveBeenCalledWith(image);
  await click("p");
  paste({ html: '<h3 onclick="x()">붙임</h3><script>x()</script><style>p{}</style>' });
  expect(engine.read()).toContain("<h3>붙임</h3>");
  expect(engine.read()).not.toMatch(/onclick|<script|p\{\}/);
});

test("손가락으로 누르면 글의 빈 자리여도 바로 쓰기 시작한다", async () => {
  const { doc, view, fire } = setup();
  const editing = () => doc.querySelector("p")!.getAttribute("contenteditable");
  // jsdom은 글자 자리를 재지 못해, 누른 곳이 늘 글자 밖이다
  Object.assign(view.Range.prototype, { getClientRects: () => [] });
  await fire("p", "click");
  expect(editing()).toBeNull();
  const touch = Object.assign(new view.Event("pointerdown", { bubbles: true }), { pointerType: "touch" });
  doc.querySelector("p")!.dispatchEvent(touch);
  await fire("p", "click");
  expect(editing()).not.toBeNull();
});

const WORDS = { home: "홈", page: "쪽 2", text: "내용" };
const shown = (doc: Document) => doc.querySelector("main[data-here]")?.textContent?.trim();

test("새 쪽을 더하면 메뉴가 생기고 그 쪽이 펼쳐지며, 한 번에 되돌아간다", () => {
  const { doc, engine, state, site } = setup();
  const before = engine.read();
  engine.editPages((next) => addPage(next, WORDS));
  expect(state().pages.map(({ name }) => name)).toEqual(["홈", "쪽 2"]);
  expect(state().page).toBe("page-2");
  expect(shown(doc)).toBe("쪽 2내용");
  expect(doc.querySelector("header strong")?.textContent).toBe("표지");
  // 보이는 쪽의 표시는 글에 남지 않는다
  expect(engine.read()).not.toMatch(/data-here(?!\])/);
  engine.undo();
  expect(engine.read()).toBe(before);
  expect(state().pages).toEqual([]);
  expect(site.canRedo()).toBe(true);
});

test("쪽의 이름을 바꾸면 메뉴와 큰 제목이 함께 바뀌고, 차례를 옮기면 메뉴도 따라간다", () => {
  const { doc, engine, state } = setup();
  engine.editPages((next) => addPage(next, WORDS));
  engine.editPages((next) => renamePage(next, "page-2", "입학 안내"));
  expect(state().pages[1].name).toBe("입학 안내");
  expect(doc.querySelector("#page-2 h1")?.textContent).toBe("입학 안내");
  engine.editPages((next) => movePage(next, "page-2", -1));
  expect(state().pages.map(({ id }) => id)).toEqual(["page-2", "page-1"]);
  expect(Array.from(doc.querySelectorAll("nav a"), (link) => link.textContent)).toEqual(["입학 안내", "홈"]);
});

test("쪽을 빼고 하나만 남으면 한 쪽짜리로 돌아간다", () => {
  const { doc, engine, state, ids } = setup();
  engine.editPages((next) => addPage(next, WORDS));
  engine.editPages((next) => removePage(next, "page-2"));
  expect(state().pages).toEqual([]);
  expect(doc.querySelector("main, nav a, style[data-pages]")).toBeNull();
  expect(ids()).toEqual(["a", "b"]);
});

test("새 칸은 보이는 쪽에 들어가고, 칸은 쪽 밖으로 나가지 않는다", async () => {
  const { doc, engine, click } = setup();
  engine.editPages((next) => addPage(next, WORDS));
  engine.addSection("<section id=\"n\"><p>새 칸</p></section>");
  expect(doc.querySelector("#page-2 #n")).not.toBeNull();
  await click("#n");
  engine.move(1);
  expect(doc.querySelector("#page-2 #n")).not.toBeNull();
  await click("header strong");
  engine.addSection("<section id=\"m\"><p>또 새 칸</p></section>");
  expect(doc.querySelector("#page-2 #m")).not.toBeNull();
  // 바깥을 골라도 쪽 자체는 고르지 않는다. 지우기가 쪽을 통째로 지우지 않게 한다.
  await click("#m");
  engine.outer();
  engine.remove();
  expect(doc.querySelector("#page-2")).not.toBeNull();
});

test("찾은 것을 하나씩, 모두 바꾸고 다른 쪽에 있으면 그 쪽을 펼친다", () => {
  const { doc, engine, state } = setup(`<section><h1>학교 소개</h1><p>우리 <b>학</b>교는 &amp; 학교다</p></section>`);
  engine.editPages((next) => addPage(next, { ...WORDS, page: "학교 급식" }));
  // 머리의 이름과 메뉴에서도 찾는다: 학교 소개 / 홈·학교 급식 / 제목 / 학+교, 학교 / 학교 급식
  expect(engine.finder.look("학교", 0)).toBe(6);
  engine.finder.go(3);
  expect(state().page).toBe("page-1");
  expect(engine.finder.put("학교", 3, "A&B")).toBe(true);
  expect(doc.querySelector("#page-1 p")?.textContent).toBe("우리 A&B는 & 학교다");
  expect(engine.finder.put("학교", "all", "마을")).toBe(true);
  expect(doc.body.textContent).not.toContain("학교");
  expect(doc.querySelector("nav")?.textContent).toBe("홈마을 급식");
  engine.undo();
  expect(engine.finder.look("학교", 0)).toBe(5);
  expect(engine.finder.look("없는 말", 0)).toBe(0);
});
