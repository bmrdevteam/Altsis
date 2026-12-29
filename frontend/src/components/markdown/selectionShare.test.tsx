import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { Editor } from "@tiptap/react";
import { createMarkdownExtensions } from "./createMarkdownExtensions";
import {
  getSharedSelectionText,
  hasActiveEditor,
  insertIntoActiveEditor,
  SHARED_SELECTION_MAX_CHARS,
} from "./extensions/selectionShare";
import { serializeEditorMarkdown } from "./serializeEditorMarkdown";
import SelectionCount from "./SelectionCount";

jest.mock("./canvas/CanvasCodeEditor", () => ({
  __esModule: true,
  default: () => null,
}));

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const open = (content: string, editable = true) =>
  new Editor({ extensions: createMarkdownExtensions({ editable }), content });

/** 문서에서 글자 text를 찾아 고른다. */
const select = (editor: Editor, text: string) => {
  let from = -1;
  editor.state.doc.descendants((node, pos) => {
    if (from < 0 && node.isText && node.text?.includes(text)) {
      from = pos + node.text.indexOf(text);
    }
  });
  editor.commands.setTextSelection({ from, to: from + text.length });
};

describe("고른 글 나누기", () => {
  let editor: Editor;
  let other: Editor | undefined;
  afterEach(() => {
    editor?.destroy();
    other?.destroy();
    other = undefined;
  });

  test("고른 것이 없으면 빈 문자열", () => {
    editor = open("첫 문단\n\n둘째 문단");
    editor.commands.setTextSelection(2);
    expect(getSharedSelectionText()).toBe("");
  });

  test("고른 글을 준다", () => {
    editor = open("첫 문단\n\n둘째 문단");
    select(editor, "둘째");
    expect(getSharedSelectionText()).toBe("둘째");
  });

  test("여러 블록에 걸쳐 고르면 줄을 나눠 준다", () => {
    editor = open("첫 문단\n\n둘째 문단");
    editor.commands.selectAll();
    expect(getSharedSelectionText()).toBe("첫 문단\n둘째 문단");
  });

  test("서식 기호 없이 글자만 준다", () => {
    editor = open("앞 **굵은 글** 뒤");
    editor.commands.selectAll();
    expect(getSharedSelectionText()).toBe("앞 굵은 글 뒤");
  });

  test("너무 길면 앞에서 자른다", () => {
    editor = open("가".repeat(SHARED_SELECTION_MAX_CHARS + 500));
    editor.commands.selectAll();
    expect(Array.from(getSharedSelectionText())).toHaveLength(
      SHARED_SELECTION_MAX_CHARS
    );
  });

  test("편집기가 여럿이면 마지막으로 고른 편집기를 본다", () => {
    editor = open("하나");
    other = open("둘");
    editor.commands.selectAll();
    other.commands.selectAll();
    expect(getSharedSelectionText()).toBe("둘");
    // 고른 범위가 바뀌어야 「마지막으로 고른 편집기」가 된다.
    editor.commands.setTextSelection(1);
    editor.commands.selectAll();
    expect(getSharedSelectionText()).toBe("하나");
  });

  test("편집기가 닫히면 고른 글도 사라진다", () => {
    editor = open("하나");
    editor.commands.selectAll();
    editor.destroy();
    expect(getSharedSelectionText()).toBe("");
  });

  test("보기 전용 편집기는 나누지 않는다", () => {
    editor = open("하나");
    editor.commands.selectAll();
    editor.destroy();
    other = open("읽기만 하는 글", false);
    other.commands.selectAll();
    expect(getSharedSelectionText()).toBe("");
  });
});

describe("답을 편집기에 넣기", () => {
  let editor: Editor;
  afterEach(() => editor?.destroy());

  test("열린 편집기가 없으면 넣지 못한다", () => {
    expect(hasActiveEditor()).toBe(false);
    expect(insertIntoActiveEditor("글")).toBe(false);
  });

  test("고른 자리를 답으로 바꾼다", () => {
    editor = open("첫 문단\n\n둘째 문단");
    select(editor, "둘째 문단");
    expect(hasActiveEditor()).toBe(true);
    expect(insertIntoActiveEditor("다듬은 문단")).toBe(true);
    expect(serializeEditorMarkdown(editor)).toBe("첫 문단\n\n다듬은 문단");
  });

  test("고른 것이 없으면 커서 자리에 넣는다", () => {
    editor = open("앞뒤");
    editor.commands.setTextSelection(2);
    insertIntoActiveEditor("가운데");
    expect(serializeEditorMarkdown(editor)).toBe("앞가운데뒤");
  });

  test("마크다운 서식을 살려 넣는다", () => {
    editor = open("첫 문단\n\n바꿀 곳");
    select(editor, "바꿀 곳");
    insertIntoActiveEditor("**굵게** 쓴 글\n\n- 하나\n- 둘");
    expect(serializeEditorMarkdown(editor)).toBe(
      "첫 문단\n\n**굵게** 쓴 글\n\n- 하나\n- 둘"
    );
  });

  test("넣은 것은 실행 취소로 되돌린다", () => {
    editor = open("첫 문단\n\n둘째 문단");
    const before = serializeEditorMarkdown(editor);
    select(editor, "둘째 문단");
    insertIntoActiveEditor("다듬은 문단");
    editor.commands.undo();
    expect(serializeEditorMarkdown(editor)).toBe(before);
  });

  test("빈 답은 넣지 않는다", () => {
    editor = open("글");
    editor.commands.selectAll();
    expect(insertIntoActiveEditor("   ")).toBe(false);
    expect(serializeEditorMarkdown(editor)).toBe("글");
  });
});

describe("SelectionCount", () => {
  let editor: Editor;
  let root: Root;
  let container: HTMLDivElement;

  beforeEach(() => {
    editor = open("첫 문단\n\n둘째 문단");
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
    act(() => root.render(<SelectionCount editor={editor} />));
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    editor.destroy();
  });

  test("고른 것이 없으면 아무것도 그리지 않는다", () => {
    expect(container.textContent).toBe("");
  });

  test("고르면 고른 글자 수를 보이고, 풀면 사라진다", () => {
    act(() => select(editor, "둘째"));
    expect(container.textContent).toBe("고름 2자");
    act(() => {
      editor.commands.setTextSelection(1);
    });
    expect(container.textContent).toBe("");
  });
});
