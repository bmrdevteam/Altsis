import { createRef } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { Editor } from "@tiptap/core";
import { createMarkdownExtensions } from "components/markdown/createMarkdownExtensions";
import { serializeEditorMarkdown } from "components/markdown/serializeEditorMarkdown";
import AnswerActions from "./AnswerActions";

jest.mock("components/markdown/canvas/CanvasCodeEditor", () => ({
  __esModule: true,
  default: () => null,
}));

describe("AnswerActions의 「넣기」", () => {
  let editor: Editor | undefined;
  afterEach(() => {
    editor?.destroy();
    editor = undefined;
  });

  const openEditor = (content: string) => {
    editor = new Editor({
      extensions: createMarkdownExtensions({ editable: true }),
      content,
    });
    editor.commands.selectAll();
    return editor;
  };

  test("열린 글 에디터가 없으면 단추가 없다", () => {
    render(<AnswerActions content="다듬은 글" bodyRef={createRef()} />);
    expect(screen.queryByText("넣기")).toBeNull();
  });

  test("에디터가 열려 있으면 고른 자리에 답을 넣는다", () => {
    const opened = openEditor("고칠 글");
    render(<AnswerActions content="다듬은 글" bodyRef={createRef()} />);

    fireEvent.click(screen.getByText("넣기"));
    expect(serializeEditorMarkdown(opened)).toBe("다듬은 글");
    expect(screen.getByText("넣었어요")).toBeTruthy();
  });

  test("복사만 두는 답에는 단추가 없다", () => {
    openEditor("고칠 글");
    render(
      <AnswerActions content="다듬은 글" bodyRef={createRef()} copyOnly />
    );
    expect(screen.queryByText("넣기")).toBeNull();
  });
});
