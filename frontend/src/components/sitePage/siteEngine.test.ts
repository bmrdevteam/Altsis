import { mountSite, TSiteState } from "./siteEngine";

const PAGE = `<section id="a"><h1>표지</h1></section><section id="b"><div class="cards"><div>하나</div></div><div class="photo">사진</div></section>`;

const setup = (body = PAGE) => {
  const doc = document.implementation.createHTMLDocument("소개");
  doc.body.innerHTML = body;
  let state = {} as TSiteState;
  const onEdit = jest.fn();
  const onImage = jest.fn();
  const engine = mountSite(doc, { onEdit, onState: (next) => (state = next), onImage });
  const press = (selector: string) => doc.querySelector(selector)!.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
  const ids = () => Array.from(doc.querySelectorAll("section")).map((section) => section.id);
  return { doc, engine, onEdit, onImage, press, ids, state: () => state };
};

test("누른 칸을 옮기고, 복제하고, 지우고, 되돌린다", () => {
  const { engine, press, ids, onEdit, state } = setup();
  press("#b div");
  expect(state().section).toMatchObject({ first: false, last: true, repeats: true });
  engine.moveSection(-1);
  expect(ids()).toEqual(["b", "a"]);
  engine.copySection();
  expect(ids()).toEqual(["b", "b", "a"]);
  engine.removeSection();
  expect(ids()).toEqual(["b", "a"]);
  engine.undo();
  engine.undo();
  engine.undo();
  expect(ids()).toEqual(["a", "b"]);
  expect(state()).toMatchObject({ canUndo: false, canRedo: true });
  engine.redo();
  expect(ids()).toEqual(["b", "a"]);
  expect(onEdit).toHaveBeenCalled();
});

test("새 칸은 고른 칸 다음에, 고르지 않았으면 맨 끝에 들어간다", () => {
  const { engine, press, ids } = setup();
  engine.addSection('<section id="z"></section>');
  expect(ids()).toEqual(["a", "b", "z"]);
  press("h1");
  engine.addSection('<section id="y"></section>');
  expect(ids()).toEqual(["a", "y", "b", "z"]);
});

test("카드를 더하고 빼되 마지막 하나는 남긴다", () => {
  const { doc, engine, press } = setup();
  press(".cards div");
  engine.repeat(1);
  expect(doc.querySelectorAll(".cards > div")).toHaveLength(2);
  engine.repeat(-1);
  engine.repeat(-1);
  expect(doc.querySelectorAll(".cards > div")).toHaveLength(1);
});

test("고른 사진 자리를 바꾸고, 담은 그림은 내보낼 때 원래 주소로 돌아간다", () => {
  const { doc, engine, press, state } = setup();
  const data = "data:image/png;base64,iVBORw0KGgo=";
  press(".photo");
  expect(state().photo).toBe(true);
  engine.setImage(data, "나무");
  expect(doc.querySelector(".photo")).toBeNull();
  expect(doc.querySelector("img")!.src).toMatch(/^blob:/);
  expect(engine.read()).toContain(`<img src="${data}" alt="나무">`);
});

test("대표 색은 문서에 적히고 되돌아간다", () => {
  const { engine, state } = setup();
  engine.setColor("#0f766e");
  expect(engine.read()).toMatch(/<html style="--site:\s*#0f766e;?">/);
  engine.undo();
  expect(state().color).toBe("");
});

test("내보낸 문서에는 편집용 표시가 없다", () => {
  const { engine, press } = setup();
  press("h1");
  const html = engine.read();
  expect(html).toMatch(/^<!DOCTYPE html>/);
  expect(html).not.toMatch(/data-site|contenteditable|spellcheck/);
  expect(html).toContain('<section id="a"><h1>표지</h1></section>');
});

test("붙여 넣은 그림은 그림으로 보낸다", () => {
  const { doc, onImage } = setup();
  const image = new File(["x"], "a.png", { type: "image/png" });
  const event = new Event("paste", { bubbles: true, cancelable: true });
  Object.assign(event, { clipboardData: { files: [image], getData: () => "" } });
  doc.querySelector("h1")!.dispatchEvent(event);
  expect(event.defaultPrevented).toBe(true);
  expect(onImage).toHaveBeenCalledWith(image);
});
