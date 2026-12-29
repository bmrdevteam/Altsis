import { act, render, waitFor } from "@testing-library/react";
import { Editor } from "@tiptap/react";
import { createMarkdownExtensions } from "./createMarkdownExtensions";
import { buildPrintClone } from "./printEditorContent";
import { serializeEditorMarkdown } from "./serializeEditorMarkdown";
import RibbonFor from "./testing/RibbonFor";

jest.mock("./canvas/CanvasCodeEditor", () => ({ __esModule: true, default: () => null }));

/** 문단 하나의 높이. A4 본문(257mm, 약 971px)에 셋이 들어간다. */
const HEIGHT = 300;
const text = "하나\n\n둘\n\n셋\n\n넷\n\n다섯";
let editor: Editor;
let root: HTMLDivElement;
let wide = true;

beforeEach(() => {
  window.localStorage.clear();
  wide = true;
  window.matchMedia = ((query: string) => ({ matches: wide, media: query, addEventListener: () => {}, removeEventListener: () => {} })) as never;
  window.requestAnimationFrame = (run) => window.setTimeout(() => run(0), 0);
  Object.defineProperty(HTMLElement.prototype, "offsetWidth", { configurable: true, value: 800 });
  // jsdom은 자리를 재지 않는다. 문단이 차례로 쌓인 것으로 본다.
  jest.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function rect(this: Element) {
    const at = this.tagName === "P" && this.parentElement ? Array.from(this.parentElement.querySelectorAll(":scope > p")).indexOf(this) : 0;
    const height = this.tagName === "P" ? HEIGHT : 0;
    return { top: at * HEIGHT, bottom: at * HEIGHT + height, height, width: 600, left: 0, right: 600 } as DOMRect;
  });
  Range.prototype.getClientRects = () => [] as never;
  root = document.createElement("div");
  root.setAttribute("data-editor-root", "");
  const mount = root.appendChild(document.createElement("div"));
  document.body.appendChild(root);
  editor = new Editor({ element: mount, extensions: createMarkdownExtensions({ editable: true }), content: text });
});
afterEach(() => {
  editor.destroy();
  root.remove();
  jest.restoreAllMocks();
  delete (HTMLElement.prototype as { offsetWidth?: number }).offsetWidth;
});

const settle = () => act(async () => void (await new Promise((resolve) => setTimeout(resolve, 30))));
const gaps = () => Array.from(editor.view.dom.querySelectorAll("[data-page-gap]"));

it("넘치는 문단 앞에 빈 칸을 끼우고, 저장하는 글과 인쇄 사본에는 남기지 않는다", async () => {
  const view = render(<RibbonFor editor={editor} pageViewDefault />);
  await settle();
  expect(gaps().map((gap) => gap.nextElementSibling?.textContent)).toEqual(["넷"]);
  expect(root.style.getPropertyValue("--page-count")).toBe("2");
  expect(serializeEditorMarkdown(editor)).toBe(text);
  expect(buildPrintClone(editor.view.dom).querySelector("[data-page-gap]")).toBeNull();
  expect(editor.can().undo()).toBe(false);

  act(() => void editor.commands.insertContentAt(0, "<p>앞</p>"));
  // 앞서 재는 데 오래 걸렸으면 잠깐(REST) 쉰 뒤에 다시 재므로, 정한 시간 대신 될 때까지 기다린다.
  await waitFor(() => expect(gaps().map((gap) => gap.nextElementSibling?.textContent)).toEqual(["셋"]));

  view.unmount();
  expect(gaps()).toEqual([]);
});
it("좁은 화면은 종이로 나누지 않는다", async () => {
  wide = false;
  render(<RibbonFor editor={editor} pageViewDefault />);
  await settle();
  expect(gaps()).toEqual([]);
  expect(root.hasAttribute("data-page-flow")).toBe(false);
});
