import { Editor } from "@tiptap/core";
import { createMarkdownExtensions } from "./createMarkdownExtensions";
import { collectHeadings, countCharacters } from "./documentOutline";

jest.mock("./canvas/CanvasCodeEditor", () => ({
  __esModule: true,
  default: () => null,
}));

const open = (content: string) =>
  new Editor({
    extensions: createMarkdownExtensions({ editable: true }),
    content,
  });

describe("collectHeadings", () => {
  let editor: Editor;
  afterEach(() => editor?.destroy());

  test("제목을 차례대로 모은다", () => {
    editor = open("# 계획\n\n본문\n\n## 1. 목적\n\n### 세부\n\n## 2. 일정");
    expect(
      collectHeadings(editor.state.doc).map(({ level, text }) => [level, text])
    ).toEqual([
      [1, "계획"],
      [2, "1. 목적"],
      [3, "세부"],
      [2, "2. 일정"],
    ]);
  });

  test("pos는 그 제목 노드를 가리킨다", () => {
    editor = open("본문\n\n## 목적");
    const [item] = collectHeadings(editor.state.doc);
    expect(editor.state.doc.nodeAt(item.pos)?.type.name).toBe("heading");
  });

  test("빈 제목은 빼고, 제목이 없으면 빈 목록이다", () => {
    editor = open("본문만");
    expect(collectHeadings(editor.state.doc)).toEqual([]);
    editor.destroy();
    editor = new Editor({
      extensions: createMarkdownExtensions({ editable: true }),
      content: {
        type: "doc",
        content: [{ type: "heading", attrs: { level: 2 } }],
      },
    });
    expect(collectHeadings(editor.state.doc)).toEqual([]);
  });

  test("서식이 섞인 제목도 글자만 읽는다", () => {
    editor = open("## **굵은** 제목");
    expect(collectHeadings(editor.state.doc)[0].text).toBe("굵은 제목");
  });
});

describe("countCharacters", () => {
  let editor: Editor;
  afterEach(() => editor?.destroy());

  test("빈 문서는 0이다", () => {
    editor = open("");
    expect(countCharacters(editor.state.doc)).toBe(0);
  });

  test("공백을 포함해 세고 블록 사이는 세지 않는다", () => {
    editor = open("가 나\n\n다");
    expect(countCharacters(editor.state.doc)).toBe(4);
  });

  test("표·목록 안 글자도 센다", () => {
    editor = open("- 가나\n\n| 다 | 라 |\n| --- | --- |\n| 마 | 바 |\n");
    expect(countCharacters(editor.state.doc)).toBe(6);
  });

  test("그림 글자(이모지)는 한 글자로 센다", () => {
    editor = open("가😀나");
    expect(countCharacters(editor.state.doc)).toBe(3);
  });
});
