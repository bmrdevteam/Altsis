import { Editor } from "@tiptap/core";
import { createMarkdownExtensions } from "./createMarkdownExtensions";

jest.mock("./canvas/CanvasCodeEditor", () => ({ __esModule: true, default: () => null }));

const table = (...widths: (number | null)[]) =>
  `<table><tbody><tr>${widths.map((width) => `<td${width ? ` colwidth="${width}"` : ""}><p>칸</p></td>`).join("")}</tr></tbody></table>`;

let editor: Editor;
afterEach(() => editor.destroy());
const shown = () => Array.from(editor.view.dom.querySelectorAll("col")).map(({ style }) => style.width);

test("너비가 있던 열이 너비 없는 열로 바뀌면 옛 너비를 지운다", () => {
  editor = new Editor({ extensions: createMarkdownExtensions(), content: table(null, 36, 72) });
  expect(shown()).toEqual(["", "36px", "72px"]);
  const drawn = editor.view.dom.querySelector("table");
  editor.commands.setContent(table(112, null));
  expect(editor.view.dom.querySelector("table")).toBe(drawn); // 같은 뷰를 고쳐 쓴다
  expect(shown()).toEqual(["112px", ""]);
});

test("열 너비를 바꾼 뒤 실행 취소하면 처음 너비로 돌아간다", () => {
  editor = new Editor({ extensions: createMarkdownExtensions(), content: table(null, null) });
  editor.chain().setTextSelection(4).setCellAttribute("colwidth", [200]).run();
  expect(shown()).toEqual(["200px", ""]);
  editor.commands.undo();
  expect(shown()).toEqual(["", ""]);
});
