import { Editor } from "@tiptap/core";
import { createMarkdownExtensions } from "./createMarkdownExtensions";

jest.mock("./canvas/CanvasCodeEditor", () => ({
  __esModule: true,
  default: () => null,
}));

/** 글자를 하나씩 쳐 넣는다(입력 규칙이 돌게 한다). */
const type = (editor: Editor, text: string) => {
  for (const ch of text) {
    const { from, to } = editor.state.selection;
    const handled = editor.view.someProp("handleTextInput", (f) =>
      f(editor.view, from, to, ch, () =>
        editor.state.tr.insertText(ch, from, to)
      )
    );
    if (!handled)
      editor.view.dispatch(editor.state.tr.insertText(ch, from, to));
  }
};

const hasMath = (editor: Editor) => {
  let found = false;
  editor.state.doc.descendants((node) => {
    if (node.type.name.toLowerCase().includes("math")) found = true;
  });
  return found;
};

describe("쳐서 넣는 수식", () => {
  let editor: Editor;
  beforeEach(() => {
    editor = new Editor({
      extensions: createMarkdownExtensions({ editable: true }),
      content: "",
    });
    editor.commands.focus("end");
  });
  afterEach(() => editor.destroy());

  test("닫는 달러를 치면 수식이 된다", () => {
    type(editor, "넓이 $x^2$");
    expect(hasMath(editor)).toBe(true);
  });

  test("여는 백틱만 친 동안에는 수식으로 바꾸지 않는다", () => {
    type(editor, "값 `$x$");
    expect(hasMath(editor)).toBe(false);
    expect(editor.state.doc.textContent).toBe("값 `$x$");
  });

  test("백틱을 닫은 뒤에 쓴 달러는 수식이 된다", () => {
    type(editor, "`코드` 뒤 $y$");
    expect(hasMath(editor)).toBe(true);
  });
});
