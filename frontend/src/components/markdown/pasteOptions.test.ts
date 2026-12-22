import { Editor } from "@tiptap/core";
import { createMarkdownExtensions } from "./createMarkdownExtensions";
import { getPasteRange, rangeHasFormatting } from "./extensions/pasteOptions";
import { serializeEditorMarkdown } from "./serializeEditorMarkdown";

jest.mock("./canvas/CanvasCodeEditor", () => ({
  __esModule: true,
  default: () => null,
}));

const open = (content: string) =>
  new Editor({
    extensions: createMarkdownExtensions({ editable: true }),
    content,
  });

/** 붙여넣기처럼 표시한 거래로 내용을 넣는다(브라우저 붙여넣기와 같은 표시). */
const paste = (editor: Editor, content: unknown, at?: number) => {
  if (at !== undefined) editor.commands.setTextSelection(at);
  editor
    .chain()
    .command(({ tr }) => {
      tr.setMeta("paste", true).setMeta("uiEvent", "paste");
      return true;
    })
    .insertContent(content as any)
    .run();
};

const styled = (text: string, attrs: Record<string, string>) => ({
  type: "text",
  text,
  marks: [{ type: "textStyle", attrs }],
});

describe("붙여넣기 선택", () => {
  let editor: Editor;
  afterEach(() => editor?.destroy());

  test("서식이 든 글을 붙이면 범위를 기억한다", () => {
    editor = open("앞 뒤");
    paste(editor, [styled("빨강", { color: "#e03131" })], 3);
    const range = getPasteRange(editor);
    expect(range).not.toBeNull();
    expect(editor.state.doc.textBetween(range!.from, range!.to)).toBe("빨강");
  });

  test("서식 없는 글을 붙이면 기억하지 않는다", () => {
    editor = open("앞 뒤");
    paste(editor, "그냥 글", 3);
    expect(getPasteRange(editor)).toBeNull();
  });

  test("붙여넣기가 아닌 편집은 기억하지 않고, 기억한 것도 잊는다", () => {
    editor = open("앞 뒤");
    editor.commands.insertContent([styled("빨강", { color: "#e03131" })]);
    expect(getPasteRange(editor)).toBeNull();
    paste(editor, [styled("파랑", { color: "#1971c2" })]);
    expect(getPasteRange(editor)).not.toBeNull();
    editor.commands.insertContent("x");
    expect(getPasteRange(editor)).toBeNull();
  });

  test("커서만 옮기면 기억이 남는다", () => {
    editor = open("앞 뒤");
    paste(editor, [styled("빨강", { color: "#e03131" })], 3);
    editor.commands.setTextSelection(1);
    expect(getPasteRange(editor)).not.toBeNull();
  });

  test("문서에 맞춤은 색·크기·글꼴·형광펜을 걷고 굵게와 링크는 남긴다", () => {
    editor = open("앞 뒤");
    paste(
      editor,
      [
        {
          type: "text",
          text: "굵은 빨강",
          marks: [
            { type: "bold" },
            { type: "textStyle", attrs: { color: "#e03131", fontSize: "20px" } },
            { type: "highlight", attrs: { color: "#ffec99" } },
          ],
        },
        {
          type: "text",
          text: "링크",
          marks: [{ type: "link", attrs: { href: "https://example.com" } }],
        },
      ],
      3
    );
    expect(editor.commands.pasteMatchDocument()).toBe(true);
    expect(serializeEditorMarkdown(editor)).toBe(
      "앞 **굵은 빨강**[링크](https://example.com)뒤"
    );
    expect(getPasteRange(editor)).toBeNull();
  });

  test("문서에 맞춤은 정렬·줄 간격과 표 칸 꾸밈을 걷고 표는 남긴다", () => {
    editor = open("앞");
    paste(editor, [
      { type: "paragraph", attrs: { textAlign: "center", lineHeight: 2 }, content: [{ type: "text", text: "가운데" }] },
      {
        type: "table",
        content: [
          {
            type: "tableRow",
            content: [
              {
                type: "tableCell",
                attrs: { backgroundColor: "#ffec99", borderColor: "#e03131" },
                content: [{ type: "paragraph", content: [{ type: "text", text: "칸" }] }],
              },
            ],
          },
        ],
      },
    ]);
    editor.commands.pasteMatchDocument();
    const json = JSON.stringify(editor.getJSON());
    expect(json).not.toContain("center");
    expect(json).not.toContain("#ffec99");
    expect(json).not.toContain("#e03131");
    expect(json).toContain('"type":"table"');
    expect(editor.state.doc.textContent).toContain("가운데");
  });

  test("글자만은 서식과 구조를 걷고 줄마다 문단으로 남긴다", () => {
    editor = open("앞");
    editor.commands.setTextSelection(editor.state.doc.content.size - 1);
    paste(editor, [
      { type: "heading", attrs: { level: 2 }, content: [styled("제목", { color: "#e03131" })] },
      {
        type: "bulletList",
        content: [
          { type: "listItem", content: [{ type: "paragraph", content: [{ type: "text", text: "항목", marks: [{ type: "bold" }] }] }] },
        ],
      },
    ]);
    expect(editor.commands.pasteAsPlainText()).toBe(true);
    const json = JSON.stringify(editor.getJSON());
    expect(json).not.toContain("heading");
    expect(json).not.toContain("bulletList");
    expect(json).not.toContain("marks");
    expect(editor.state.doc.textContent).toBe("앞제목항목");
    expect(getPasteRange(editor)).toBeNull();
  });

  test("문단 가운데에 붙인 글자만은 앞뒤 글과 한 문단으로 이어진다", () => {
    editor = open("앞 뒤");
    paste(editor, [styled("빨강", { color: "#e03131" })], 3);
    editor.commands.pasteAsPlainText();
    expect(editor.getJSON().content).toHaveLength(1);
    expect(editor.state.doc.textContent).toBe("앞 빨강뒤");
  });

  test("고친 것은 실행 취소 한 번에 붙여넣은 모양으로 돌아간다", () => {
    editor = open("앞 뒤");
    paste(editor, [styled("빨강", { color: "#e03131" })], 3);
    const pasted = serializeEditorMarkdown(editor);
    editor.commands.pasteAsPlainText();
    editor.commands.undo();
    expect(serializeEditorMarkdown(editor)).toBe(pasted);
  });

  test("닫기는 내용을 바꾸지 않고 잊는다", () => {
    editor = open("앞 뒤");
    paste(editor, [styled("빨강", { color: "#e03131" })], 3);
    const before = serializeEditorMarkdown(editor);
    expect(editor.commands.dismissPasteOptions()).toBe(true);
    expect(serializeEditorMarkdown(editor)).toBe(before);
    expect(getPasteRange(editor)).toBeNull();
    expect(editor.commands.dismissPasteOptions()).toBe(false);
  });

  test("기억한 것이 없으면 명령이 실패한다", () => {
    editor = open("앞 뒤");
    expect(editor.commands.pasteAsPlainText()).toBe(false);
    expect(editor.commands.pasteMatchDocument()).toBe(false);
  });
});

describe("rangeHasFormatting", () => {
  let editor: Editor;
  afterEach(() => editor?.destroy());
  const whole = () => ({ from: 0, to: editor.state.doc.content.size });

  test("보통 문단과 줄바꿈만 있으면 서식이 없다", () => {
    editor = open("가\\\n나\n\n다");
    expect(rangeHasFormatting(editor.state.doc, whole())).toBe(false);
  });

  test("굵게·제목·목록·표·정렬은 서식이다", () => {
    for (const content of ["**굵게**", "## 제목", "- 항목", "| 가 |\n| --- |\n| 나 |\n", '<p style="text-align: center">가운데</p>']) {
      editor = open(content);
      expect(rangeHasFormatting(editor.state.doc, whole())).toBe(true);
      editor.destroy();
    }
    editor = open("");
  });
});
