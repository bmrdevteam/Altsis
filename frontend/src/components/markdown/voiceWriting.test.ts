import { Editor } from "@tiptap/core";
import { createMarkdownExtensions } from "./createMarkdownExtensions";
import { serializeEditorMarkdown } from "./serializeEditorMarkdown";
import { voiceTarget } from "./voiceWriting";

// 캔버스 코드 편집기(CodeMirror ESM)는 시험 환경에서 불러오지 못하므로 비운다.
jest.mock("./canvas/CanvasCodeEditor", () => ({ __esModule: true, default: () => null }));

const minutes = { agenda: ["캠프 일정"], decisions: ["버스는 두 대"], todos: [{ task: "안내문", who: "", due: "금요일" }] };
const piece = (text: string, paragraph = false) => ({ text, join: false, paragraph });
const open = (content: string, at?: number) => {
  const editor = new Editor({ extensions: createMarkdownExtensions(), content });
  if (at !== undefined) editor.commands.setTextSelection(at);
  const target = voiceTarget(editor);
  target.begin();
  return { editor, target, text: () => editor.getText({ blockSeparator: "\n" }) };
};

it("커서 자리에 이어 쓰고, 문단을 나눈다", () => {
  const { target, text } = open("<p>회의</p>", 3);
  target.write([piece("시작합니다.")]);
  target.write([piece("다음은", true), { text: "요", join: true, paragraph: false }]);
  expect(text()).toBe("회의 시작합니다.\n다음은요");
});

it("낱말 앞에 말해도 뒤 낱말과 붙지 않는다", () => {
  const { target, text } = open("<p>앞 뒤</p>", 3);
  target.write([piece("말")]);
  expect(text()).toBe("앞 말 뒤");
});

it("말하는 사이 다른 곳을 고쳐도 말은 제자리에 이어지고 커서를 빼앗지 않는다", () => {
  const { editor, target, text } = open("<p>처음</p><p>여기</p>", 7);
  target.write([piece("하나")]);
  editor.chain().setTextSelection(3).insertContent("!!").run();
  const { from } = editor.state.selection;
  target.write([piece("둘")]);
  expect(text()).toBe("처음!!\n여기 하나 둘");
  expect(editor.state.selection.from).toBe(from);
});

it("아직 바뀔 수 있는 말은 보이기만 하고 저장할 글에 들지 않는다", () => {
  const { editor, target } = open("<p>네</p>", 2);
  target.hint?.("아마");
  expect(editor.view.dom.querySelector(".altsis-voice-tail")?.textContent).toBe(" 아마");
  expect(serializeEditorMarkdown(editor)).not.toContain("아마");
  target.write([piece("맞아요.")]);
  expect(editor.view.dom.querySelector(".altsis-voice-tail")).toBeNull();
});

it("회의록은 받아쓴 글 위에 넣고, 되돌리면 회의록만 걷는다", () => {
  const { editor, target, text } = open("<p>머리말</p>", 4);
  target.write([piece("캠프를 정합니다.")]);
  target.addMinutes(minutes, jest.fn());
  const markdown = serializeEditorMarkdown(editor);
  expect(text()).toMatch(/^머리말\n안건\n[\s\S]*정한 것\n[\s\S]*받아쓴 글\n\s*캠프를 정합니다\.$/);
  expect(markdown).toContain("| 안내문 |  | 금요일 |");
  target.removeMinutes();
  expect(text().split("\n").map((line) => line.trim())).toEqual(["머리말", "캠프를 정합니다."]);
});

it("회의록을 넣은 뒤 고친 글은 되돌려도 남는다", () => {
  const { editor, target, text } = open("<p></p>", 1);
  target.write([piece("말한 글.")]);
  target.addMinutes(minutes, jest.fn());
  editor.commands.insertContentAt(editor.state.doc.content.size - 1, " 고친 글.");
  target.removeMinutes();
  expect(text()).toBe("말한 글. 고친 글.");
});

it("커서가 코드에 있으면 글 끝의 새 문단에 쓴다", () => {
  const { target, text } = open("<pre><code>코드</code></pre>", 2);
  target.write([piece("말")]);
  expect(text()).toBe("코드\n말");
});
