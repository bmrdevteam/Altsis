import { Editor } from "@tiptap/core";
import { createMarkdownExtensions } from "./createMarkdownExtensions";
import { documentToBlocks } from "./exportBlocks";
import { documentPageSetup } from "./extensions/pageNodes";
import { serializeEditorMarkdown } from "./serializeEditorMarkdown";
import { paintFormat, pickFormat } from "./useFormatPainter";

jest.mock("./canvas/CanvasCodeEditor", () => ({ __esModule: true, default: () => null }));

let editor: Editor;
const open = (content: string, editable = true) => {
  editor = new Editor({ editable, extensions: createMarkdownExtensions({ editable }), content });
  return editor;
};
/** 그 글자의 자리 */
const at = (text: string) => {
  let found = -1;
  editor.state.doc.descendants((node, pos) => {
    const index = node.isText ? (node.text ?? "").indexOf(text) : -1;
    if (index >= 0 && found < 0) found = pos + index;
  });
  return found;
};
const names = () => editor.getJSON().content?.map(({ type }) => type);
afterEach(() => editor.destroy());

test("쪽 나누기는 커서에서 문단을 가르고, 표 안이면 표 뒤에서 나눈다", () => {
  open("앞쪽뒤쪽");
  editor.commands.setTextSelection(at("뒤쪽"));
  editor.commands.setPageBreak();
  expect(names()).toEqual(["paragraph", "pageBreak", "paragraph"]);
  editor.commands.insertContent("새 글 ");
  expect(serializeEditorMarkdown(editor)).toBe('앞쪽\n\n<div data-page-break=""></div>\n\n새 글 뒤쪽');
  editor.commands.undo();
  editor.destroy();
  open("| 가 |\n| --- |\n| 나 |\n\n끝");
  editor.commands.setTextSelection(at("나"));
  editor.commands.setPageBreak();
  expect(names()).toEqual(["table", "pageBreak", "paragraph"]);
});

test("용지 모양은 늘 맨 앞에 하나뿐이고, 글을 모두 지워도 남으며, 기본으로 돌리면 사라진다", () => {
  open("본문");
  editor.commands.setPageSetup({ landscape: true, header: " 별무리\n학교 " });
  expect(names()).toEqual(["pageSetup", "paragraph"]);
  expect(documentPageSetup(editor.state.doc)).toMatchObject({ landscape: true, header: "별무리 학교", margin: "normal" });
  editor.chain().selectAll().deleteSelection().run();
  expect(documentPageSetup(editor.state.doc).landscape).toBe(true);
  editor.commands.insertContentAt(0, "<p>앞에 붙인 글</p>");
  expect(names()?.[0]).toBe("pageSetup");
  editor.commands.setPageSetup({ landscape: false, header: "" });
  expect(names()).not.toContain("pageSetup");
});

test("다른 글을 통째로 넣으면 그 글의 용지를 따른다", () => {
  open('<div data-page-setup data-landscape="true"></div>\n\n본문');
  expect(documentPageSetup(editor.state.doc).landscape).toBe(true);
  editor.commands.setContent("새 글");
  expect(documentPageSetup(editor.state.doc).landscape).toBe(false);
});

test("목차는 제목을 고치면 따라 바뀌고, 읽는 화면에서도 보인다", () => {
  open('<div data-toc></div>\n\n## 목적\n\n### 세부\n\n#### 넷째');
  const shown = () => Array.from(editor.view.dom.querySelectorAll("[data-toc] a"), ({ textContent }) => textContent);
  expect(shown()).toEqual(["목적", "세부"]);
  editor.commands.insertContentAt(at("목적"), "활동 ");
  expect(shown()).toEqual(["활동 목적", "세부"]);
  editor.destroy();
  open('<div data-toc></div>\n\n# 하나', false);
  expect(shown()).toEqual(["하나"]);
});

test("각주의 글은 문서 끝에 놓인 차례로 모이고, 저장할 글에는 섞이지 않는다", () => {
  open('가<sup data-footnote="첫째"></sup> 나<sup data-footnote="둘째"></sup>');
  const listed = () => Array.from(editor.view.dom.querySelectorAll("[data-footnotes] li"), ({ textContent }) => textContent);
  expect(listed()).toEqual(["첫째", "둘째"]);
  editor.commands.insertContentAt(1, { type: "footnote", attrs: { text: "맨 앞" } });
  expect(listed()).toEqual(["맨 앞", "첫째", "둘째"]);
  expect(serializeEditorMarkdown(editor)).toBe('<sup data-footnote="맨 앞"></sup>가<sup data-footnote="첫째"></sup> 나<sup data-footnote="둘째"></sup>');
});

test("Word로 보낼 블록에 쪽 나누기·목차·각주·첨자가 담긴다", () => {
  open('<div data-toc></div>\n\n# 목적\n\nH<sub>2</sub>O<sup data-footnote="출처"></sup>\n\n<div data-page-break></div>\n\n끝');
  expect(documentToBlocks(editor.state.doc)).toEqual([
    { type: "toc", entries: [{ level: 1, text: "목적" }] },
    { type: "heading", level: 1, runs: [{ text: "목적" }] },
    { type: "paragraph", runs: [{ text: "H" }, { text: "2", script: "sub" }, { text: "O" }, { text: "", footnote: "출처" }] },
    { type: "pageBreak" },
    { type: "paragraph", runs: [{ text: "끝" }] },
  ]);
});

test("서식 복사는 누른 낱말에 모양만 입히고 링크는 그대로 둔다", () => {
  open('**굵은 글**\n\n보통 [누리집](https://a.kr) 글\n\n<p style="text-align: center">가운데</p>');
  editor.commands.setTextSelection({ from: at("굵은"), to: at("굵은") + 2 });
  const bold = pickFormat(editor.state);
  editor.commands.setTextSelection(at("누리집") + 1);
  let { tr } = editor.state;
  expect(paintFormat(editor.state, tr, bold)).toBe(true);
  editor.view.dispatch(tr);
  expect(serializeEditorMarkdown(editor)).toContain("보통 [**누리집**](https://a.kr) 글");
  // 문단을 통째로 고르면 정렬도 옮긴다
  editor.commands.setTextSelection(at("가운데"));
  const centered = pickFormat(editor.state);
  editor.commands.setTextSelection({ from: at("굵은"), to: at("굵은") + 4 });
  ({ tr } = editor.state);
  paintFormat(editor.state, tr, centered);
  editor.view.dispatch(tr);
  expect(editor.getJSON().content?.[0]).toMatchObject({ attrs: { textAlign: "center" }, content: [{ type: "text", text: "굵은 글" }] });
  expect(editor.getJSON().content?.[0].content?.[0].marks).toBeUndefined();
});
