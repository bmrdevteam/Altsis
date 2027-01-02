/** 활동지의 밑줄 빈칸: 줄 맨 앞에 있어도 글을 쓰고 저장한 뒤에 그대로 남는다 */
import { Editor } from "@tiptap/core";
import { createMarkdownExtensions } from "./createMarkdownExtensions";
import { serializeEditorMarkdown } from "./serializeEditorMarkdown";

jest.mock("./canvas/CanvasCodeEditor", () => ({ __esModule: true, default: () => null }));

const BLANK = "\u00a0".repeat(7);
const typed = (content: string) => {
  const editor = new Editor({ extensions: createMarkdownExtensions({ editable: true }), content });
  try {
    editor.commands.insertContentAt(editor.state.doc.content.size - 1, "끝");
    return serializeEditorMarkdown(editor);
  } finally {
    editor.destroy();
  }
};

test("밑줄 친 공백은 들여쓰기가 되지 않는다", () => {
  expect(typed(`<p><u>${BLANK}</u>학년</p>`)).toBe(`<u>${BLANK}</u>학년끝`);
});

test("밑줄이 없는 줄 앞 공백은 전처럼 들여쓰기가 된다", () => {
  expect(typed(`<p>${BLANK}학년</p>`)).toContain("padding-left: 7ch");
});
