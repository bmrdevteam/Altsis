import { Editor } from "@tiptap/core";
import { createMarkdownExtensions } from "./createMarkdownExtensions";
import {
  dropEditorTrailingParagraph,
  serializeEditorMarkdown,
} from "./serializeEditorMarkdown";

jest.mock("./canvas/CanvasCodeEditor", () => ({
  __esModule: true,
  default: () => null,
}));

const open = (content: string) =>
  new Editor({
    extensions: createMarkdownExtensions({ editable: true }),
    content,
  });

describe("편집기가 붙인 끝 빈 문단", () => {
  let editor: Editor;
  afterEach(() => editor?.destroy());

  test.each([
    ["목록", "- 가\n- 나"],
    ["할 일 목록", "- [ ] 할 일"],
    ["코드 블록", "```\ncode\n```"],
  ])(
    "%s으로 끝나는 문서를 고쳐도 끝에 빈 문단이 저장되지 않는다",
    (_name, md) => {
      editor = open(md);
      editor.commands.focus("start");
      editor.commands.insertContent("x");
      const saved = serializeEditorMarkdown(editor);
      expect(saved).toContain("x");
      expect(saved).not.toContain("<p></p>");
    }
  );

  test("표로 끝나는 문서를 고쳐도 끝에 빈 문단이 저장되지 않는다", () => {
    editor = open("글\n\n| a | b |\n| --- | --- |\n| 1 | 2 |");
    editor.commands.insertContentAt(1, "x");
    expect(serializeEditorMarkdown(editor)).not.toContain("<p></p>");
  });

  test("문단 뒤에 일부러 넣은 빈 줄은 남긴다", () => {
    editor = open("본문\n\n<p></p>");
    editor.commands.insertContentAt(1, "x");
    expect(serializeEditorMarkdown(editor)).toBe("x본문\n\n<p></p>");
  });

  test("빈 문단 하나뿐인 문서는 그대로 둔다", () => {
    editor = open("");
    const { doc } = editor.state;
    expect(doc.childCount).toBe(1);
    expect(dropEditorTrailingParagraph(doc)).toBe(doc);
  });
});
